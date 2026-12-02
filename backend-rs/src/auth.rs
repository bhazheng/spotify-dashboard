use base64::{engine::general_purpose::STANDARD, engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use url::Url;
use worker::{Env, Fetch, Headers, Method, Request, RequestInit, Response};

use crate::types::{current_time_ms, RequestIdentity};

type HmacSha256 = Hmac<Sha256>;

pub const SESSION_COOKIE_NAME: &str = "sv_session";
pub const OAUTH_STATE_COOKIE_NAME: &str = "sv_oauth_state";
pub const SESSION_MAX_AGE_SEC: i64 = 86_400; // Strictly 24 hours
pub const SESSION_MAX_AGE_MS: i64 = SESSION_MAX_AGE_SEC * 1000;
const DEFAULT_JWT_SECRET: &str = "spotify-vault-jwt-encryption-secret-key-32chars-secure";

pub const SPOTIFY_SCOPES: &str = "user-read-email user-read-private user-top-read user-read-recently-played user-read-playback-state user-modify-playback-state user-read-currently-playing user-library-read user-follow-read user-read-playback-position playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionUser {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionClaims {
    pub sub: String,
    pub user: SessionUser,
    pub access_token: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub refresh_token: Option<String>,
    pub access_token_expires: i64,
    pub created_at: i64,
    pub session_expires_at: i64,
    pub iat: i64,
    pub exp: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionResponse {
    pub authenticated: bool,
    pub user: Option<SessionUser>,
    pub access_token: Option<String>,
    pub expires_at: Option<i64>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum JwtError {
    Malformed,
    InvalidSignature,
    Expired24h,
    DecodeError,
}

#[derive(Debug, Serialize, Deserialize)]
struct JwtHeader {
    alg: String,
    typ: String,
}

pub fn sign_jwt(claims: &SessionClaims, secret: &str) -> Result<String, JwtError> {
    let header = JwtHeader {
        alg: "HS256".to_string(),
        typ: "JWT".to_string(),
    };
    let header_json = serde_json::to_vec(&header).map_err(|_| JwtError::DecodeError)?;
    let claims_json = serde_json::to_vec(claims).map_err(|_| JwtError::DecodeError)?;

    let signing_input = format!(
        "{}.{}",
        URL_SAFE_NO_PAD.encode(header_json),
        URL_SAFE_NO_PAD.encode(claims_json)
    );

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).map_err(|_| JwtError::InvalidSignature)?;
    mac.update(signing_input.as_bytes());
    let signature = mac.finalize().into_bytes();

    Ok(format!(
        "{}.{}",
        signing_input,
        URL_SAFE_NO_PAD.encode(signature)
    ))
}

pub fn verify_jwt(token: &str, secret: &str, now_ms: i64) -> Result<SessionClaims, JwtError> {
    let mut parts = token.split('.');
    let header_b64 = parts.next().ok_or(JwtError::Malformed)?;
    let payload_b64 = parts.next().ok_or(JwtError::Malformed)?;
    let sig_b64 = parts.next().ok_or(JwtError::Malformed)?;
    if parts.next().is_some() {
        return Err(JwtError::Malformed);
    }

    let signing_input = format!("{header_b64}.{payload_b64}");
    let sig_bytes = URL_SAFE_NO_PAD
        .decode(sig_b64.as_bytes())
        .map_err(|_| JwtError::Malformed)?;

    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).map_err(|_| JwtError::InvalidSignature)?;
    mac.update(signing_input.as_bytes());
    mac.verify_slice(&sig_bytes)
        .map_err(|_| JwtError::InvalidSignature)?;

    let header_bytes = URL_SAFE_NO_PAD
        .decode(header_b64.as_bytes())
        .map_err(|_| JwtError::DecodeError)?;
    let header: JwtHeader =
        serde_json::from_slice(&header_bytes).map_err(|_| JwtError::DecodeError)?;
    if header.alg != "HS256" {
        return Err(JwtError::InvalidSignature);
    }

    let payload_bytes = URL_SAFE_NO_PAD
        .decode(payload_b64.as_bytes())
        .map_err(|_| JwtError::DecodeError)?;
    let claims: SessionClaims =
        serde_json::from_slice(&payload_bytes).map_err(|_| JwtError::DecodeError)?;

    // Strictly enforce 24-hour (86,400 seconds) expiration from `created_at`
    let hard_deadline = claims.created_at.saturating_add(SESSION_MAX_AGE_MS);
    if now_ms > hard_deadline || now_ms > claims.session_expires_at || (now_ms / 1000) > claims.exp
    {
        return Err(JwtError::Expired24h);
    }

    Ok(claims)
}

