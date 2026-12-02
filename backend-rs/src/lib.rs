pub mod auth;
pub mod cache;
pub mod compute_bridge;
pub mod d1_utils;
pub mod routes;
pub mod spotify;
pub mod types;

use serde_json::json;
use worker::{event, Context, Env, Headers, Method, Request, Response, RouteContext, Router};

use crate::types::format_iso_utc;

fn attach_cors_and_security_headers(mut res: Response, origin: Option<&str>) -> Response {
    let headers = res.headers_mut();
    if let Some(orig) = origin.filter(|o| !o.is_empty()) {
        let _ = headers.set("Access-Control-Allow-Origin", orig);
        let _ = headers.set("Access-Control-Allow-Credentials", "true");
        let _ = headers.set("Vary", "Origin");
    } else {
        let _ = headers.set("Access-Control-Allow-Origin", "*");
    }
    let _ = headers.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    );
    let _ = headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-User-Id, X-Secret-Key, X-D1-Secret",
    );
    let _ = headers.set("Access-Control-Max-Age", "86400");
    let _ = headers.set("X-Content-Type-Options", "nosniff");
    let _ = headers.set("X-Frame-Options", "SAMEORIGIN");
    let _ = headers.set("Referrer-Policy", "no-referrer");
    res
}

async fn handle_health(_req: Request, _ctx: RouteContext<()>) -> worker::Result<Response> {
    Response::from_json(&json!({
        "status": "ok",
        "framework": "Rust workers-rs",
        "edge": "Cloudflare Workers Active",
        "timestamp": format_iso_utc(crate::types::current_time_ms()),
    }))
}

fn register_vault_routes<'a>(router: Router<'a, ()>, prefix: &str) -> Router<'a, ()> {
    let p = |suffix: &str| format!("{prefix}{suffix}");
    router
        .get_async(&p("/stats"), routes::vault::handle_stats)
        .get_async(&p("/top-artists"), routes::vault::handle_top_artists)
        .get_async(&p("/top-tracks"), routes::vault::handle_top_tracks)
        .get_async(&p("/plays"), routes::vault::handle_get_plays)
        .delete_async(&p("/plays"), routes::vault::handle_delete_plays)
        .get_async(&p("/analytics"), routes::vault::handle_analytics)
        .get_async(&p("/analytics/:chart"), routes::vault::handle_analytics)
        .get_async(&p("/ml"), routes::vault::handle_ml)
        .get_async(&p("/track"), routes::vault::handle_track_dive)
        .get_async(&p("/track-dive"), routes::vault::handle_track_dive)
        .get_async(&p("/album"), routes::vault::handle_album_dive)
        .get_async(&p("/album-dive"), routes::vault::handle_album_dive)
        .get_async(&p("/artist"), routes::vault::handle_artist_dive)
        .get_async(&p("/artist-dive"), routes::vault::handle_artist_dive)
        .get_async(&p("/artist/:name"), routes::vault::handle_artist_dive)
        .get_async(&p("/artist-dive/:name"), routes::vault::handle_artist_dive)
        .get_async(&p("/tracks"), routes::vault::handle_get_tracks)
        .get_async(&p("/tracks/:id"), routes::vault::handle_get_track_by_id)
        .put_async(&p("/tracks/:id"), routes::vault::handle_put_track_by_id)
        .get_async(&p("/albums"), routes::vault::handle_get_albums)
        .post_async(&p("/albums"), routes::vault::handle_post_album)
        .get_async(&p("/albums/:id"), routes::vault::handle_get_album_by_id)
        .put_async(&p("/albums/:id"), routes::vault::handle_put_album_by_id)
        .get_async(&p("/artists"), routes::vault::handle_get_artists)
        .post_async(&p("/enrich"), routes::vault::handle_enrich)
        .post_async(&p("/sync-recent"), routes::vault::handle_sync_recent)
        .get_async(&p("/health"), routes::vault::handle_vault_health)
        .get_async(&p("/backup-zip"), routes::vault::handle_backup_zip)
        .put_async(&p("/backup-zip"), routes::vault::handle_backup_zip)
        .post_async(&p("/backup-zip"), routes::vault::handle_backup_zip)
        .get_async(&p("/model/:modelName"), routes::vault::handle_model_r2)
        .put_async(&p("/model/:modelName"), routes::vault::handle_model_r2)
        .post_async(&p("/model/:modelName"), routes::vault::handle_model_r2)
        .post_async(&p("/catalog-sync"), routes::vault::handle_catalog_sync)
        .post_async(&p("/batch-ingest"), routes::vault::handle_batch_ingest)
}

