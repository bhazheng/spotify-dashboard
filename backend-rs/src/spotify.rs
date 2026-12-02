use std::cell::RefCell;
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use worker::{Delay, Env, Fetch, Headers, Method, Request, RequestInit};

use crate::auth::get_spotify_credentials;
use crate::types::current_time_ms;

#[derive(Debug, Clone)]
pub struct SpotifyError {
    pub message: String,
    pub status: u16,
    pub retry_after: Option<u64>,
}

impl std::fmt::Display for SpotifyError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}

#[derive(Clone)]
struct CachedAppToken {
    token: String,
    expires_at_ms: i64,
}

thread_local! {
    static APP_TOKEN_CACHE: RefCell<Option<CachedAppToken>> = const { RefCell::new(None) };
    static GLOBAL_BLOCKED_UNTIL_MS: RefCell<i64> = const { RefCell::new(0) };
}

#[derive(Debug, Deserialize)]
struct ClientCredentialsResponse {
    access_token: String,
    #[serde(default)]
    expires_in: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct SpotifyApiErrorBody {
    error: Option<SpotifyApiErrorInner>,
}

#[derive(Debug, Deserialize)]
struct SpotifyApiErrorInner {
    message: Option<String>,
}

/// Obtains a Spotify Client Credentials token for public catalog lookups.
pub async fn get_client_credentials_token(env: &Env) -> Option<String> {
    let (client_id, client_secret) = get_spotify_credentials(env);
    if client_id.is_empty() || client_secret.is_empty() {
        return None;
    }

    let now = current_time_ms();
    let cached = APP_TOKEN_CACHE.with(|c| {
        c.borrow()
            .as_ref()
            .filter(|entry| now < entry.expires_at_ms)
            .map(|entry| entry.token.clone())
    });
    if let Some(tok) = cached {
        return Some(tok);
    }

    let basic = STANDARD.encode(format!("{client_id}:{client_secret}"));
    let mut headers = Headers::new();
    let _ = headers.set("Authorization", &format!("Basic {basic}"));
    let _ = headers.set("Content-Type", "application/x-www-form-urlencoded");

    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(wasm_bindgen::JsValue::from_str(
            "grant_type=client_credentials",
        )));

    let req = Request::new_with_init("https://accounts.spotify.com/api/token", &init).ok()?;
    let mut res = Fetch::Request(req).send().await.ok()?;
    if !(200..300).contains(&res.status_code()) {
        return None;
    }
    let text = res.text().await.ok()?;
    let parsed: ClientCredentialsResponse = serde_json::from_str(&text).ok()?;
    let expires_in = parsed.expires_in.unwrap_or(3600);
    let token = parsed.access_token;

    APP_TOKEN_CACHE.with(|c| {
        *c.borrow_mut() = Some(CachedAppToken {
            token: token.clone(),
            expires_at_ms: now + expires_in * 1000 - 60_000,
        });
    });

    Some(token)
}

fn is_public_catalog_endpoint(endpoint: &str) -> bool {
    endpoint.contains("/tracks/")
        || endpoint.contains("/artists/")
        || endpoint.contains("/albums/")
        || endpoint.contains("/search")
}