pub fn get_auth_secret(env: &Env) -> String {
    env.secret("AUTH_SECRET")
        .or_else(|_| env.var("AUTH_SECRET"))
        .or_else(|_| env.secret("NEXTAUTH_SECRET"))
        .or_else(|_| env.var("NEXTAUTH_SECRET"))
        .map(|v| v.to_string())
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_JWT_SECRET.to_string())
}

pub fn get_spotify_credentials(env: &Env) -> (String, String) {
    let client_id = env
        .secret("SPOTIFY_CLIENT_ID")
        .or_else(|_| env.var("SPOTIFY_CLIENT_ID"))
        .or_else(|_| env.secret("AUTH_SPOTIFY_ID"))
        .or_else(|_| env.var("AUTH_SPOTIFY_ID"))
        .or_else(|_| env.secret("SPOTIFY_ID"))
        .or_else(|_| env.var("SPOTIFY_ID"))
        .map(|v| v.to_string())
        .unwrap_or_default();

    let client_secret = env
        .secret("SPOTIFY_CLIENT_SECRET")
        .or_else(|_| env.var("SPOTIFY_CLIENT_SECRET"))
        .or_else(|_| env.secret("AUTH_SPOTIFY_SECRET"))
        .or_else(|_| env.var("AUTH_SPOTIFY_SECRET"))
        .or_else(|_| env.secret("SPOTIFY_SECRET"))
        .or_else(|_| env.var("SPOTIFY_SECRET"))
        .map(|v| v.to_string())
        .unwrap_or_default();

    (client_id, client_secret)
}

pub fn parse_cookie(cookie_header: &str, name: &str) -> Option<String> {
    for part in cookie_header.split(';') {
        let trimmed = part.trim();
        if let Some((k, v)) = trimmed.split_once('=') {
            if k.trim() == name {
                return Some(v.trim().to_string());
            }
        }
    }
    None
}

pub fn build_session_cookie(jwt: &str, is_https: bool) -> String {
    let secure_attr = if is_https { "; Secure" } else { "" };
    format!(
        "{SESSION_COOKIE_NAME}={jwt}; HttpOnly; SameSite=Lax; Path=/; Max-Age={SESSION_MAX_AGE_SEC}{secure_attr}"
    )
}

pub fn build_clear_session_cookie(is_https: bool) -> String {
    let secure_attr = if is_https { "; Secure" } else { "" };
    format!("{SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0{secure_attr}")
}

fn build_state_cookie(state: &str, is_https: bool) -> String {
    let secure_attr = if is_https { "; Secure" } else { "" };
    format!("{OAUTH_STATE_COOKIE_NAME}={state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=900{secure_attr}")
}

fn build_clear_state_cookie(is_https: bool) -> String {
    let secure_attr = if is_https { "; Secure" } else { "" };
    format!("{OAUTH_STATE_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0{secure_attr}")
}

fn generate_random_hex_state() -> String {
    let mut buf = [0u8; 16];
    let _ = getrandom::getrandom(&mut buf);
    buf.iter().map(|b| format!("{b:02x}")).collect()
}

fn resolve_redirect_uri(req: &Request, env: &Env) -> String {
    if let Ok(explicit) = env
        .var("SPOTIFY_REDIRECT_URI")
        .or_else(|_| env.secret("SPOTIFY_REDIRECT_URI"))
    {
        let s = explicit.to_string();
        if !s.is_empty() {
            return s;
        }
    }

    // Prefer forwarded browser origin (from SvelteKit proxy / Cloudflare edge)
    let forwarded_host = req
        .headers()
        .get("X-Forwarded-Host")
        .ok()
        .flatten()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let forwarded_proto = req
        .headers()
        .get("X-Forwarded-Proto")
        .ok()
        .flatten()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    if let Some(host) = forwarded_host {
        let proto = forwarded_proto.unwrap_or_else(|| "http".to_string());
        let canonical = format!("{proto}://{host}").replace("localhost", "127.0.0.1");
        return format!("{canonical}/api/auth/callback/spotify");
    }

    if let Ok(auth_url) = env
        .var("AUTH_URL")
        .or_else(|_| env.var("NEXTAUTH_URL"))
    {
        let base = auth_url.to_string().trim_end_matches('/').replace("localhost", "127.0.0.1");
        if !base.is_empty() {
            return format!("{base}/api/auth/callback/spotify");
        }
    }

    if let Ok(req_url) = req.url() {
        let mut origin = format!(
            "{}://{}",
            req_url.scheme(),
            req_url.host_str().unwrap_or("127.0.0.1")
        );
        if let Some(port) = req_url.port() {
            origin.push(':');
            origin.push_str(&port.to_string());
        }
        // Normalize localhost -> 127.0.0.1 to match Spotify OAuth redirect policy
        let canonical = origin.replace("localhost", "127.0.0.1");
        return format!("{canonical}/api/auth/callback/spotify");
    }
    "http://127.0.0.1:3000/api/auth/callback/spotify".to_string()
}