fn register_spotify_routes<'a>(router: Router<'a, ()>, prefix: &str) -> Router<'a, ()> {
    let p = |suffix: &str| format!("{prefix}{suffix}");
    router
        .get_async(&p("/me"), routes::spotify::handle_me)
        .get_async(&p("/playlists"), routes::spotify::handle_get_playlists)
        .post_async(&p("/playlists"), routes::spotify::handle_create_playlist)
        .post_async(&p("/playlists/create"), routes::spotify::handle_create_playlist)
        .get_async(&p("/genres"), routes::spotify::handle_genres)
        .get_async(&p("/telemetry"), routes::spotify::handle_telemetry)
        .get_async(&p("/top-tracks"), routes::spotify::handle_top_tracks)
        .get_async(&p("/top-artists"), routes::spotify::handle_top_artists)
        .get_async(&p("/recently-played"), routes::spotify::handle_recently_played)
        .get_async(&p("/track-preview"), routes::spotify::handle_track_preview)
        .get_async(&p("/artist-image"), routes::spotify::handle_artist_image)
        .get_async(&p("/album-preview"), routes::spotify::handle_album_preview)
        .get_async(&p("/player"), routes::spotify::handle_get_player)
        .post_async(&p("/player"), routes::spotify::handle_post_player)
}

fn register_d1_routes<'a>(router: Router<'a, ()>, prefix: &str) -> Router<'a, ()> {
    let table_path = format!("{prefix}/rest/:table");
    let item_path = format!("{prefix}/rest/:table/:id");
    router
        .get_async(&table_path, routes::d1::handle_rest_get)
        .get_async(&item_path, routes::d1::handle_rest_get)
        .post_async(&table_path, routes::d1::handle_rest_post)
        .put_async(&item_path, routes::d1::handle_rest_update)
        .patch_async(&item_path, routes::d1::handle_rest_update)
        .delete_async(&item_path, routes::d1::handle_rest_delete)
}

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> worker::Result<Response> {
    let origin = req.headers().get("Origin").ok().flatten();
    let req_path = req.path();

    if req.method() == Method::Options {
        let headers = Headers::new();
        let empty = Response::empty()?.with_status(204).with_headers(headers);
        return Ok(attach_cors_and_security_headers(empty, origin.as_deref()));
    }

    let router = Router::new()
        .get_async("/api/health", handle_health)
        .get_async("/health", handle_health)
        // Auth endpoints
        .get_async("/api/auth/login", |req, ctx| async move {
            auth::handle_login(req, ctx.env).await
        })
        .get_async("/api/auth/signin/spotify", |req, ctx| async move {
            auth::handle_login(req, ctx.env).await
        })
        .get_async("/api/auth/callback", |req, ctx| async move {
            auth::handle_callback(req, ctx.env).await
        })
        .get_async("/api/auth/callback/spotify", |req, ctx| async move {
            auth::handle_callback(req, ctx.env).await
        })
        .get_async("/api/auth/session", |req, ctx| async move {
            auth::handle_session(req, ctx.env).await
        })
        .post_async("/api/auth/logout", |req, ctx| async move {
            auth::handle_logout(req, ctx.env).await
        })
        .post_async("/api/auth/signout", |req, ctx| async move {
            auth::handle_logout(req, ctx.env).await
        })
        .get_async("/api/auth/signout", |req, ctx| async move {
            auth::handle_logout(req, ctx.env).await
        })
        // Direct SQL query routes
        .post_async("/api/query", routes::d1::handle_query)
        .post_async("/api/d1/query", routes::d1::handle_query)
        .post_async("/query", routes::d1::handle_query);

    let router = register_vault_routes(router, "/api/vault");
    let router = register_vault_routes(router, "/vault");
    let router = register_spotify_routes(router, "/api/spotify");
    let router = register_spotify_routes(router, "/spotify");
    let router = register_d1_routes(router, "/api");
    let router = register_d1_routes(router, "");

    let router = router.or_else_any_method_async("/*catchall", |req, _ctx| async move {
        Response::from_json(&json!({
            "error": "Endpoint Not Found",
            "path": req.path(),
        }))
        .map(|r| r.with_status(404))
    });

    let res = match router.run(req, env).await {
        Ok(r) => r,
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("no such table") {
                Response::from_json(&json!({
                    "error": "Database not initialized. Please run 'pnpm run init:d1' in your terminal first.",
                    "details": msg,
                }))?
                .with_status(400)
            } else {
                Response::from_json(&json!({
                    "error": if msg.is_empty() { "Internal Server Error".to_string() } else { msg },
                }))?
                .with_status(500)
            }
        }
    };

    // Preserve path metadata for any unhandled error if needed
    let _ = req_path;
    Ok(attach_cors_and_security_headers(res, origin.as_deref()))
}