/// Calls Spotify Web API with 429 Retry-After handling, 5xx backoff, and 401 Client Credentials fallback.
pub async fn spotify_fetch<T: DeserializeOwned>(
    env: &Env,
    endpoint: &str,
    access_token: Option<&str>,
    method: Method,
    body: Option<String>,
    max_retries: usize,
) -> Result<Option<T>, SpotifyError> {
    let mut effective_token = access_token
        .map(str::trim)
        .filter(|t| !t.is_empty() && *t != "undefined" && *t != "null")
        .map(String::from);

    if effective_token.is_none() {
        effective_token = get_client_credentials_token(env).await;
    }

    let mut token = effective_token.ok_or_else(|| SpotifyError {
        message: "Missing/invalid/expired access token".to_string(),
        status: 401,
        retry_after: None,
    })?;

    let url = if endpoint.starts_with("http") {
        endpoint.to_string()
    } else if endpoint.starts_with('/') {
        format!("https://api.spotify.com/v1{endpoint}")
    } else {
        format!("https://api.spotify.com/v1/{endpoint}")
    };

    let is_mutation = !matches!(method, Method::Get | Method::Head);
    let retries_limit = if is_mutation { 0 } else { max_retries };
    let mut attempt = 0usize;

    while attempt <= retries_limit {
        let now = current_time_ms();
        let blocked_until = GLOBAL_BLOCKED_UNTIL_MS.with(|b| *b.borrow());
        if now < blocked_until {
            let wait_ms = ((blocked_until - now) as u64).min(3_000);
            if wait_ms > 0 {
                Delay::from(Duration::from_millis(wait_ms)).await;
            }
        }

        let mut headers = Headers::new();
        let _ = headers.set("Authorization", &format!("Bearer {token}"));
        let _ = headers.set("Content-Type", "application/json");

        let mut init = RequestInit::new();
        init.with_method(method.clone()).with_headers(headers);
        if let Some(ref b) = body {
            init.with_body(Some(wasm_bindgen::JsValue::from_str(b)));
        }

        let req = Request::new_with_init(&url, &init).map_err(|e| SpotifyError {
            message: format!("Request build error: {e}"),
            status: 500,
            retry_after: None,
        })?;

        let response_res = Fetch::Request(req).send().await;
        let mut res = match response_res {
            Ok(r) => r,
            Err(e) => {
                if !is_mutation && attempt < retries_limit {
                    attempt += 1;
                    let backoff_ms = (1u64 << attempt) * 500;
                    Delay::from(Duration::from_millis(backoff_ms)).await;
                    continue;
                }
                return Err(SpotifyError {
                    message: format!("Spotify fetch failed: {e}"),
                    status: 502,
                    retry_after: None,
                });
            }
        };

        let status = res.status_code();

        // 429 Rate limit
        if status == 429 {
            let retry_after_sec = res
                .headers()
                .get("Retry-After")
                .ok()
                .flatten()
                .and_then(|v| v.parse::<u64>().ok())
                .unwrap_or_else(|| (1u64 << (attempt + 1)).min(10));

            GLOBAL_BLOCKED_UNTIL_MS
                .with(|b| *b.borrow_mut() = current_time_ms() + (retry_after_sec as i64) * 1000);

            if !is_mutation && attempt < retries_limit {
                attempt += 1;
                Delay::from(Duration::from_secs(retry_after_sec.min(5))).await;
                continue;
            }

            return Err(SpotifyError {
                message: format!("Rate limit exceeded. Please retry after {retry_after_sec} seconds."),
                status: 429,
                retry_after: Some(retry_after_sec),
            });
        }

        // Transient 5xx retry
        if !is_mutation && status >= 500 && attempt < retries_limit {
            attempt += 1;
            let backoff_ms = (1u64 << attempt) * 500;
            Delay::from(Duration::from_millis(backoff_ms)).await;
            continue;
        }

        // 401 Client Credentials fallback for public catalog lookups
        if status == 401 && is_public_catalog_endpoint(endpoint) && attempt < retries_limit {
            if let Some(app_tok) = get_client_credentials_token(env).await {
                if app_tok != token {
                    token = app_tok;
                    attempt += 1;
                    continue;
                }
            }
        }

        if status == 204 {
            return Ok(None);
        }

        let content_len = res
            .headers()
            .get("content-length")
            .ok()
            .flatten()
            .unwrap_or_default();
        if content_len == "0" {
            return Ok(None);
        }

        let text = res.text().await.unwrap_or_default();

        if !(200..300).contains(&status) {
            let msg = serde_json::from_str::<SpotifyApiErrorBody>(&text)
                .ok()
                .and_then(|b| b.error)
                .and_then(|e| e.message)
                .unwrap_or_else(|| format!("Spotify API error: {status}"));
            return Err(SpotifyError {
                message: msg,
                status,
                retry_after: None,
            });
        }

        if text.trim().is_empty() {
            return Ok(None);
        }

        let parsed = serde_json::from_str::<T>(&text).map_err(|e| SpotifyError {
            message: format!("Failed decoding Spotify JSON: {e}"),
            status: 502,
            retry_after: None,
        })?;
        return Ok(Some(parsed));
    }

    Err(SpotifyError {
        message: "Max retries reached for Spotify request".to_string(),
        status: 500,
        retry_after: None,
    })
}