fn is_https_request(req: &Request) -> bool {
    if let Ok(proto) = req.headers().get("X-Forwarded-Proto") {
        if proto.as_deref() == Some("https") {
            return true;
        }
    }
    req.url()
        .map(|u| u.scheme() == "https")
        .unwrap_or(false)
}

/// Resolves user identity from headers (`X-User-Id`, `Authorization`), query `userId`, or `sv_session` cookie.
/// Automatically refreshes Spotify access token if expired within the strict 24h window.
pub async fn resolve_identity(req: &Request, env: &Env) -> RequestIdentity {
    let url = req.url().ok();
    let query_user_id = url.as_ref().and_then(|u| {
        u.query_pairs()
            .find(|(k, _)| k == "userId")
            .map(|(_, v)| v.into_owned())
            .filter(|s| !s.is_empty())
    });

    let header_user_id = req
        .headers()
        .get("X-User-Id")
        .ok()
        .flatten()
        .filter(|s| !s.is_empty());

    let header_token = req
        .headers()
        .get("Authorization")
        .ok()
        .flatten()
        .and_then(|h| {
            let trimmed = h.trim();
            if trimmed.len() > 7 && trimmed[..7].eq_ignore_ascii_case("bearer ") {
                Some(trimmed[7..].trim().to_string())
            } else {
                None
            }
        })
        .filter(|s| !s.is_empty());

    let mut user_id = header_user_id.or(query_user_id);
    let mut access_token = header_token;

    if user_id.is_none() || access_token.is_none() {
        if let Ok(Some(cookie_hdr)) = req.headers().get("Cookie") {
            if let Some(jwt) = parse_cookie(&cookie_hdr, SESSION_COOKIE_NAME) {
                let secret = get_auth_secret(env);
                let now_ms = current_time_ms();
                if let Ok(mut claims) = verify_jwt(&jwt, &secret, now_ms) {
                    if access_token.is_none() && claims.access_token_expires <= now_ms + 30_000 {
                        if let Some(refreshed) = refresh_spotify_token(env, &claims).await {
                            claims = refreshed;
                        }
                    }
                    if user_id.is_none() && !claims.user.id.is_empty() {
                        user_id = Some(claims.user.id.clone());
                    }
                    if access_token.is_none() && !claims.access_token.is_empty() {
                        access_token = Some(claims.access_token);
                    }
                }
            }
        }
    }

    RequestIdentity {
        user_id: user_id.unwrap_or_else(|| "default-user".to_string()),
        access_token,
    }
}

#[derive(Debug, Deserialize)]
struct SpotifyTokenResponse {
    access_token: String,
    #[serde(default)]
    expires_in: Option<i64>,
    #[serde(default)]
    refresh_token: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SpotifyProfileResponse {
    id: String,
    #[serde(default)]
    display_name: Option<String>,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    images: Option<Vec<SpotifyImage>>,
}

#[derive(Debug, Deserialize)]
struct SpotifyImage {
    url: String,
}

async fn exchange_token_form(
    env: &Env,
    params: &[(&str, &str)],
) -> Result<SpotifyTokenResponse, String> {
    let (client_id, client_secret) = get_spotify_credentials(env);
    if client_id.is_empty() || client_secret.is_empty() {
        return Err("Missing Spotify OAuth client credentials".to_string());
    }

    let basic = STANDARD.encode(format!("{client_id}:{client_secret}"));
    let body_encoded = url::form_urlencoded::Serializer::new(String::new())
        .extend_pairs(params.iter().copied())
        .finish();

    let mut headers = Headers::new();
    let _ = headers.set("Authorization", &format!("Basic {basic}"));
    let _ = headers.set("Content-Type", "application/x-www-form-urlencoded");

    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(wasm_bindgen::JsValue::from_str(&body_encoded)));

