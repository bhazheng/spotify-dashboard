use serde::{de::DeserializeOwned, Serialize};
use url::Url;
use worker::{Cache, Env, Headers, Request, Response};

/// Builds a canonical Edge Cache URL key matching `<userId>:<pathname>?<sortedQuery>`.
pub fn canonical_cache_url(raw_url: &str, user_id: &str) -> String {
    match Url::parse(raw_url) {
        Ok(mut parsed) => {
            let mut pairs: Vec<(String, String)> = parsed
                .query_pairs()
                .map(|(k, v)| (k.into_owned(), v.into_owned()))
                .collect();
            pairs.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(&b.1)));
            {
                let mut qp = parsed.query_pairs_mut();
                qp.clear();
                for (k, v) in &pairs {
                    qp.append_pair(k, v);
                }
                qp.append_pair("__uid", user_id);
            }
            parsed.to_string()
        }
        Err(_) => format!("https://vault-cache.internal/{}?__uid={}", raw_url.trim_start_matches('/'), user_id),
    }
}

/// Attempts to match a GET request in Cloudflare's native Edge Cache (`Cache::default()`).
pub async fn edge_cache_match(cache_url: &str, ttl_sec: u32) -> Option<Response> {
    let cache = Cache::default();
    let req = Request::new(cache_url, worker::Method::Get).ok()?;
    let cached = cache.get(&req, false).await.ok().flatten()?;

    let mut headers = Headers::new();
    let _ = headers.set("Content-Type", "application/json");
    let _ = headers.set(
        "Cache-Control",
        &format!("public, s-maxage={ttl_sec}, max-age={ttl_sec}, stale-while-revalidate=86400"),
    );
    let _ = headers.set("X-Cache", "HIT-EDGE");

    let mut res = cached;
    for (k, v) in headers.entries() {
        let _ = res.headers_mut().set(&k, &v);
    }
    Some(res)
}

/// Stores a JSON payload string in Cloudflare's native Edge Cache with `Cache-Control` TTL.
pub async fn edge_cache_put(cache_url: &str, json_body: &str, ttl_sec: u32) {
    let cache = Cache::default();
    let Ok(req) = Request::new(cache_url, worker::Method::Get) else {
        return;
    };
    let Ok(mut res) = Response::ok(json_body) else {
        return;
    };
    let _ = res.headers_mut().set("Content-Type", "application/json");
    let _ = res.headers_mut().set(
        "Cache-Control",
        &format!("public, max-age={ttl_sec}, s-maxage={ttl_sec}"),
    );
    let _ = cache.put(&req, res).await;
}

/// Deletes a cached entry from Cloudflare's native Edge Cache.
pub async fn edge_cache_delete(cache_url: &str) {
    let cache = Cache::default();
    if let Ok(req) = Request::new(cache_url, worker::Method::Get) {
        let _ = cache.delete(&req, false).await;
    }
}

/// Reads and deserializes a JSON object from the `BUCKET` R2 binding.
pub async fn r2_get_json<T: DeserializeOwned>(env: &Env, key: &str) -> Option<T> {
    let bucket = env.bucket("BUCKET").ok()?;
    let object = bucket.get(key).execute().await.ok().flatten()?;
    let body = object.body()?;
    let bytes = body.bytes().await.ok()?;
    serde_json::from_slice::<T>(&bytes).ok()
}

/// Serializes and writes a JSON object to the `BUCKET` R2 binding.
pub async fn r2_put_json<T: Serialize>(
    env: &Env,
    key: &str,
    value: &T,
    custom_meta: Vec<(&str, String)>,
) -> worker::Result<()> {
    let bucket = env.bucket("BUCKET")?;
    let json_bytes = serde_json::to_vec(value)
        .map_err(|e| worker::Error::RustError(format!("R2 JSON encode error: {e}")))?;

    let mut builder = bucket.put(key, json_bytes);
    let http_meta = worker::HttpMetadata {
        content_type: Some("application/json".to_string()),
        ..Default::default()
    };
    builder = builder.http_metadata(http_meta);
    if !custom_meta.is_empty() {
        let map: std::collections::HashMap<String, String> = custom_meta
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect();
        builder = builder.custom_metadata(map);
    }
    builder.execute().await?;
    Ok(())
}

/// Writes raw bytes to the `BUCKET` R2 binding.
pub async fn r2_put_bytes(
    env: &Env,
    key: &str,
    bytes: Vec<u8>,
    content_type: &str,
    custom_meta: Vec<(&str, String)>,
) -> worker::Result<()> {
    let bucket = env.bucket("BUCKET")?;
    let mut builder = bucket.put(key, bytes);
    let http_meta = worker::HttpMetadata {
        content_type: Some(content_type.to_string()),
        ..Default::default()
    };
    builder = builder.http_metadata(http_meta);
    if !custom_meta.is_empty() {
        let map: std::collections::HashMap<String, String> = custom_meta
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect();
        builder = builder.custom_metadata(map);
    }
    builder.execute().await?;
    Ok(())
}

/// Deletes all R2 objects under a given key prefix (used to invalidate user caches on ingest/delete).
pub async fn r2_delete_prefix(env: &Env, prefix: &str) {
    let Ok(bucket) = env.bucket("BUCKET") else {
        return;
    };
    let Ok(list) = bucket.list().prefix(prefix.to_string()).execute().await else {
        return;
    };
    for obj in list.objects() {
        let _ = bucket.delete(obj.key()).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_canonical_cache_url_sorts_query_and_isolates_user() {
        let u1 = canonical_cache_url(
            "https://example.com/api/vault/stats?end=200&start=100",
            "user-a",
        );
        let u2 = canonical_cache_url(
            "https://example.com/api/vault/stats?start=100&end=200",
            "user-a",
        );
        let u3 = canonical_cache_url(
            "https://example.com/api/vault/stats?start=100&end=200",
            "user-b",
        );
        assert_eq!(u1, u2);
        assert_ne!(u1, u3);
        assert!(u1.contains("__uid=user-a"));
    }
}