    let request = Request::new_with_init("https://accounts.spotify.com/api/token", &init)
        .map_err(|e| format!("Failed creating token request: {e}"))?;
    let mut response = Fetch::Request(request)
        .send()
        .await
        .map_err(|e| format!("Spotify token fetch failed: {e}"))?;

    let status = response.status_code();
    let text = response
        .text()
        .await
        .map_err(|e| format!("Failed reading Spotify token response: {e}"))?;
    if !(200..300).contains(&status) {
        return Err(format!("Spotify token endpoint returned {status}: {text}"));
    }

    serde_json::from_str::<SpotifyTokenResponse>(&text)
        .map_err(|e| format!("Invalid Spotify token JSON: {e}"))
}

pub async fn refresh_spotify_token(env: &Env, claims: &SessionClaims) -> Option<SessionClaims> {
    let refresh_tok = claims.refresh_token.as_deref()?;
    if refresh_tok.is_empty() {
        return None;
    }

    let token_res = exchange_token_form(
        env,
        &[
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_tok),
        ],
    )
    .await
    .ok()?;

    let now_ms = current_time_ms();
    let mut updated = claims.clone();
    updated.access_token = token_res.access_token;
    updated.access_token_expires = now_ms + token_res.expires_in.unwrap_or(3600) * 1000;
    if let Some(new_refresh) = token_res.refresh_token {
        updated.refresh_token = Some(new_refresh);
    }
    Some(updated)
}

/// `GET /api/auth/login`
pub async fn handle_login(req: Request, env: Env) -> worker::Result<Response> {
    let (client_id, _) = get_spotify_credentials(&env);
    if client_id.is_empty() {
        return Response::from_json(&serde_json::json!({
            "error": "SPOTIFY_CLIENT_ID is not configured on Worker"
        }))
        .map(|r| r.with_status(500));
    }

    let state = generate_random_hex_state();
    let redirect_uri = resolve_redirect_uri(&req, &env);
    let is_https = is_https_request(&req);

    let mut auth_url = Url::parse("https://accounts.spotify.com/authorize")
        .map_err(|e| worker::Error::RustError(e.to_string()))?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("scope", SPOTIFY_SCOPES)
        .append_pair("state", &state)
        .append_pair("show_dialog", "true");

    let mut headers = Headers::new();
    headers.set("Location", auth_url.as_str())?;
    headers.set("Set-Cookie", &build_state_cookie(&state, is_https))?;
    headers.set("Cache-Control", "no-store")?;

    Ok(Response::empty()?.with_status(302).with_headers(headers))
}

/// `GET /api/auth/callback`
pub async fn handle_callback(req: Request, env: Env) -> worker::Result<Response> {
    let url = req.url()?;
    let mut code = None;
    let mut state = None;
    let mut oauth_error = None;

    for (k, v) in url.query_pairs() {
        match k.as_ref() {
            "code" => code = Some(v.into_owned()),
            "state" => state = Some(v.into_owned()),
            "error" => oauth_error = Some(v.into_owned()),
            _ => {}
        }
    }

    let is_https = is_https_request(&req);
    if let Some(err) = oauth_error {
        return Response::redirect(
            Url::parse(&format!("/?auth_error={}", url::form_urlencoded::byte_serialize(err.as_bytes()).collect::<String>()))
                .unwrap_or_else(|_| Url::parse("http://127.0.0.1/").unwrap()),
        );
    }

    let Some(auth_code) = code.filter(|c| !c.is_empty()) else {
        return Response::from_json(&serde_json::json!({
            "error": "Missing OAuth authorization code"
        }))
        .map(|r| r.with_status(400));
    };

    // Validate CSRF state if state cookie is present
    if let Ok(Some(cookie_hdr)) = req.headers().get("Cookie") {
        if let Some(expected_state) = parse_cookie(&cookie_hdr, OAUTH_STATE_COOKIE_NAME) {
            if state.as_deref() != Some(expected_state.as_str()) {
                return Response::from_json(&serde_json::json!({
                    "error": "Invalid OAuth state parameter"
                }))
                .map(|r| r.with_status(400));
            }
        }
    }

    let redirect_uri = resolve_redirect_uri(&req, &env);
    let token_res = match exchange_token_form(
        &env,
        &[
            ("grant_type", "authorization_code"),
            ("code", &auth_code),
            ("redirect_uri", &redirect_uri),
        ],
    )
    .await
    {
        Ok(tok) => tok,
        Err(err) => {
            return Response::from_json(&serde_json::json!({ "error": err }))
                .map(|r| r.with_status(502));
        }
    };

    // Fetch Spotify user profile `/v1/me`
    let profile = fetch_spotify_me(&token_res.access_token).await;
    let user = match profile {
        Ok(p) => SessionUser {
            id: p.id,
            name: p.display_name,
            email: p.email,
            image: p.images.and_then(|imgs| imgs.into_iter().next().map(|i| i.url)),
        },
        Err(_) => SessionUser {
            id: "spotify-user".to_string(),
            name: None,
            email: None,
            image: None,
        },
    };

    let now_ms = current_time_ms();
    let claims = SessionClaims {
        sub: user.id.clone(),
        user,
        access_token: token_res.access_token,
        refresh_token: token_res.refresh_token,
        access_token_expires: now_ms + token_res.expires_in.unwrap_or(3600) * 1000,
        created_at: now_ms,
        session_expires_at: now_ms + SESSION_MAX_AGE_MS,
        iat: now_ms / 1000,
        exp: (now_ms + SESSION_MAX_AGE_MS) / 1000,
    };

    let secret = get_auth_secret(&env);
    let jwt = sign_jwt(&claims, &secret)
        .map_err(|_| worker::Error::RustError("Failed signing session JWT".to_string()))?;

    let mut headers = Headers::new();
    headers.set("Location", "/")?;
    headers.append("Set-Cookie", &build_session_cookie(&jwt, is_https))?;
    headers.append("Set-Cookie", &build_clear_state_cookie(is_https))?;
    headers.set("Cache-Control", "no-store")?;

    Ok(Response::empty()?.with_status(302).with_headers(headers))
}

async fn fetch_spotify_me(access_token: &str) -> Result<SpotifyProfileResponse, String> {
    let mut headers = Headers::new();
    let _ = headers.set("Authorization", &format!("Bearer {access_token}"));
    let mut init = RequestInit::new();
    init.with_method(Method::Get).with_headers(headers);

    let request = Request::new_with_init("https://api.spotify.com/v1/me", &init)
        .map_err(|e| format!("Request error: {e}"))?;
    let mut res = Fetch::Request(request)
        .send()
        .await
        .map_err(|e| format!("Fetch error: {e}"))?;

    if !(200..300).contains(&res.status_code()) {
        return Err(format!("Spotify /v1/me returned {}", res.status_code()));
    }
    let text = res.text().await.map_err(|e| format!("Read error: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("JSON error: {e}"))
}

/// `GET /api/auth/session`
pub async fn handle_session(req: Request, env: Env) -> worker::Result<Response> {
    let is_https = is_https_request(&req);
    let cookie_hdr = req.headers().get("Cookie").ok().flatten().unwrap_or_default();
    let Some(jwt) = parse_cookie(&cookie_hdr, SESSION_COOKIE_NAME) else {
        return Response::from_json(&SessionResponse {
            authenticated: false,
            user: None,
            access_token: None,
            expires_at: None,
            error: None,
        });
    };

    let secret = get_auth_secret(&env);
    let now_ms = current_time_ms();

    match verify_jwt(&jwt, &secret, now_ms) {
        Ok(mut claims) => {
            let mut refreshed_cookie: Option<String> = None;
            if claims.access_token_expires <= now_ms + 30_000 {
                if let Some(updated) = refresh_spotify_token(&env, &claims).await {
                    claims = updated;
                    if let Ok(new_jwt) = sign_jwt(&claims, &secret) {
                        refreshed_cookie = Some(build_session_cookie(&new_jwt, is_https));
                    }
                } else {
                    return Response::from_json(&SessionResponse {
                        authenticated: false,
                        user: Some(claims.user),
                        access_token: None,
                        expires_at: Some(claims.session_expires_at),
                        error: Some("RefreshAccessTokenError".to_string()),
                    });
                }
            }

            let mut res = Response::from_json(&SessionResponse {
                authenticated: true,
                user: Some(claims.user),
                access_token: Some(claims.access_token),
                expires_at: Some(claims.session_expires_at),
                error: None,
            })?;
            let _ = res.headers_mut().set("Cache-Control", "no-store");
            if let Some(cookie) = refreshed_cookie {
                let _ = res.headers_mut().set("Set-Cookie", &cookie);
            }
            Ok(res)
        }
        Err(JwtError::Expired24h) => {
            let mut res = Response::from_json(&SessionResponse {
                authenticated: false,
                user: None,
                access_token: None,
                expires_at: None,
                error: Some("SessionExpiredError".to_string()),
            })?;
            let _ = res
                .headers_mut()
                .set("Set-Cookie", &build_clear_session_cookie(is_https));
            let _ = res.headers_mut().set("Cache-Control", "no-store");
            Ok(res)
        }
        Err(_) => {
            let mut res = Response::from_json(&SessionResponse {
                authenticated: false,
                user: None,
                access_token: None,
                expires_at: None,
                error: Some("InvalidSessionError".to_string()),
            })?;
            let _ = res
                .headers_mut()
                .set("Set-Cookie", &build_clear_session_cookie(is_https));
            let _ = res.headers_mut().set("Cache-Control", "no-store");
            Ok(res)
        }
    }
}

/// `POST /api/auth/logout`
pub async fn handle_logout(req: Request, _env: Env) -> worker::Result<Response> {
    let is_https = is_https_request(&req);
    let mut res = Response::from_json(&serde_json::json!({ "success": true }))?;
    let _ = res
        .headers_mut()
        .set("Set-Cookie", &build_clear_session_cookie(is_https));
    let _ = res.headers_mut().set("Cache-Control", "no-store");
    Ok(res)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_claims(created_at: i64) -> SessionClaims {
        SessionClaims {
            sub: "user_123".to_string(),
            user: SessionUser {
                id: "user_123".to_string(),
                name: Some("Tester".to_string()),
                email: Some("test@example.com".to_string()),
                image: None,
            },
            access_token: "acc_tok".to_string(),
            refresh_token: Some("ref_tok".to_string()),
            access_token_expires: created_at + 3_600_000,
            created_at,
            session_expires_at: created_at + SESSION_MAX_AGE_MS,
            iat: created_at / 1000,
            exp: (created_at + SESSION_MAX_AGE_MS) / 1000,
        }
    }

    #[test]
    fn test_jwt_sign_and_verify_valid_within_24h() {
        let secret = "super-secret-key";
        let t0 = 1_700_000_000_000_i64;
        let claims = sample_claims(t0);
        let jwt = sign_jwt(&claims, secret).unwrap();

        let verified = verify_jwt(&jwt, secret, t0 + SESSION_MAX_AGE_MS - 1_000).unwrap();
        assert_eq!(verified.user.id, "user_123");
        assert_eq!(verified.access_token, "acc_tok");
    }

    #[test]
    fn test_jwt_strict_24h_expiration() {
        let secret = "super-secret-key";
        let t0 = 1_700_000_000_000_i64;
        let claims = sample_claims(t0);
        let jwt = sign_jwt(&claims, secret).unwrap();

        // 1 millisecond past 24 hours must fail with Expired24h
        let res = verify_jwt(&jwt, secret, t0 + SESSION_MAX_AGE_MS + 1);
        assert_eq!(res.unwrap_err(), JwtError::Expired24h);
    }

    #[test]
    fn test_jwt_rejects_tampered_signature() {
        let secret = "super-secret-key";
        let t0 = 1_700_000_000_000_i64;
        let claims = sample_claims(t0);
        let jwt = sign_jwt(&claims, secret).unwrap();

        let mut parts: Vec<String> = jwt.split('.').map(String::from).collect();
        parts[1].push('A');
        let tampered = parts.join(".");
        assert!(verify_jwt(&tampered, secret, t0 + 1000).is_err());
        assert_eq!(
            verify_jwt(&jwt, "wrong-secret", t0 + 1000).unwrap_err(),
            JwtError::InvalidSignature
        );
    }

    #[test]
    fn test_cookie_parsing_and_formatting() {
        let cookie = build_session_cookie("a.b.c", true);
        assert!(cookie.contains("sv_session=a.b.c"));
        assert!(cookie.contains("HttpOnly"));
        assert!(cookie.contains("SameSite=Lax"));
        assert!(cookie.contains("Max-Age=86400"));
        assert!(cookie.contains("Secure"));

        let parsed = parse_cookie("foo=bar; sv_session=a.b.c; baz=1", SESSION_COOKIE_NAME);
        assert_eq!(parsed.as_deref(), Some("a.b.c"));
    }
}
