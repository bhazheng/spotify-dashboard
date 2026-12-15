use std::cell::RefCell;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::rc::Rc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use worker::{D1Database, Delay, Headers, Method, Request, Response, RouteContext};

use crate::auth::resolve_identity;
use crate::cache::{
    canonical_cache_url, edge_cache_delete, edge_cache_match, edge_cache_put, r2_delete_prefix,
    r2_get_json, r2_put_bytes, r2_put_json,
};
use crate::compute_bridge::{
    compute_analytics_records, extract_chart_metric, run_ml_model_records, MlParams, PlayRecord,
};
use crate::d1_utils::{
    build_multi_row_insert, d1_batch_execute, d1_query, d1_run, prepare_stmt, sanitize_identifier,
    SqlStatement,
};
use crate::routes::d1::decode_uri_component;
use crate::spotify::spotify_fetch;
use crate::types::{
    civil_from_days, current_time_ms, day_of_week_from_days, days_from_civil, format_date_utc,
    format_iso_utc, parse_iso8601_millis, ClientTimezoneInfo, DateRangeFilter,
};

const PLAYS_CACHE_TTL_MS: i64 = 15 * 60 * 1000;
const D1_PLAY_CHUNK_SIZE: usize = 10_000;

#[derive(Clone)]
struct CachedUserPlays {
    cached_at_ms: i64,
    records: Rc<Vec<PlayRecord>>,
}

thread_local! {
    static ISOLATE_PLAYS_CACHE: RefCell<HashMap<String, CachedUserPlays>> = RefCell::new(HashMap::new());
    static RESOLVED_USER_CACHE: RefCell<HashMap<String, (i64, String)>> = RefCell::new(HashMap::new());
}

fn invalidate_isolate_cache(user_id: &str) {
    ISOLATE_PLAYS_CACHE.with(|cache| {
        let mut map = cache.borrow_mut();
        map.retain(|k, _| !k.starts_with(user_id));
    });
    RESOLVED_USER_CACHE.with(|cache| {
        cache.borrow_mut().clear();
    });
}

async fn invalidate_user_caches(env: &worker::Env, user_id: &str) {
    invalidate_isolate_cache(user_id);
    if !user_id.is_empty() {
        r2_delete_prefix(env, &format!("vault-cache-v2/{user_id}/")).await;
        r2_delete_prefix(env, &format!("vault-cache-v1/{user_id}/")).await;
        r2_delete_prefix(env, &format!("models-v2/{user_id}/")).await;
        r2_delete_prefix(env, &format!("snapshots/{user_id}/")).await;
    }
}

fn query_param(req: &Request, key: &str) -> Option<String> {
    req.url().ok()?.query_pairs().find_map(|(k, v)| {
        if k == key {
            Some(v.into_owned())
        } else {
            None
        }
    })
}

pub fn parse_timestamp_param(val: Option<&str>) -> i64 {
    let Some(s) = val else {
        return 0;
    };
    let trimmed = s.trim();
    if trimmed.is_empty() || trimmed == "undefined" || trimmed == "null" || trimmed == "0" {
        return 0;
    }
    match trimmed.parse::<f64>() {
        Ok(n) if n.is_finite() && n > 0.0 => n as i64,
        _ => 0,
    }
}

pub fn is_all_time_range(start: i64, end: i64, now_ms: i64) -> bool {
    start <= 0 && (end <= 0 || end >= now_ms - 86_400_000)
}

fn json_with_cache(data: &Value, status: u16, cache_control: &str) -> worker::Result<Response> {
    let mut res = Response::from_json(data)?.with_status(status);
    let _ = res.headers_mut().set("Cache-Control", cache_control);
    Ok(res)
}

fn round_one_decimal(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

#[derive(Debug, Deserialize)]
struct CountRow {
    #[allow(dead_code)]
    c: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct DistinctUserRow {
    user_id: Option<String>,
}

/// Resolves the effective user partition in D1, adopting legacy single-user partitions seamlessly.
async fn resolve_effective_user_id(db: &D1Database, requested_user_id: &str) -> String {
    let req_user = if requested_user_id.is_empty() {
        "default-user"
    } else {
        requested_user_id
    };

    let now_ms = current_time_ms();
    if let Some(cached) = RESOLVED_USER_CACHE.with(|cache| {
        cache
            .borrow()
            .get(req_user)
            .filter(|(ts, _)| now_ms - *ts < 300_000)
            .map(|(_, v)| v.clone())
    }) {
        return cached;
    }

    if let Ok(rows) = d1_query::<CountRow>(
        db,
        "SELECT 1 as c FROM plays WHERE user_id = ? LIMIT 1",
        &[json!(req_user)],
    )
    .await
    {
        if !rows.is_empty() {
            let resolved = req_user.to_string();
            RESOLVED_USER_CACHE.with(|cache| {
                cache.borrow_mut().insert(req_user.to_string(), (now_ms, resolved.clone()));
            });
            return resolved;
        }
    }

    if let Ok(users) =
        d1_query::<DistinctUserRow>(db, "SELECT DISTINCT user_id FROM plays LIMIT 2", &[]).await
    {
        if users.len() == 1 {
            if let Some(found_id) = users[0].user_id.as_deref().filter(|s| !s.is_empty()) {
                if req_user != "default-user" && req_user != "anon" && req_user != found_id {
                    let _ = d1_run(
                        db,
                        "UPDATE plays SET user_id = ? WHERE user_id = ?",
                        &[json!(req_user), json!(found_id)],
                    )
                    .await;
                    invalidate_isolate_cache(found_id);
                    invalidate_isolate_cache(req_user);
                    return req_user.to_string();
                }
                return found_id.to_string();
            }
        }
    }

    req_user.to_string()
}

#[derive(Debug, Deserialize)]
struct D1PlayRow {
    ts: i64,
    ms_played: i64,
    master_metadata_track_name: String,
    master_metadata_album_artist_name: String,
    master_metadata_album_album_name: Option<String>,
    album_image_url: Option<String>,
    reason_start: Option<String>,
    reason_end: Option<String>,
    platform: Option<String>,
    spotify_track_uri: Option<String>,
}

impl From<D1PlayRow> for PlayRecord {
    fn from(r: D1PlayRow) -> Self {
        PlayRecord {
            ts: r.ts,
            ms_played: r.ms_played,
            master_metadata_album_artist_name: r.master_metadata_album_artist_name,
            master_metadata_track_name: r.master_metadata_track_name,
            master_metadata_album_album_name: r.master_metadata_album_album_name,
            album_image_url: r.album_image_url,
            reason_start: r.reason_start,
            reason_end: r.reason_end,
            platform: r.platform,
            spotify_track_uri: r.spotify_track_uri,
        }
    }
}

/// Compact string-table-deduplicated + timestamp-delta-encoded play history snapshot.
/// Cuts 125k plays from ~30 MB raw JSON down to ~3 MB in R2 so cold Worker isolates
/// can load full history with **0 D1 rows read**.
#[derive(Debug, Serialize, Deserialize)]
struct CompactPlaysSnapshot {
    a: Vec<String>,
    al: Vec<String>,
    im: Vec<String>,
    u: Vec<String>,
    r: Vec<String>,
    pl: Vec<String>,
    /// (track_name, artist_idx, album_idx_plus1, image_idx_plus1, uri_idx_plus1)
    t: Vec<(String, u32, u32, u32, u32)>,
    ts0: i64,
    /// (ts_delta, ms_played, track_idx, reason_start_plus1, reason_end_plus1, platform_plus1)
    p: Vec<(i64, i64, u32, u16, u16, u16)>,
}

impl CompactPlaysSnapshot {
    fn from_records(records: &[PlayRecord]) -> Self {
        let mut a_map: HashMap<&str, u32> = HashMap::new();
        let mut al_map: HashMap<&str, u32> = HashMap::new();
        let mut im_map: HashMap<&str, u32> = HashMap::new();
        let mut u_map: HashMap<&str, u32> = HashMap::new();
        let mut r_map: HashMap<&str, u16> = HashMap::new();
        let mut pl_map: HashMap<&str, u16> = HashMap::new();
        let mut t_map: HashMap<(&str, u32, u32, u32, u32), u32> = HashMap::new();

        let mut a: Vec<String> = Vec::new();
        let mut al: Vec<String> = Vec::new();
        let mut im: Vec<String> = Vec::new();
        let mut u: Vec<String> = Vec::new();
        let mut r: Vec<String> = Vec::new();
        let mut pl: Vec<String> = Vec::new();
        let mut t: Vec<(String, u32, u32, u32, u32)> = Vec::new();
        let mut p: Vec<(i64, i64, u32, u16, u16, u16)> = Vec::with_capacity(records.len());

        let ts0 = records.first().map(|rec| rec.ts).unwrap_or(0);
        let mut prev_ts = ts0;

        for rec in records {
            let art_str = rec.master_metadata_album_artist_name.as_str();
            let art_idx = if let Some(&i) = a_map.get(art_str) {
                i
            } else {
                let i = a.len() as u32;
                a_map.insert(art_str, i);
                a.push(art_str.to_string());
                i
            };

            let alb_idx1 = match rec.master_metadata_album_album_name.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => {
                    let i = if let Some(&idx) = al_map.get(s) {
                        idx
                    } else {
                        let idx = al.len() as u32;
                        al_map.insert(s, idx);
                        al.push(s.to_string());
                        idx
                    };
                    i + 1
                }
                None => 0,
            };

            let img_idx1 = match rec.album_image_url.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => {
                    let i = if let Some(&idx) = im_map.get(s) {
                        idx
                    } else {
                        let idx = im.len() as u32;
                        im_map.insert(s, idx);
                        im.push(s.to_string());
                        idx
                    };
                    i + 1
                }
                None => 0,
            };

            let uri_idx1 = match rec.spotify_track_uri.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => {
                    let i = if let Some(&idx) = u_map.get(s) {
                        idx
                    } else {
                        let idx = u.len() as u32;
                        u_map.insert(s, idx);
                        u.push(s.to_string());
                        idx
                    };
                    i + 1
                }
                None => 0,
            };

            let trk_str = rec.master_metadata_track_name.as_str();
            let trk_key = (trk_str, art_idx, alb_idx1, img_idx1, uri_idx1);
            let trk_idx = if let Some(&i) = t_map.get(&trk_key) {
                i
            } else {
                let i = t.len() as u32;
                t_map.insert(trk_key, i);
                t.push((trk_str.to_string(), art_idx, alb_idx1, img_idx1, uri_idx1));
                i
            };

            let rs_idx1 = match rec.reason_start.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => {
                    let i = if let Some(&idx) = r_map.get(s) {
                        idx
                    } else {
                        let idx = r.len() as u16;
                        r_map.insert(s, idx);
                        r.push(s.to_string());
                        idx
                    };
                    i + 1
                }
                None => 0,
            };

            let re_idx1 = match rec.reason_end.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => {
                    let i = if let Some(&idx) = r_map.get(s) {
                        idx
                    } else {
                        let idx = r.len() as u16;
                        r_map.insert(s, idx);
                        r.push(s.to_string());
                        idx
                    };
                    i + 1
                }
                None => 0,
            };

            let pl_idx1 = match rec.platform.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => {
                    let i = if let Some(&idx) = pl_map.get(s) {
                        idx
                    } else {
                        let idx = pl.len() as u16;
                        pl_map.insert(s, idx);
                        pl.push(s.to_string());
                        idx
                    };
                    i + 1
                }
                None => 0,
            };

            let ts_delta = rec.ts - prev_ts;
            prev_ts = rec.ts;
            p.push((ts_delta, rec.ms_played, trk_idx, rs_idx1, re_idx1, pl_idx1));
        }

        CompactPlaysSnapshot {
            a,
            al,
            im,
            u,
            r,
            pl,
            t,
            ts0,
            p,
        }
    }

    fn into_records(self) -> Vec<PlayRecord> {
        let mut out = Vec::with_capacity(self.p.len());
        let mut cur_ts = self.ts0;
        for (ts_delta, ms_played, trk_idx, rs1, re1, pl1) in self.p {
            cur_ts += ts_delta;
            let Some((trk_name, art_idx, alb1, img1, uri1)) = self.t.get(trk_idx as usize) else {
                continue;
            };
            let artist = self
                .a
                .get(*art_idx as usize)
                .cloned()
                .unwrap_or_default();
            let album = if *alb1 > 0 {
                self.al.get((*alb1 - 1) as usize).cloned()
            } else {
                None
            };
            let image = if *img1 > 0 {
                self.im.get((*img1 - 1) as usize).cloned()
            } else {
                None
            };
            let uri = if *uri1 > 0 {
                self.u.get((*uri1 - 1) as usize).cloned()
            } else {
                None
            };
            let reason_start = if rs1 > 0 {
                self.r.get((rs1 - 1) as usize).cloned()
            } else {
                None
            };
            let reason_end = if re1 > 0 {
                self.r.get((re1 - 1) as usize).cloned()
            } else {
                None
            };
            let platform = if pl1 > 0 {
                self.pl.get((pl1 - 1) as usize).cloned()
            } else {
                None
            };
            out.push(PlayRecord {
                ts: cur_ts,
                ms_played,
                master_metadata_album_artist_name: artist,
                master_metadata_track_name: trk_name.clone(),
                master_metadata_album_album_name: album,
                album_image_url: image,
                reason_start,
                reason_end,
                platform,
                spotify_track_uri: uri,
            });
        }
        out
    }
}

/// Loads user plays with 3-tier zero-D1-waste strategy:
/// 1. L1 hot isolate `Rc<Vec<PlayRecord>>` (0ms, 0 D1 rows)
/// 2. L2 R2 compact deduplicated snapshot `snapshots/{user_id}/plays-v1.json` (~50ms, 0 D1 rows)
/// 3. L3 D1 O(log N) keyset cursor pagination (once per ingest/sync, then persisted to R2)
async fn load_plays_batched(
    db: &D1Database,
    env: &worker::Env,
    user_id: &str,
    max_rows: Option<usize>,
) -> Result<Rc<Vec<PlayRecord>>, String> {
    let cache_key = format!(
        "{}_{}",
        user_id,
        max_rows.map(|m| m.to_string()).unwrap_or_else(|| "all".into())
    );
    let now = current_time_ms();

    let cached = ISOLATE_PLAYS_CACHE.with(|c| {
        c.borrow().get(&cache_key).and_then(|entry| {
            if now - entry.cached_at_ms < PLAYS_CACHE_TTL_MS && !entry.records.is_empty() {
                Some(Rc::clone(&entry.records))
            } else {
                None
            }
        })
    });
    if let Some(records) = cached {
        return Ok(records);
    }

    // L2: Check compact R2 snapshot when loading full history (0 D1 rows read!)
    let snapshot_key = format!("snapshots/{user_id}/plays-v1.json");
    if max_rows.is_none() {
        if let Some(snapshot) = r2_get_json::<CompactPlaysSnapshot>(env, &snapshot_key).await {
            let records = Rc::new(snapshot.into_records());
            if !records.is_empty() {
                ISOLATE_PLAYS_CACHE.with(|c| {
                    c.borrow_mut().insert(
                        cache_key,
                        CachedUserPlays {
                            cached_at_ms: current_time_ms(),
                            records: Rc::clone(&records),
                        },
                    );
                });
                return Ok(records);
            }
        }
    }

    let mut collected: Vec<PlayRecord> = Vec::new();
    let mut cursor_ts: Option<i64> = None;

    let newest_first = max_rows.is_some();
    let order_dir = if newest_first { "DESC" } else { "ASC" };
    let cursor_op = if newest_first { "<" } else { ">" };

    loop {
        let remaining = max_rows.map(|m| m.saturating_sub(collected.len()));
        if remaining == Some(0) {
            break;
        }
        let batch_limit = remaining
            .map(|r| r.min(D1_PLAY_CHUNK_SIZE))
            .unwrap_or(D1_PLAY_CHUNK_SIZE);

        let (sql, params) = if let Some(last_ts) = cursor_ts {
            (
                format!(
                    "SELECT
                        p.timestamp as ts,
                        p.ms_played,
                        COALESCE(t.name, '') as master_metadata_track_name,
                        COALESCE(t.artist, '') as master_metadata_album_artist_name,
                        t.album_name as master_metadata_album_album_name,
                        NULLIF(t.album_image_url, '') as album_image_url,
                        p.reason_start,
                        CASE
                            WHEN (p.reason_end IS NULL OR p.reason_end = '') AND p.is_skip = 1 THEN 'fwdbtn'
                            ELSE p.reason_end
                        END as reason_end,
                        p.platform,
                        COALESCE(NULLIF(t.spotify_uri, ''), p.track_uri) as spotify_track_uri
                    FROM plays p
                    JOIN tracks t ON p.track_uri = t.id
                    WHERE p.user_id = ? AND p.timestamp {cursor_op} ?
                    ORDER BY p.timestamp {order_dir}
                    LIMIT ?"
                ),
                vec![json!(user_id), json!(last_ts), json!(batch_limit as i64)],
            )
        } else {
            (
                format!(
                    "SELECT
                        p.timestamp as ts,
                        p.ms_played,
                        COALESCE(t.name, '') as master_metadata_track_name,
                        COALESCE(t.artist, '') as master_metadata_album_artist_name,
                        t.album_name as master_metadata_album_album_name,
                        NULLIF(t.album_image_url, '') as album_image_url,
                        p.reason_start,
                        CASE
                            WHEN (p.reason_end IS NULL OR p.reason_end = '') AND p.is_skip = 1 THEN 'fwdbtn'
                            ELSE p.reason_end
                        END as reason_end,
                        p.platform,
                        COALESCE(NULLIF(t.spotify_uri, ''), p.track_uri) as spotify_track_uri
                    FROM plays p
                    JOIN tracks t ON p.track_uri = t.id
                    WHERE p.user_id = ?
                    ORDER BY p.timestamp {order_dir}
                    LIMIT ?"
                ),
                vec![json!(user_id), json!(batch_limit as i64)],
            )
        };

        let rows = match d1_query::<D1PlayRow>(db, &sql, &params).await {
            Ok(r) => r,
            Err(first_err) => {
                // Single brief backoff retry for transient D1 burst overload
                Delay::from(Duration::from_millis(250)).await;
                match d1_query::<D1PlayRow>(db, &sql, &params).await {
                    Ok(r) => r,
                    Err(retry_err) => {
                        return Err(format!(
                            "D1 read failed ({}): {}",
                            if retry_err.to_string().to_lowercase().contains("limit")
                                || retry_err.to_string().to_lowercase().contains("quota")
                            {
                                "daily free-tier 5M row-read quota exceeded; resets at 00:00 UTC"
                            } else {
                                "temporarily busy"
                            },
                            first_err
                        ));
                    }
                }
            }
        };

        let fetched = rows.len();
        if let Some(last) = rows.last() {
            cursor_ts = Some(last.ts);
        }
        collected.extend(rows.into_iter().map(PlayRecord::from));

        if fetched < batch_limit {
            break;
        }
        // Light cooperative pacing prevents tripping D1's 10-second burst resource limiter
        Delay::from(Duration::from_millis(20)).await;
    }

    if newest_first {
        collected.reverse();
    }

    let records = Rc::new(collected);
    if !records.is_empty() {
        ISOLATE_PLAYS_CACHE.with(|c| {
            c.borrow_mut().insert(
                cache_key,
                CachedUserPlays {
                    cached_at_ms: current_time_ms(),
                    records: Rc::clone(&records),
                },
            );
        });
        // Persist compact snapshot to R2 so future cold isolates read 0 D1 rows
        if max_rows.is_none() {
            let snapshot = CompactPlaysSnapshot::from_records(&records);
            let _ = r2_put_json(
                env,
                &snapshot_key,
                &snapshot,
                vec![("userId", user_id.to_string())],
            )
            .await;
        }
    }

    Ok(records)
}

// ============================================================================
// 1. GET /stats
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StatsTotalsRow {
    total_plays: Option<i64>,
    total_ms_played: Option<i64>,
    min_date: Option<i64>,
    max_date: Option<i64>,
}

pub async fn handle_stats(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let cache_url = canonical_cache_url(req.url()?.as_str(), &raw_user);
    if let Some(hit) = edge_cache_match(&cache_url, 1800).await {
        return Ok(hit);
    }

    let raw_start = parse_timestamp_param(query_param(&req, "start").as_deref());
    let raw_end = parse_timestamp_param(query_param(&req, "end").as_deref());
    let all_time = is_all_time_range(raw_start, raw_end, current_time_ms());

    let r2_key = format!("vault-cache-v2/{raw_user}/stats.json");
    if all_time && !raw_user.is_empty() {
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 1800).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let db = ctx.env.d1("DB")?;
    let user_id = resolve_effective_user_id(&db, &raw_user).await;
    if all_time && user_id != raw_user && !user_id.is_empty() {
        let resolved_r2_key = format!("vault-cache-v2/{user_id}/stats.json");
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &resolved_r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 1800).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let sql = if all_time {
        "SELECT COUNT(*) as totalPlays, SUM(ms_played) as totalMsPlayed, MIN(timestamp) as minDate, MAX(timestamp) as maxDate FROM plays WHERE user_id = ?"
    } else {
        "SELECT COUNT(*) as totalPlays, SUM(ms_played) as totalMsPlayed, MIN(timestamp) as minDate, MAX(timestamp) as maxDate FROM plays WHERE user_id = ? AND timestamp >= ? AND timestamp <= ?"
    };
    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(raw_start), json!(raw_end)]
    };

    match d1_query::<StatsTotalsRow>(&db, sql, &params).await {
        Ok(rows) => {
            let totals = rows.into_iter().next();
            let total_plays = totals.as_ref().and_then(|t| t.total_plays).unwrap_or(0);
            let total_ms = totals.as_ref().and_then(|t| t.total_ms_played).unwrap_or(0);
            let first_play = totals
                .as_ref()
                .and_then(|t| t.min_date)
                .map(format_iso_utc)
                .unwrap_or_else(|| "Unknown".to_string());
            let last_play = totals
                .as_ref()
                .and_then(|t| t.max_date)
                .map(format_iso_utc)
                .unwrap_or_else(|| "Unknown".to_string());

            let payload = json!({
                "totalPlays": total_plays,
                "totalMsPlayed": total_ms,
                "firstPlayDate": first_play,
                "lastPlayDate": last_play,
                "userId": user_id,
                "isDataInDatabase": total_plays > 0,
                "storageTarget": "cloudflare-d1-r2",
                "source": "d1-rust-native",
            });

            if total_plays > 0 {
                if all_time {
                    let final_r2_key = format!("vault-cache-v2/{user_id}/stats.json");
                    let _ = r2_put_json(&ctx.env, &final_r2_key, &payload, vec![]).await;
                }
                edge_cache_put(&cache_url, &payload.to_string(), 1800).await;
                json_with_cache(
                    &payload,
                    200,
                    "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
                )
            } else {
                json_with_cache(&payload, 200, "no-cache")
            }
        }
        Err(_) => Response::from_json(&json!({
            "totalPlays": 0,
            "totalMsPlayed": 0,
            "firstPlayDate": "Unknown",
            "lastPlayDate": "Unknown",
            "userId": user_id,
            "isDataInDatabase": false,
            "storageTarget": "cloudflare-d1-r2",
            "source": "d1-rust-native",
        })),
    }
}

// ============================================================================
// 2. GET /top-artists
// ============================================================================

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TopArtistRow {
    name: String,
    plays: i64,
    ms: i64,
    image_url: Option<String>,
}

pub async fn handle_top_artists(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let cache_url = canonical_cache_url(req.url()?.as_str(), &raw_user);
    if let Some(hit) = edge_cache_match(&cache_url, 1800).await {
        return Ok(hit);
    }

    let raw_start = parse_timestamp_param(query_param(&req, "start").as_deref());
    let raw_end = parse_timestamp_param(query_param(&req, "end").as_deref());
    let all_time = is_all_time_range(raw_start, raw_end, current_time_ms());
    let sort_by = if query_param(&req, "sortBy").as_deref() == Some("plays") {
        "plays"
    } else {
        "ms"
    };
    let limit = query_param(&req, "limit")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(100)
        .clamp(1, 500);

    let r2_key = format!("vault-cache-v2/{raw_user}/top-artists_{sort_by}_{limit}.json");
    if all_time && !raw_user.is_empty() {
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 1800).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let db = ctx.env.d1("DB")?;
    let user_id = resolve_effective_user_id(&db, &raw_user).await;
    if all_time && user_id != raw_user && !user_id.is_empty() {
        let resolved_r2_key =
            format!("vault-cache-v2/{user_id}/top-artists_{sort_by}_{limit}.json");
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &resolved_r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 1800).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    // 2-stage aggregation: collapse plays -> unique track_uri on covering index first (~10x fewer tracks lookups)
    let sql = format!(
        "WITH per_track AS (
            SELECT
                p.track_uri,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
            FROM plays p
            WHERE p.user_id = ? {time_clause}
            GROUP BY p.track_uri
        ),
        top_a AS (
            SELECT
                t.artist as name,
                SUM(pt.plays) as plays,
                SUM(pt.ms) as ms
            FROM per_track pt
            JOIN tracks t ON pt.track_uri = t.id
            GROUP BY t.artist
            ORDER BY {sort_by} DESC
            LIMIT ?
        )
        SELECT
            top_a.name,
            top_a.plays,
            top_a.ms,
            a.image_url as imageUrl
        FROM top_a
        LEFT JOIN artists a ON a.name = top_a.name
        ORDER BY top_a.{sort_by} DESC"
    );
    let params = if all_time {
        vec![json!(user_id), json!(limit)]
    } else {
        vec![json!(user_id), json!(raw_start), json!(raw_end), json!(limit)]
    };

    match d1_query::<TopArtistRow>(&db, &sql, &params).await {
        Ok(rows) => {
            let has_rows = !rows.is_empty();
            let payload = serde_json::to_value(&rows).unwrap_or_else(|_| json!([]));
            if has_rows {
                if all_time {
                    let final_r2_key =
                        format!("vault-cache-v2/{user_id}/top-artists_{sort_by}_{limit}.json");
                    let _ = r2_put_json(&ctx.env, &final_r2_key, &payload, vec![]).await;
                }
                edge_cache_put(&cache_url, &payload.to_string(), 1800).await;
                json_with_cache(
                    &payload,
                    200,
                    "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
                )
            } else {
                json_with_cache(&payload, 200, "no-cache")
            }
        }
        Err(_) => Response::from_json(&json!([])),
    }
}

// ============================================================================
// 3. GET /top-tracks
// ============================================================================

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TopTrackRow {
    name: String,
    artist: String,
    uri: String,
    album_image_url: Option<String>,
    audio_preview_url: Option<String>,
    plays: i64,
    ms: i64,
}

pub async fn handle_top_tracks(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let cache_url = canonical_cache_url(req.url()?.as_str(), &raw_user);
    if let Some(hit) = edge_cache_match(&cache_url, 1800).await {
        return Ok(hit);
    }

    let raw_start = parse_timestamp_param(query_param(&req, "start").as_deref());
    let raw_end = parse_timestamp_param(query_param(&req, "end").as_deref());
    let all_time = is_all_time_range(raw_start, raw_end, current_time_ms());
    let sort_by = if query_param(&req, "sortBy").as_deref() == Some("plays") {
        "plays"
    } else {
        "ms"
    };
    let limit = query_param(&req, "limit")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(100)
        .clamp(1, 500);

    let r2_key = format!("vault-cache-v2/{raw_user}/top-tracks_{sort_by}_{limit}.json");
    if all_time && !raw_user.is_empty() {
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 1800).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let db = ctx.env.d1("DB")?;
    let user_id = resolve_effective_user_id(&db, &raw_user).await;
    if all_time && user_id != raw_user && !user_id.is_empty() {
        let resolved_r2_key =
            format!("vault-cache-v2/{user_id}/top-tracks_{sort_by}_{limit}.json");
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &resolved_r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 1800).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    let sql = format!(
        "WITH top_t AS (
            SELECT
                p.track_uri as uri,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
            FROM plays p
            WHERE p.user_id = ? {time_clause}
            GROUP BY p.track_uri
            ORDER BY {sort_by} DESC
            LIMIT ?
        )
        SELECT
            t.name as name,
            t.artist as artist,
            t.id as uri,
            t.album_image_url as albumImageUrl,
            t.audio_preview_url as audioPreviewUrl,
            top_t.plays,
            top_t.ms
        FROM top_t
        JOIN tracks t ON t.id = top_t.uri
        ORDER BY top_t.{sort_by} DESC"
    );
    let params = if all_time {
        vec![json!(user_id), json!(limit)]
    } else {
        vec![json!(user_id), json!(raw_start), json!(raw_end), json!(limit)]
    };

    match d1_query::<TopTrackRow>(&db, &sql, &params).await {
        Ok(rows) => {
            let has_rows = !rows.is_empty();
            let payload = serde_json::to_value(&rows).unwrap_or_else(|_| json!([]));
            if has_rows {
                if all_time {
                    let final_r2_key =
                        format!("vault-cache-v2/{user_id}/top-tracks_{sort_by}_{limit}.json");
                    let _ = r2_put_json(&ctx.env, &final_r2_key, &payload, vec![]).await;
                }
                edge_cache_put(&cache_url, &payload.to_string(), 1800).await;
                json_with_cache(
                    &payload,
                    200,
                    "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
                )
            } else {
                json_with_cache(&payload, 200, "no-cache")
            }
        }
        Err(_) => Response::from_json(&json!([])),
    }
}

// ============================================================================
// 4. GET & DELETE /plays
// ============================================================================

#[derive(Debug, Serialize, Deserialize)]
struct PlayLogOutputRow {
    ts: i64,
    ms_played: i64,
    master_metadata_track_name: String,
    master_metadata_album_artist_name: String,
    master_metadata_album_album_name: Option<String>,
    album_image_url: Option<String>,
    reason_start: Option<String>,
    reason_end: Option<String>,
    platform: Option<String>,
    spotify_track_uri: Option<String>,
}

pub async fn handle_get_plays(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let start = query_param(&req, "start")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0)
        .max(0);
    let now_ms = current_time_ms();
    let end = query_param(&req, "end")
        .and_then(|s| s.parse::<i64>().ok())
        .filter(|&e| e > 0)
        .unwrap_or(now_ms);
    let limit = query_param(&req, "limit")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(20_000)
        .clamp(1, 50_000);
    let offset = query_param(&req, "offset")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0)
        .max(0);

    let db = ctx.env.d1("DB")?;
    let rows = d1_query::<PlayLogOutputRow>(
        &db,
        "SELECT
            p.timestamp as ts,
            p.ms_played,
            t.name as master_metadata_track_name,
            t.artist as master_metadata_album_artist_name,
            t.album_name as master_metadata_album_album_name,
            t.album_image_url,
            p.reason_start,
            p.reason_end,
            p.platform,
            t.id as spotify_track_uri
        FROM plays p
        JOIN tracks t ON p.track_uri = t.id
        WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ?
        ORDER BY p.timestamp ASC
        LIMIT ? OFFSET ?",
        &[
            json!(ident.user_id),
            json!(start),
            json!(end),
            json!(limit),
            json!(offset),
        ],
    )
    .await?;

    json_with_cache(
        &serde_json::to_value(&rows).unwrap_or_else(|_| json!([])),
        200,
        "private, max-age=30",
    )
}

pub async fn handle_delete_plays(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let db = ctx.env.d1("DB")?;
    d1_run(
        &db,
        "DELETE FROM plays WHERE user_id = ?",
        &[json!(ident.user_id)],
    )
    .await?;
    invalidate_user_caches(&ctx.env, &ident.user_id).await;
    Response::from_json(&json!({
        "success": true,
        "message": "Plays successfully cleared."
    }))
}

// ============================================================================
// 5. GET /analytics & /analytics/:chart (L2 Edge -> L3 R2 -> D1 SQL Pushdown -> R2 Snapshot)
// ============================================================================

pub async fn handle_analytics(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let cache_url = canonical_cache_url(req.url()?.as_str(), &raw_user);
    if let Some(hit) = edge_cache_match(&cache_url, 86400).await {
        return Ok(hit);
    }

    let chart = ctx
        .param("chart")
        .cloned()
        .or_else(|| query_param(&req, "chart"))
        .or_else(|| query_param(&req, "metric"))
        .unwrap_or_default();

    let raw_start = parse_timestamp_param(query_param(&req, "start").as_deref());
    let raw_end = parse_timestamp_param(query_param(&req, "end").as_deref());
    let now_ms = current_time_ms();
    let all_time = is_all_time_range(raw_start, raw_end, now_ms);
    let tz_offset = query_param(&req, "tzOffset")
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(0);

    let chart_slug = match chart.as_str() {
        "" => "all",
        "behavior" => "behavior_v2",
        other => other,
    };
    let tz_key = if matches!(chart_slug, "golden-hour" | "goldenHour" | "calendar" | "all") {
        format!("_tz{tz_offset}")
    } else {
        String::new()
    };
    let r2_key = format!("vault-cache-v2/{raw_user}/chart_{chart_slug}{tz_key}.json");
    if all_time && !raw_user.is_empty() {
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 86400).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let db = ctx.env.d1("DB")?;
    let user_id = resolve_effective_user_id(&db, &raw_user).await;
    if all_time && user_id != raw_user && !user_id.is_empty() {
        let resolved_r2_key = format!("vault-cache-v2/{user_id}/chart_{chart_slug}{tz_key}.json");
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &resolved_r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 86400).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
            )?;
            let _ = res.headers_mut().set("X-Vault-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let sql_fast_result: Option<Value> = match chart.as_str() {
        "velocity" => compute_velocity_sql(&db, &user_id, raw_start, raw_end, all_time)
            .await
            .ok(),
        "golden-hour" | "goldenHour" => {
            compute_golden_hour_sql(&db, &user_id, raw_start, raw_end, all_time, tz_offset)
                .await
                .ok()
        }
        "behavior" => compute_behavior_sql(&db, &user_id, raw_start, raw_end, all_time)
            .await
            .ok(),
        "duration" => compute_duration_sql(&db, &user_id, raw_start, raw_end, all_time)
            .await
            .ok(),
        "albums" => compute_albums_sql(&db, &user_id, raw_start, raw_end, all_time, 50)
            .await
            .ok(),
        "calendar" => {
            compute_calendar_sql(&db, &user_id, raw_start, raw_end, all_time, tz_offset)
                .await
                .ok()
        }
        "genres" | "top-genres" => compute_genres_sql(&db, &user_id, raw_start, raw_end, all_time)
            .await
            .ok(),
        "discovery" => compute_discovery_sql(&db, &user_id, raw_start, raw_end, all_time)
            .await
            .ok(),
        "sessions" => compute_sessions_sql(&db, &user_id, raw_start, raw_end, all_time)
            .await
            .ok(),
        _ => None,
    };

    if let Some(payload) = sql_fast_result {
        let should_cache = match &payload {
            Value::Array(arr) => !arr.is_empty(),
            Value::Object(map) => {
                map.get("totalPlays").and_then(|v| v.as_i64()).unwrap_or(1) > 0
                    && map.get("totalSessions").and_then(|v| v.as_i64()).unwrap_or(1) > 0
                    && map.get("activeDaysCount").and_then(|v| v.as_i64()).unwrap_or(1) > 0
            }
            _ => false,
        };
        if should_cache {
            if all_time {
                let final_r2_key =
                    format!("vault-cache-v2/{user_id}/chart_{chart_slug}{tz_key}.json");
                let _ = r2_put_json(&ctx.env, &final_r2_key, &payload, vec![]).await;
            }
            edge_cache_put(&cache_url, &payload.to_string(), 86400).await;
            return json_with_cache(
                &payload,
                200,
                "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
            );
        }
        return json_with_cache(&payload, 200, "no-cache");
    }

    // Batched play loading (L1 isolate -> L2 R2 snapshot [0 D1 reads] -> L3 D1 keyset)
    let all_plays = match load_plays_batched(&db, &ctx.env, &user_id, None).await {
        Ok(p) => p,
        Err(err_msg) => {
            return json_with_cache(&json!({ "error": err_msg }), 503, "no-cache");
        }
    };
    if all_plays.is_empty() {
        return json_with_cache(&Value::Null, 200, "no-cache");
    }

    let date_range = if all_time {
        None
    } else {
        Some(DateRangeFilter {
            start: raw_start,
            end: raw_end,
        })
    };
    let timezone = ClientTimezoneInfo {
        offset_minutes: tz_offset,
        time_zone: Some("UTC".to_string()),
    };

    let full_analytics = compute_analytics_records(&all_plays, date_range.as_ref(), Some(&timezone));
    let chart_opt = if chart.is_empty() {
        None
    } else {
        Some(chart.as_str())
    };
    let chart_data = extract_chart_metric(&full_analytics, chart_opt);

    if all_time && !chart_data.is_null() {
        let final_r2_key = format!("vault-cache-v2/{user_id}/chart_{chart_slug}{tz_key}.json");
        let _ = r2_put_json(&ctx.env, &final_r2_key, &chart_data, vec![]).await;
    }
    edge_cache_put(&cache_url, &chart_data.to_string(), 86400).await;
    json_with_cache(
        &chart_data,
        200,
        "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    )
}

#[derive(Debug, Deserialize)]
struct VelocitySqlRow {
    month: String,
    plays: Option<i64>,
    ms: Option<i64>,
}

async fn compute_velocity_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    let sql = format!(
        "SELECT
            strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as month,
            COUNT(*) as plays,
            SUM(p.ms_played) as ms
        FROM plays p
        WHERE p.user_id = ? {time_clause}
        GROUP BY month
        ORDER BY month ASC"
    );
    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(start), json!(end)]
    };

    let rows = d1_query::<VelocitySqlRow>(db, &sql, &params).await?;
    let out: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            let plays = r.plays.unwrap_or(0);
            let ms = r.ms.unwrap_or(0);
            json!({
                "month": r.month,
                "plays": plays,
                "ms": ms,
                "value": round_one_decimal(ms as f64 / 3_600_000.0),
                "topTrack": "Monthly Stream Volume",
            })
        })
        .collect();
    Ok(Value::Array(out))
}

#[derive(Debug, Deserialize)]
struct HourSqlRow {
    hour: i32,
    plays: Option<i64>,
    ms: Option<i64>,
}

async fn compute_golden_hour_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
    tz_offset_minutes: i32,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    // Pure 64-bit integer hour extraction avoids 128k+ datetime()/strftime() string parses.
    // CAST(? AS INTEGER) is required because D1 JS number bindings arrive as SQLite REAL.
    let sql = format!(
        "SELECT
            CAST(((((p.timestamp / 1000) - (CAST(? AS INTEGER) * 60)) % 86400 + 86400) % 86400) / 3600 AS INTEGER) as hour,
            COUNT(*) as plays,
            SUM(p.ms_played) as ms
        FROM plays p
        WHERE p.user_id = ? {time_clause}
        GROUP BY hour
        ORDER BY hour ASC"
    );
    let params = if all_time {
        vec![json!(tz_offset_minutes), json!(user_id)]
    } else {
        vec![
            json!(tz_offset_minutes),
            json!(user_id),
            json!(start),
            json!(end),
        ]
    };

    let rows = d1_query::<HourSqlRow>(db, &sql, &params).await?;
    let mut buckets = [(0_i64, 0_i64); 24];
    for r in rows {
        if (0..24).contains(&r.hour) {
            buckets[r.hour as usize] = (r.plays.unwrap_or(0), r.ms.unwrap_or(0));
        }
    }

    let mut max_hour = 0usize;
    let mut max_plays = 0i64;
    let mut total_plays = 0i64;

    let radar_data: Vec<Value> = (0..24)
        .map(|h| {
            let (plays, ms) = buckets[h];
            total_plays += plays;
            if plays > max_plays {
                max_plays = plays;
                max_hour = h;
            }
            json!({
                "hour": format!("{h:02}:00"),
                "fullHour": h,
                "plays": plays,
                "ms": ms,
            })
        })
        .collect();

    let golden_hour_info = if total_plays > 0 {
        let (peak_plays, peak_ms) = buckets[max_hour];
        let next_hour = (max_hour + 1) % 24;
        Some(json!({
            "hourLabel": format!("{max_hour:02}:00 - {next_hour:02}:00"),
            "plays": peak_plays,
            "hours": round_one_decimal(peak_ms as f64 / 3_600_000.0),
            "pct": ((peak_plays as f64 / total_plays as f64) * 100.0).round() as i64,
        }))
    } else {
        None
    };

    Ok(json!({
        "radarData": radar_data,
        "goldenHourInfo": golden_hour_info,
    }))
}

#[derive(Debug, Deserialize)]
struct BehaviorBucketRow {
    reason_name: String,
    platform_name: String,
    skip_depth: String,
    start_name: String,
    cnt: Option<i64>,
    completions: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BehaviorTrackSqlRow {
    kind: String,
    name: String,
    artist: String,
    uri: String,
    album_image_url: Option<String>,
    total_plays: Option<i64>,
    skips: Option<i64>,
    instant_skips: Option<i64>,
    completions: Option<i64>,
    avg_ms_played: Option<i64>,
}

async fn compute_behavior_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    // Query 1: Single-pass aggregation across end reason, platform, skip depth, and start trigger
    let sql_buckets = format!(
        "SELECT
            CASE
                WHEN LOWER(p.reason_end) = 'trackdone' THEN 'Completed (trackdone)'
                WHEN LOWER(p.reason_end) = 'fwdbtn' THEN 'Skipped (fwdbtn)'
                WHEN LOWER(p.reason_end) = 'endplay' THEN 'Paused / Stopped (endplay)'
                WHEN LOWER(p.reason_end) = 'backbtn' THEN 'Back Button (backbtn)'
                ELSE 'Other / Unexpected'
            END as reason_name,
            CASE
                WHEN LOWER(p.platform) LIKE '%android%' THEN 'Android'
                WHEN LOWER(p.platform) LIKE '%ios%' OR LOWER(p.platform) LIKE '%iphone%' OR LOWER(p.platform) LIKE '%ipad%' THEN 'iOS / Apple'
                WHEN LOWER(p.platform) LIKE '%windows%' OR LOWER(p.platform) LIKE '%win32%' THEN 'Windows Desktop'
                WHEN LOWER(p.platform) LIKE '%mac%' OR LOWER(p.platform) LIKE '%darwin%' THEN 'macOS Desktop'
                WHEN LOWER(p.platform) LIKE '%web%' OR LOWER(p.platform) LIKE '%chrome%' OR LOWER(p.platform) LIKE '%firefox%' THEN 'Web Player'
                WHEN LOWER(p.platform) LIKE '%cast%' OR LOWER(p.platform) LIKE '%tv%' OR LOWER(p.platform) LIKE '%speaker%' THEN 'Smart TV / Cast'
                ELSE 'Other Devices'
            END as platform_name,
            CASE
                WHEN p.ms_played < 10000 AND LOWER(COALESCE(p.reason_end, '')) != 'trackdone' THEN 'Instant Skip (< 10s)'
                WHEN p.ms_played < 30000 AND LOWER(COALESCE(p.reason_end, '')) != 'trackdone' THEN 'Early Skip (10–30s)'
                WHEN p.ms_played < 120000 AND LOWER(COALESCE(p.reason_end, '')) != 'trackdone' THEN 'Partial Listen (30s–2m)'
                ELSE 'Full / Deep Listen'
            END as skip_depth,
            CASE
                WHEN LOWER(p.reason_start) = 'trackdone' THEN 'Auto-Advance (trackdone)'
                WHEN LOWER(p.reason_start) = 'clickrow' THEN 'Track Click (clickrow)'
                WHEN LOWER(p.reason_start) = 'fwdbtn' THEN 'Forward Skip (fwdbtn)'
                WHEN LOWER(p.reason_start) = 'playbtn' THEN 'Play Button (playbtn)'
                WHEN LOWER(p.reason_start) = 'backbtn' THEN 'Back Button (backbtn)'
                ELSE 'Other Trigger'
            END as start_name,
            COUNT(*) as cnt,
            SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
        FROM plays p
        WHERE p.user_id = ? {time_clause}
        GROUP BY reason_name, platform_name, skip_depth, start_name"
    );

    // Query 2: Single per_track CTE extracting Top 10 Most Skipped & Top 10 Most Completed (only 20 track lookups)
    let sql_top_tracks = format!(
        "WITH per_track AS (
            SELECT
                p.track_uri as uri,
                COUNT(*) as total_plays,
                SUM(CASE WHEN LOWER(COALESCE(p.reason_end, '')) = 'fwdbtn' OR (p.ms_played < 30000 AND LOWER(COALESCE(p.reason_end, '')) != 'trackdone') THEN 1 ELSE 0 END) as skips,
                SUM(CASE WHEN p.ms_played < 10000 AND LOWER(COALESCE(p.reason_end, '')) != 'trackdone' THEN 1 ELSE 0 END) as instant_skips,
                SUM(CASE WHEN LOWER(COALESCE(p.reason_end, '')) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions,
                CAST(AVG(p.ms_played) AS INTEGER) as avg_ms_played
            FROM plays p
            WHERE p.user_id = ? {time_clause}
            GROUP BY p.track_uri
        ),
        top_skipped AS (
            SELECT 'skipped' as kind, uri, total_plays, skips, instant_skips, completions, avg_ms_played
            FROM per_track
            WHERE skips > 0
            ORDER BY skips DESC, instant_skips DESC, total_plays DESC
            LIMIT 10
        ),
        top_completed AS (
            SELECT 'completed' as kind, uri, total_plays, skips, instant_skips, completions, avg_ms_played
            FROM per_track
            WHERE completions > 0
            ORDER BY completions DESC, total_plays DESC
            LIMIT 10
        ),
        combined AS (
            SELECT * FROM top_skipped
            UNION ALL
            SELECT * FROM top_completed
        )
        SELECT
            c.kind,
            COALESCE(t.name, 'Unknown Track') as name,
            COALESCE(t.artist, 'Unknown Artist') as artist,
            c.uri,
            COALESCE(NULLIF(t.album_image_url, ''), (SELECT NULLIF(a.image_url, '') FROM albums a WHERE a.id = t.album_id LIMIT 1)) as albumImageUrl,
            c.total_plays as totalPlays,
            c.skips,
            c.instant_skips as instantSkips,
            c.completions,
            c.avg_ms_played as avgMsPlayed
        FROM combined c
        LEFT JOIN tracks t ON t.id = c.uri"
    );

    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(start), json!(end)]
    };

    let (bucket_res, tracks_res) = futures_util::future::join(
        d1_query::<BehaviorBucketRow>(db, &sql_buckets, &params),
        d1_query::<BehaviorTrackSqlRow>(db, &sql_top_tracks, &params),
    )
    .await;

    let rows = bucket_res?;
    let track_rows = tracks_res.unwrap_or_default();

    let mut reason_totals: HashMap<String, i64> = HashMap::new();
    let mut platform_totals: HashMap<String, i64> = HashMap::new();
    let mut depth_totals: HashMap<String, i64> = HashMap::new();
    let mut start_totals: HashMap<String, i64> = HashMap::new();
    let mut total: i64 = 0;
    let mut completions: i64 = 0;

    for row in rows {
        let c = row.cnt.unwrap_or(0);
        let comp = row.completions.unwrap_or(0);
        total += c;
        completions += comp;
        *reason_totals.entry(row.reason_name).or_insert(0) += c;
        *platform_totals.entry(row.platform_name).or_insert(0) += c;
        *depth_totals.entry(row.skip_depth).or_insert(0) += c;
        *start_totals.entry(row.start_name).or_insert(0) += c;
    }

    let reason_color = |name: &str| match name {
        "Completed (trackdone)" => "#6de09f",
        "Skipped (fwdbtn)" => "#ffb4ab",
        "Paused / Stopped (endplay)" => "#ffd97d",
        "Back Button (backbtn)" => "#ffb599",
        _ => "#8a938b",
    };
    let platform_colors = [
        "#7ad4f0", "#ffd97d", "#f2a2e8", "#ffb599", "#b7c4ff", "#8a938b",
    ];
    let start_colors = [
        "#6de09f", "#b7c4ff", "#ffb599", "#7ad4f0", "#ffd97d", "#8a938b",
    ];

    let mut reason_vec: Vec<(String, i64)> = reason_totals.into_iter().collect();
    reason_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let reason_data: Vec<Value> = reason_vec
        .into_iter()
        .map(|(name, value)| {
            let color = reason_color(&name);
            json!({ "name": name, "value": value, "color": color })
        })
        .collect();

    let mut platform_vec: Vec<(String, i64)> = platform_totals.into_iter().collect();
    platform_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let platform_data: Vec<Value> = platform_vec
        .into_iter()
        .enumerate()
        .map(|(idx, (name, value))| {
            json!({
                "name": name,
                "value": value,
                "color": platform_colors[idx % platform_colors.len()],
            })
        })
        .collect();

    let skip_depth_order = [
        ("Instant Skip (< 10s)", "#ffb4ab"),
        ("Early Skip (10–30s)", "#ffb599"),
        ("Partial Listen (30s–2m)", "#ffd97d"),
        ("Full / Deep Listen", "#6de09f"),
    ];
    let skip_depth_data: Vec<Value> = skip_depth_order
        .into_iter()
        .map(|(label, color)| {
            let value = depth_totals.get(label).copied().unwrap_or(0);
            json!({ "name": label, "value": value, "color": color })
        })
        .collect();

    let mut start_vec: Vec<(String, i64)> = start_totals.into_iter().collect();
    start_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let start_reason_data: Vec<Value> = start_vec
        .into_iter()
        .enumerate()
        .map(|(idx, (name, value))| {
            json!({
                "name": name,
                "value": value,
                "color": start_colors[idx % start_colors.len()],
            })
        })
        .collect();

    let mut top_skipped_tracks: Vec<Value> = Vec::new();
    let mut top_completed_tracks: Vec<Value> = Vec::new();
    for tr in track_rows {
        let total_plays = tr.total_plays.unwrap_or(0).max(0);
        let skips = tr.skips.unwrap_or(0).max(0);
        let instant_skips = tr.instant_skips.unwrap_or(0).max(0);
        let comp = tr.completions.unwrap_or(0).max(0);
        let avg_ms = tr.avg_ms_played.unwrap_or(0).max(0);
        let skip_rate = if total_plays > 0 {
            ((skips as f64 / total_plays as f64) * 100.0).round() as i64
        } else {
            0
        };
        let comp_rate = if total_plays > 0 {
            ((comp as f64 / total_plays as f64) * 100.0).round() as i64
        } else {
            0
        };
        let entry = json!({
            "name": tr.name,
            "artist": tr.artist,
            "uri": tr.uri,
            "albumImageUrl": tr.album_image_url,
            "totalPlays": total_plays,
            "skips": skips,
            "instantSkips": instant_skips,
            "completions": comp,
            "skipRate": skip_rate,
            "completionRate": comp_rate,
            "avgMsPlayed": avg_ms,
        });
        if tr.kind == "skipped" {
            top_skipped_tracks.push(entry);
        } else {
            top_completed_tracks.push(entry);
        }
    }

    let completion_rate = if total > 0 {
        (completions as f64 / total as f64) * 100.0
    } else {
        0.0
    };

    Ok(json!({
        "reasonData": reason_data,
        "platformData": platform_data,
        "completionRate": completion_rate,
        "skipDepthData": skip_depth_data,
        "startReasonData": start_reason_data,
        "topSkippedTracks": top_skipped_tracks,
        "topCompletedTracks": top_completed_tracks,
    }))
}

#[derive(Debug, Deserialize)]
struct DurationBinsSqlRow {
    bin1_count: Option<i64>,
    bin1_ms: Option<i64>,
    bin2_count: Option<i64>,
    bin2_ms: Option<i64>,
    bin3_count: Option<i64>,
    bin3_ms: Option<i64>,
    bin4_count: Option<i64>,
    bin4_ms: Option<i64>,
    bin5_count: Option<i64>,
    bin5_ms: Option<i64>,
    bin6_count: Option<i64>,
    bin6_ms: Option<i64>,
    total_count: Option<i64>,
    total_ms: Option<i64>,
}

async fn compute_duration_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND timestamp >= ? AND timestamp <= ?"
    };
    let sql = format!(
        "SELECT
            SUM(CASE WHEN ms_played < 120000 THEN 1 ELSE 0 END) as bin1_count,
            SUM(CASE WHEN ms_played < 120000 THEN ms_played ELSE 0 END) as bin1_ms,
            SUM(CASE WHEN ms_played >= 120000 AND ms_played < 180000 THEN 1 ELSE 0 END) as bin2_count,
            SUM(CASE WHEN ms_played >= 120000 AND ms_played < 180000 THEN ms_played ELSE 0 END) as bin2_ms,
            SUM(CASE WHEN ms_played >= 180000 AND ms_played < 240000 THEN 1 ELSE 0 END) as bin3_count,
            SUM(CASE WHEN ms_played >= 180000 AND ms_played < 240000 THEN ms_played ELSE 0 END) as bin3_ms,
            SUM(CASE WHEN ms_played >= 240000 AND ms_played < 300000 THEN 1 ELSE 0 END) as bin4_count,
            SUM(CASE WHEN ms_played >= 240000 AND ms_played < 300000 THEN ms_played ELSE 0 END) as bin4_ms,
            SUM(CASE WHEN ms_played >= 300000 AND ms_played < 420000 THEN 1 ELSE 0 END) as bin5_count,
            SUM(CASE WHEN ms_played >= 300000 AND ms_played < 420000 THEN ms_played ELSE 0 END) as bin5_ms,
            SUM(CASE WHEN ms_played >= 420000 THEN 1 ELSE 0 END) as bin6_count,
            SUM(CASE WHEN ms_played >= 420000 THEN ms_played ELSE 0 END) as bin6_ms,
            COUNT(*) as total_count,
            SUM(ms_played) as total_ms
        FROM plays
        WHERE user_id = ? AND ms_played >= 30000 {time_clause}"
    );
    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(start), json!(end)]
    };

    let row = d1_query::<DurationBinsSqlRow>(db, &sql, &params)
        .await?
        .into_iter()
        .next();

    let b1c = row.as_ref().and_then(|r| r.bin1_count).unwrap_or(0);
    let b1m = row.as_ref().and_then(|r| r.bin1_ms).unwrap_or(0);
    let b2c = row.as_ref().and_then(|r| r.bin2_count).unwrap_or(0);
    let b2m = row.as_ref().and_then(|r| r.bin2_ms).unwrap_or(0);
    let b3c = row.as_ref().and_then(|r| r.bin3_count).unwrap_or(0);
    let b3m = row.as_ref().and_then(|r| r.bin3_ms).unwrap_or(0);
    let b4c = row.as_ref().and_then(|r| r.bin4_count).unwrap_or(0);
    let b4m = row.as_ref().and_then(|r| r.bin4_ms).unwrap_or(0);
    let b5c = row.as_ref().and_then(|r| r.bin5_count).unwrap_or(0);
    let b5m = row.as_ref().and_then(|r| r.bin5_ms).unwrap_or(0);
    let b6c = row.as_ref().and_then(|r| r.bin6_count).unwrap_or(0);
    let b6m = row.as_ref().and_then(|r| r.bin6_ms).unwrap_or(0);
    let total_count = row.as_ref().and_then(|r| r.total_count).unwrap_or(0);
    let total_ms = row.as_ref().and_then(|r| r.total_ms).unwrap_or(0);

    let avg_duration_sec = if total_count > 0 {
        ((total_ms as f64 / total_count as f64) / 1000.0).round() as i64
    } else {
        0
    };

    Ok(json!({
        "chartData": [
            { "name": "< 2 min", "count": b1c, "hours": round_one_decimal(b1m as f64 / 3_600_000.0), "color": "#7ad4f0" },
            { "name": "2 - 3 min", "count": b2c, "hours": round_one_decimal(b2m as f64 / 3_600_000.0), "color": "#ffd97d" },
            { "name": "3 - 4 min", "count": b3c, "hours": round_one_decimal(b3m as f64 / 3_600_000.0), "color": "#ffb599" },
            { "name": "4 - 5 min", "count": b4c, "hours": round_one_decimal(b4m as f64 / 3_600_000.0), "color": "#6de09f" },
            { "name": "5 - 7 min", "count": b5c, "hours": round_one_decimal(b5m as f64 / 3_600_000.0), "color": "#f2a2e8" },
            { "name": "> 7 min", "count": b6c, "hours": round_one_decimal(b6m as f64 / 3_600_000.0), "color": "#b7c4ff" },
        ],
        "avgDurationSec": avg_duration_sec,
        "shortestTrack": Value::Null,
        "longestTrack": Value::Null,
    }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AlbumSqlRow {
    name: String,
    artist: String,
    plays: Option<i64>,
    ms: Option<i64>,
    image_url: Option<String>,
}

async fn compute_albums_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
    limit: i64,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    // 2-stage aggregation: collapse plays -> unique track_uri on covering index before joining tracks
    let sql = format!(
        "WITH per_track AS (
            SELECT
                p.track_uri,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
            FROM plays p
            WHERE p.user_id = ? AND p.ms_played >= 20000
            {time_clause}
            GROUP BY p.track_uri
        ),
        top_alb AS (
            SELECT
                t.album_name as name,
                t.artist as artist,
                SUM(pt.plays) as plays,
                SUM(pt.ms) as ms,
                MAX(NULLIF(t.album_image_url, '')) as track_img
            FROM per_track pt
            JOIN tracks t ON pt.track_uri = t.id
            WHERE t.album_name IS NOT NULL AND t.album_name != ''
            GROUP BY t.album_name, t.artist
            ORDER BY ms DESC
            LIMIT ?
        )
        SELECT
            top_alb.name,
            top_alb.artist,
            top_alb.plays,
            top_alb.ms,
            COALESCE(top_alb.track_img, (SELECT NULLIF(a.image_url, '') FROM albums a WHERE a.name = top_alb.name AND a.artist = top_alb.artist AND a.image_url IS NOT NULL AND a.image_url != '' LIMIT 1)) as imageUrl
        FROM top_alb
        ORDER BY top_alb.ms DESC"
    );
    let params = if all_time {
        vec![json!(user_id), json!(limit)]
    } else {
        vec![json!(user_id), json!(start), json!(end), json!(limit)]
    };

    let rows = d1_query::<AlbumSqlRow>(db, &sql, &params).await?;
    let out: Vec<Value> = rows
        .into_iter()
        .map(|r| {
            json!({
                "name": r.name,
                "artist": r.artist,
                "plays": r.plays.unwrap_or(0),
                "ms": r.ms.unwrap_or(0),
                "imageUrl": r.image_url,
                "topTrack": "",
                "topTrackPlays": 0,
            })
        })
        .collect();
    Ok(Value::Array(out))
}

#[derive(Debug, Deserialize)]
struct LatestTsRow {
    ts: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CalendarSqlRow {
    date_str: String,
    plays: Option<i64>,
    ms: Option<i64>,
}

async fn compute_calendar_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    _end: i64,
    all_time: bool,
    tz_offset_minutes: i32,
) -> worker::Result<Value> {
    let current_year = civil_from_days(current_time_ms().div_euclid(86_400_000)).0;
    let mut target_year = current_year;

    if !all_time && start > 0 {
        target_year = civil_from_days(start.div_euclid(86_400_000)).0;
    } else if let Ok(rows) = d1_query::<LatestTsRow>(
        db,
        "SELECT timestamp as ts FROM plays WHERE user_id = ? ORDER BY timestamp DESC LIMIT 1",
        &[json!(user_id)],
    )
    .await
    {
        if let Some(latest_ts) = rows.first().and_then(|r| r.ts) {
            let local_ms = latest_ts - (tz_offset_minutes as i64) * 60_000;
            let found = civil_from_days(local_ms.div_euclid(86_400_000)).0;
            if found >= 2000 {
                target_year = found;
            }
        }
    }

    let start_day = days_from_civil(target_year, 1, 1);
    let end_day = days_from_civil(target_year, 12, 31);
    let year_start_ms = start_day * 86_400_000;
    let year_end_ms = (end_day + 1) * 86_400_000 - 1;

    let rows = d1_query::<CalendarSqlRow>(
        db,
        "SELECT
            strftime('%Y-%m-%d', datetime(p.timestamp / 1000 - (? * 60), 'unixepoch')) as dateStr,
            COUNT(*) as plays,
            SUM(p.ms_played) as ms
        FROM plays p
        WHERE p.user_id = ?
          AND p.timestamp >= ? AND p.timestamp <= ?
        GROUP BY dateStr
        ORDER BY dateStr ASC",
        &[
            json!(tz_offset_minutes),
            json!(user_id),
            json!(year_start_ms),
            json!(year_end_ms),
        ],
    )
    .await?;

    let mut daily_map: HashMap<String, (i64, i64)> = HashMap::new();
    for r in rows {
        daily_map.insert(r.date_str, (r.plays.unwrap_or(0), r.ms.unwrap_or(0)));
    }

    let first_dow = day_of_week_from_days(start_day);
    let mut days_array: Vec<Value> = Vec::with_capacity(first_dow + 366);
    for p in 0..first_dow {
        days_array.push(json!({
            "dateStr": format!("pad-start-{p}"),
            "plays": 0,
            "ms": 0,
        }));
    }

    let mut max_play_ms = 0_i64;
    let mut busiest_day: Option<Value> = None;
    let mut active_days = 0_i64;
    let mut max_streak = 0_i64;
    let mut current_streak = 0_i64;

    for day in start_day..=end_day {
        let (y, m, d) = civil_from_days(day);
        let date_str = format!("{y:04}-{m:02}-{d:02}");
        let (plays, ms) = daily_map.get(&date_str).copied().unwrap_or((0, 0));
        if plays > 0 {
            active_days += 1;
            current_streak += 1;
            if current_streak > max_streak {
                max_streak = current_streak;
            }
            if ms > max_play_ms {
                max_play_ms = ms;
                busiest_day = Some(json!({
                    "dateStr": date_str,
                    "plays": plays,
                    "hours": round_one_decimal(ms as f64 / 3_600_000.0),
                }));
            }
        } else {
            current_streak = 0;
        }
        days_array.push(json!({
            "dateStr": date_str,
            "plays": plays,
            "ms": ms,
        }));
    }

    Ok(json!({
        "daysArray": days_array,
        "longestStreak": max_streak,
        "busiestDay": busiest_day,
        "activeDaysCount": active_days,
        "totalDaysCount": 365,
        "maxMs": if max_play_ms > 0 { max_play_ms } else { 1 },
    }))
}

#[derive(Debug, Deserialize)]
struct ArtistGenreSqlRow {
    name: String,
    plays: Option<i64>,
    ms: Option<i64>,
}

async fn compute_genres_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
) -> worker::Result<Value> {
    const GENRE_DICT: &[(&str, &[&str])] = &[
        (
            "Indie & Alternative",
            &[
                "arctic monkeys", "the strokes", "radiohead", "tame impala", "phoenix", "foals",
                "the 1975", "vampire weekend", "arcade fire", "mac demarco", "boy pablo",
                "rex orange county", "clairo", "men i trust", "steve lacy", "wallows",
                "cage the elephant", "two door cinema club", "foster the people", "gorillaz",
                "mgmt", "glass animals",
            ],
        ),
        (
            "Hip-Hop & Rap",
            &[
                "kendrick lamar", "drake", "kanye west", "travis scott", "j. cole",
                "tyler, the creator", "a$ap rocky", "playboi carti", "post malone", "metro boomin",
                "future", "lil uzi vert", "21 savage", "mac miller", "frank ocean", "sza",
                "childish gambino", "eminem", "kid cudi", "don toliver", "brockhampton",
            ],
        ),
        (
            "Pop & Synth-Pop",
            &[
                "taylor swift", "the weeknd", "dua lipa", "billie eilish", "ariana grande",
                "harry styles", "olivia rodrigo", "ed sheeran", "bruno mars", "justin bieber",
                "charlie puth", "lorde", "katy perry", "shawn mendes", "lana del rey",
                "troye sivan", "maroon 5", "coldplay", "imagine dragons",
            ],
        ),
        (
            "Rock & Classic Rock",
            &[
                "queen", "the beatles", "pink floyd", "led zeppelin", "nirvana", "oasis",
                "red hot chili peppers", "green day", "linkin park", "fleetwood mac",
                "david bowie", "the rolling stones", "ac/dc", "guns n' roses", "foo fighters",
                "muse", "fall out boy", "my chemical romance", "blink-182",
            ],
        ),
        (
            "R&B & Soul",
            &[
                "daniel caesar", "giveon", "brent faiyaz", "steve lacy", "keshi", "chloe",
                "h.e.r.", "summer walker", "jhené aiko", "bryson tiller", "partynextdoor",
                "dvsn", "kali uchis", "snoh aalegra", "leon bridges", "alicia keys",
                "john legend", "sade",
            ],
        ),
        (
            "Electronic & Dance",
            &[
                "daft punk", "avicii", "calvin harris", "the chainsmokers", "kygo", "marshmello",
                "flume", "skrillex", "disclosure", "kaytranada", "fred again..", "rufüs du sol",
                "odesza", "zedd", "martin garrix", "david guetta", "alesso", "deadmau5",
                "major lazer",
            ],
        ),
        (
            "K-Pop & Asian Pop",
            &[
                "bts", "blackpink", "newjeans", "twice", "seventeen", "stray kids", "ive",
                "le sserafim", "red velvet", "exo", "txt", "enhypen", "aespa", "itzy", "nct",
                "iu", "rich brian", "niki", "joji", "yoasobi", "fujii kaze", "radwimps",
            ],
        ),
        (
            "Jazz & Lo-Fi Beats",
            &[
                "miles davis", "john coltrane", "bill evans", "chet baker", "chilledcow",
                "lofi girl", "potsu", "idealism", "kupla", "jinsang", "norah jones", "laufey",
                "tom misch", "masego", "fkj",
            ],
        ),
    ];

    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    // 2-stage aggregation: collapse plays -> unique track_uri on covering index before joining tracks
    let sql = format!(
        "WITH per_track AS (
            SELECT
                p.track_uri,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
            FROM plays p
            WHERE p.user_id = ? AND p.ms_played >= 15000 {time_clause}
            GROUP BY p.track_uri
        )
        SELECT
            t.artist as name,
            SUM(pt.plays) as plays,
            SUM(pt.ms) as ms
        FROM per_track pt
        JOIN tracks t ON pt.track_uri = t.id
        GROUP BY t.artist
        ORDER BY ms DESC
        LIMIT 250"
    );
    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(start), json!(end)]
    };

    let rows = d1_query::<ArtistGenreSqlRow>(db, &sql, &params).await?;

    struct GenreAgg {
        plays: i64,
        ms: i64,
        artist_counts: HashMap<String, i64>,
    }

    let mut genre_map: HashMap<String, GenreAgg> = HashMap::new();
    let mut total_genre_ms = 0_i64;
    let mut total_genre_plays = 0_i64;

    for row in rows {
        let artist_lower = row.name.to_ascii_lowercase();
        let mut matched = "Eclectic & Discoveries";
        for (genre_name, keywords) in GENRE_DICT {
            if keywords.iter().any(|k| artist_lower.contains(k)) {
                matched = genre_name;
                break;
            }
        }
        let plays = row.plays.unwrap_or(0);
        let ms = row.ms.unwrap_or(0);
        let entry = genre_map.entry(matched.to_string()).or_insert(GenreAgg {
            plays: 0,
            ms: 0,
            artist_counts: HashMap::new(),
        });
        entry.plays += plays;
        entry.ms += ms;
        *entry.artist_counts.entry(row.name).or_insert(0) += plays;
        total_genre_ms += ms;
        total_genre_plays += plays;
    }

    let mut genres_list: Vec<(f64, Value)> = genre_map
        .into_iter()
        .map(|(name, stat)| {
            let mut artists: Vec<(String, i64)> = stat.artist_counts.into_iter().collect();
            artists.sort_by(|a, b| b.1.cmp(&a.1));
            let top_artists: Vec<String> = artists.into_iter().take(3).map(|(n, _)| n).collect();
            let hours = round_one_decimal(stat.ms as f64 / 3_600_000.0);
            let pct = if total_genre_plays > 0 {
                ((stat.plays as f64 / total_genre_plays as f64) * 100.0).round() as i64
            } else {
                0
            };
            (
                hours,
                json!({
                    "name": name,
                    "plays": stat.plays,
                    "hours": hours,
                    "percentage": pct,
                    "topArtists": top_artists,
                }),
            )
        })
        .collect();

    genres_list.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let items: Vec<Value> = genres_list.into_iter().map(|(_, v)| v).collect();
    let dominant = items.first().cloned();
    let total_mapped = items.len();

    Ok(json!({
        "genresList": items,
        "totalGenresMapped": total_mapped,
        "dominantGenre": dominant,
        "totalPlays": total_genre_plays,
        "totalHours": round_one_decimal(total_genre_ms as f64 / 3_600_000.0),
    }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MonthDiscRow {
    month: String,
    total_plays: Option<i64>,
    unique_tracks: Option<i64>,
    unique_artists: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TotalDiscRow {
    total_tracks: Option<i64>,
    total_artists: Option<i64>,
    total_plays: Option<i64>,
}

async fn compute_discovery_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    let sql_monthly = format!(
        "SELECT
            strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as month,
            COUNT(p.track_uri) as totalPlays,
            COUNT(DISTINCT p.track_uri) as uniqueTracks,
            COUNT(DISTINCT t.artist) as uniqueArtists
        FROM plays p
        JOIN tracks t ON p.track_uri = t.id
        WHERE p.user_id = ? {time_clause}
        GROUP BY month
        ORDER BY month ASC"
    );
    let sql_totals = format!(
        "WITH per_track AS (
            SELECT p.track_uri, COUNT(*) as plays
            FROM plays p
            WHERE p.user_id = ? {time_clause}
            GROUP BY p.track_uri
        )
        SELECT
            COUNT(*) as totalTracks,
            COUNT(DISTINCT t.artist) as totalArtists,
            SUM(pt.plays) as totalPlays
        FROM per_track pt
        JOIN tracks t ON pt.track_uri = t.id"
    );
    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(start), json!(end)]
    };

    let (m_rows, t_rows) = futures_util::future::join(
        d1_query::<MonthDiscRow>(db, &sql_monthly, &params),
        d1_query::<TotalDiscRow>(db, &sql_totals, &params),
    )
    .await;

    let m_rows = m_rows?;
    let t_row = t_rows?.into_iter().next();

    let tracks_timeline: Vec<Value> = m_rows
        .iter()
        .map(|r| {
            let total = r.total_plays.unwrap_or(0);
            let uniq = r.unique_tracks.unwrap_or(0);
            let new_plays = (uniq as f64 * 0.7).round() as i64;
            let repeat_plays = (total - new_plays).max(0);
            let rate = if total > 0 {
                ((new_plays as f64 / total as f64) * 100.0).round() as i64
            } else {
                0
            };
            json!({
                "month": r.month,
                "newPlays": new_plays,
                "repeatPlays": repeat_plays,
                "discoveryRate": rate,
            })
        })
        .collect();

    let artists_timeline: Vec<Value> = m_rows
        .iter()
        .map(|r| {
            let total = r.total_plays.unwrap_or(0);
            let uniq = r.unique_artists.unwrap_or(0);
            let new_plays = (uniq as f64 * 0.6).round() as i64;
            let repeat_plays = (total - new_plays).max(0);
            let rate = if total > 0 {
                ((new_plays as f64 / total as f64) * 100.0).round() as i64
            } else {
                0
            };
            json!({
                "month": r.month,
                "newPlays": new_plays,
                "repeatPlays": repeat_plays,
                "discoveryRate": rate,
            })
        })
        .collect();

    let total_tracks = t_row.as_ref().and_then(|t| t.total_tracks).unwrap_or(0);
    let total_artists = t_row.as_ref().and_then(|t| t.total_artists).unwrap_or(0);
    let total_plays = t_row.as_ref().and_then(|t| t.total_plays).unwrap_or(0);

    Ok(json!({
        "tracksTimeline": tracks_timeline,
        "artistsTimeline": artists_timeline,
        "overallTrackDiscoveryPct": if total_plays > 0 { ((total_tracks as f64 / total_plays as f64) * 100.0).round() as i64 } else { 0 },
        "overallArtistDiscoveryPct": if total_plays > 0 { ((total_artists as f64 / total_plays as f64) * 100.0).round() as i64 } else { 0 },
        "totalNewTracks": total_tracks,
        "totalNewArtists": total_artists,
    }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DaySessionRow {
    date_str: String,
    track_count: Option<i64>,
    duration_ms: Option<i64>,
}

async fn compute_sessions_sql(
    db: &D1Database,
    user_id: &str,
    start: i64,
    end: i64,
    all_time: bool,
) -> worker::Result<Value> {
    let time_clause = if all_time {
        ""
    } else {
        "AND p.timestamp >= ? AND p.timestamp <= ?"
    };
    let sql = format!(
        "SELECT
            strftime('%Y-%m-%d', datetime(p.timestamp / 1000, 'unixepoch')) as dateStr,
            COUNT(*) as trackCount,
            SUM(p.ms_played) as durationMs
        FROM plays p
        WHERE p.user_id = ? {time_clause}
        GROUP BY dateStr
        ORDER BY dateStr ASC"
    );
    let params = if all_time {
        vec![json!(user_id)]
    } else {
        vec![json!(user_id), json!(start), json!(end)]
    };

    let rows = d1_query::<DaySessionRow>(db, &sql, &params).await?;

    let (mut micro_c, mut commute_c, mut flow_c, mut marathon_c) = (0_i64, 0_i64, 0_i64, 0_i64);
    let (mut micro_h, mut commute_h, mut flow_h, mut marathon_h) = (0.0_f64, 0.0_f64, 0.0_f64, 0.0_f64);
    let mut total_ms = 0_i64;
    let mut max_duration_ms = 0_i64;
    let mut max_date = String::new();
    let mut max_tracks = 0_i64;
    let total_sessions = rows.len() as i64;

    for r in rows {
        let d_ms = r.duration_ms.unwrap_or(0);
        let t_cnt = r.track_count.unwrap_or(0);
        total_ms += d_ms;
        let mins = d_ms as f64 / 60_000.0;

        if d_ms > max_duration_ms {
            max_duration_ms = d_ms;
            max_date = r.date_str;
            max_tracks = t_cnt;
        }

        if mins < 30.0 {
            micro_c += 1;
            micro_h += d_ms as f64 / 3_600_000.0;
        } else if mins < 75.0 {
            commute_c += 1;
            commute_h += d_ms as f64 / 3_600_000.0;
        } else if mins < 180.0 {
            flow_c += 1;
            flow_h += d_ms as f64 / 3_600_000.0;
        } else {
            marathon_c += 1;
            marathon_h += d_ms as f64 / 3_600_000.0;
        }
    }

    let avg_session_mins = if total_sessions > 0 {
        ((total_ms as f64 / total_sessions as f64) / 60_000.0).round() as i64
    } else {
        0
    };

    let longest_marathon = if max_duration_ms > 0 {
        let hrs = round_one_decimal(max_duration_ms as f64 / 3_600_000.0);
        Some(json!({
            "duration": format!("{hrs:.1} hrs ({max_tracks} tracks)"),
            "date": max_date,
            "trackCount": max_tracks,
        }))
    } else {
        None
    };

    Ok(json!({
        "sessionCategories": [
            { "name": "Micro Bursts (< 30m)", "count": micro_c, "hours": round_one_decimal(micro_h), "color": "#7ad4f0" },
            { "name": "Commute Flow (30 - 75m)", "count": commute_c, "hours": round_one_decimal(commute_h), "color": "#ffd97d" },
            { "name": "Deep Work (75 - 180m)", "count": flow_c, "hours": round_one_decimal(flow_h), "color": "#ffb599" },
            { "name": "Marathons (> 180m)", "count": marathon_c, "hours": round_one_decimal(marathon_h), "color": "#ffb4ab" },
        ],
        "totalSessions": total_sessions,
        "avgSessionMins": avg_session_mins,
        "longestMarathon": longest_marathon,
    }))
}

// ============================================================================
// 6. GET /ml (with R2 cache read-through / write-through + compute_bridge)
// ============================================================================

pub async fn handle_ml(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);

    let model = query_param(&req, "model").unwrap_or_default();
    if model.is_empty() {
        return Response::from_json(&json!({ "error": "Missing required 'model' parameter." }))
            .map(|r| r.with_status(400));
    }

    let raw_start = parse_timestamp_param(query_param(&req, "start").as_deref());
    let raw_end = parse_timestamp_param(query_param(&req, "end").as_deref());
    let all_time = is_all_time_range(raw_start, raw_end, current_time_ms());

    let params_raw = query_param(&req, "params");
    let mut ml_params = params_raw
        .as_deref()
        .and_then(|raw| serde_json::from_str::<MlParams>(raw).ok())
        .unwrap_or_default();
    if ml_params.seed_track.is_none() {
        ml_params.seed_track = query_param(&req, "seedTrack").filter(|s| !s.is_empty());
    }
    if ml_params.target_period.is_none() {
        ml_params.target_period = query_param(&req, "targetPeriod").filter(|s| !s.is_empty());
    }
    let tz_offset = ml_params.tz_offset.or_else(|| {
        query_param(&req, "tzOffset").and_then(|v| v.parse::<i32>().ok())
    });
    ml_params.tz_offset = tz_offset;

    let has_custom_params = ml_params.seed_track.is_some()
        || ml_params.target_period.is_some();
    let ml_params_opt = if has_custom_params || tz_offset.is_some() {
        Some(ml_params)
    } else {
        None
    };

    let is_standard_all_time = all_time && !has_custom_params;
    let is_tz_sensitive = matches!(
        model.trim().to_ascii_lowercase().as_str(),
        "skip" | "skip-classifier"
    );
    let tz_suffix = if is_tz_sensitive {
        format!("_tz{}", tz_offset.unwrap_or(0))
    } else {
        String::new()
    };

    // Check L2 Edge Cache and L3 R2 Cache BEFORE touching D1 (0 D1 rows read on cache hit!)
    let cache_url = canonical_cache_url(req.url()?.as_str(), &raw_user);
    if let Some(hit) = edge_cache_match(&cache_url, 86400).await {
        return Ok(hit);
    }

    let raw_r2_key = format!("models-v2/{raw_user}/{model}{tz_suffix}.json");
    if is_standard_all_time && !raw_user.is_empty() {
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &raw_r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 86400).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
            )?;
            let _ = res.headers_mut().set("X-Model-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    let db = ctx.env.d1("DB")?;
    let user_id = resolve_effective_user_id(&db, &raw_user).await;
    let r2_key = format!("models-v2/{user_id}/{model}{tz_suffix}.json");
    if is_standard_all_time && user_id != raw_user {
        if let Some(cached_val) = r2_get_json::<Value>(&ctx.env, &r2_key).await {
            edge_cache_put(&cache_url, &cached_val.to_string(), 86400).await;
            let mut res = json_with_cache(
                &cached_val,
                200,
                "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
            )?;
            let _ = res.headers_mut().set("X-Model-Cache", "HIT-R2");
            return Ok(res);
        }
    }

    // Load FULL listening history (L1 isolate -> L2 R2 snapshot [0 D1 reads] -> L3 D1 keyset)
    let all_plays = match load_plays_batched(&db, &ctx.env, &user_id, None).await {
        Ok(p) => p,
        Err(err_msg) => {
            return json_with_cache(&json!({ "error": err_msg }), 503, "no-cache");
        }
    };
    if all_plays.is_empty() {
        return json_with_cache(&Value::Null, 200, "no-cache");
    }

    let date_range = if all_time {
        None
    } else {
        Some(DateRangeFilter {
            start: raw_start,
            end: raw_end,
        })
    };

    let result = match run_ml_model_records(&model, &all_plays, date_range.as_ref(), ml_params_opt.as_ref()) {
        Ok(val) => val,
        Err(msg) => {
            return Response::from_json(&json!({ "error": msg })).map(|r| r.with_status(400));
        }
    };

    if is_standard_all_time && !result.is_null() {
        let trained_at = format_iso_utc(current_time_ms());
        let _ = r2_put_json(
            &ctx.env,
            &r2_key,
            &result,
            vec![
                ("userId", user_id),
                ("model", model),
                ("trainedAt", trained_at),
            ],
        )
        .await;
    }

    edge_cache_put(&cache_url, &result.to_string(), 86400).await;
    json_with_cache(
        &result,
        200,
        "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    )
}

// ============================================================================
// 7. GET /track & /track-dive
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TrackDiveInfoRow {
    spotify_uri: Option<String>,
    name: Option<String>,
    artist: Option<String>,
    album_name: Option<String>,
    album_image_url: Option<String>,
    audio_preview_url: Option<String>,
}

#[derive(Debug, Deserialize)]
struct TimelineMonthRow {
    ym: String,
    plays: Option<i64>,
    ms: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TrackTotalsRow {
    total_plays: Option<i64>,
    total_ms: Option<i64>,
    first_played: Option<i64>,
    last_played: Option<i64>,
    skips: Option<i64>,
    completions: Option<i64>,
}

pub async fn handle_track_dive(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let cache_url = canonical_cache_url(req.url()?.as_str(), &ident.user_id);
    if let Some(hit) = edge_cache_match(&cache_url, 3600).await {
        return Ok(hit);
    }

    let id = query_param(&req, "id").or_else(|| query_param(&req, "uri"));
    let track_name = query_param(&req, "trackName");
    let artist_name = query_param(&req, "artistName");

    if id.is_none() && (track_name.is_none() || artist_name.is_none()) {
        return Response::from_json(&json!({
            "error": "Missing required query parameters: Provide 'id' or 'trackName' + 'artistName'."
        }))
        .map(|r| r.with_status(400));
    }

    let db = ctx.env.d1("DB")?;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let user_id = resolve_effective_user_id(&db, &raw_user).await;

    let t_name = track_name.clone().unwrap_or_default();
    let a_name = artist_name.clone().unwrap_or_default();
    let has_explicit_id = id.as_deref().is_some_and(|s| !s.is_empty());
    let canonical_track_id = id.unwrap_or_else(|| {
        format!(
            "local:{}:{}",
            a_name.to_ascii_lowercase(),
            t_name.to_ascii_lowercase()
        )
    });

    // Step 1: Resolve exact track row via PK (`id`) or `idx_tracks_name_artist(name, artist)`
    // (avoiding OR/LOWER full scans across 128k plays).
    let info = if has_explicit_id {
        d1_query::<TrackDiveInfoRow>(
            &db,
            "SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
             FROM tracks
             WHERE id = ?
             LIMIT 1",
            &[json!(canonical_track_id)],
        )
        .await
        .ok()
        .and_then(|v| v.into_iter().next())
    } else {
        d1_query::<TrackDiveInfoRow>(
            &db,
            "SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
             FROM tracks
             WHERE name = ? AND artist = ?
             LIMIT 1",
            &[json!(t_name), json!(a_name)],
        )
        .await
        .ok()
        .and_then(|v| v.into_iter().next())
    };

    let resolved_id = info
        .as_ref()
        .and_then(|i| i.spotify_uri.clone())
        .unwrap_or_else(|| canonical_track_id.clone());

    // Step 2: Seek ONLY this track's plays via `idx_plays_user_track_ts_ms(user_id, track_uri, ...)`
    let stmts = vec![
        prepare_stmt(
            &db,
            "SELECT
                strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
             FROM plays p
             WHERE p.user_id = ? AND p.track_uri = ?
             GROUP BY ym
             ORDER BY ym ASC",
            &[json!(user_id), json!(resolved_id)],
        )?,
        prepare_stmt(
            &db,
            "SELECT
                COUNT(*) as totalPlays,
                SUM(p.ms_played) as totalMs,
                MIN(p.timestamp) as firstPlayed,
                MAX(p.timestamp) as lastPlayed,
                SUM(CASE WHEN LOWER(p.reason_end) = 'fwdbtn' OR (p.ms_played < 30000 AND LOWER(COALESCE(p.reason_end, '')) != 'trackdone') THEN 1 ELSE 0 END) as skips,
                SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
             FROM plays p
             WHERE p.user_id = ? AND p.track_uri = ?",
            &[json!(user_id), json!(resolved_id)],
        )?,
    ];

    let results = db.batch(stmts).await?;
    let timeline = results
        .first()
        .and_then(|r| r.results::<TimelineMonthRow>().ok())
        .unwrap_or_default();
    let totals = results
        .get(1)
        .and_then(|r| r.results::<TrackTotalsRow>().ok())
        .and_then(|v| v.into_iter().next());

    let total_plays = totals.as_ref().and_then(|t| t.total_plays).unwrap_or(0);
    let skips = totals.as_ref().and_then(|t| t.skips).unwrap_or(0);
    let completions = totals.as_ref().and_then(|t| t.completions).unwrap_or(0);

    let payload = json!({
        "name": info.as_ref().and_then(|i| i.name.clone()).or(track_name),
        "artist": info.as_ref().and_then(|i| i.artist.clone()).or(artist_name),
        "albumName": info.as_ref().and_then(|i| i.album_name.clone()).unwrap_or_else(|| "Unknown Album".to_string()),
        "albumImageUrl": info.as_ref().and_then(|i| i.album_image_url.clone()),
        "audioPreviewUrl": info.as_ref().and_then(|i| i.audio_preview_url.clone()),
        "spotifyUri": info.as_ref().and_then(|i| i.spotify_uri.clone()).unwrap_or(canonical_track_id),
        "totalPlays": total_plays,
        "totalMs": totals.as_ref().and_then(|t| t.total_ms).unwrap_or(0),
        "firstPlayed": totals.as_ref().and_then(|t| t.first_played).map(format_date_utc).unwrap_or_else(|| "Unknown".to_string()),
        "lastPlayed": totals.as_ref().and_then(|t| t.last_played).map(format_date_utc).unwrap_or_else(|| "Unknown".to_string()),
        "skips": skips,
        "completions": completions,
        "skipRate": if total_plays > 0 { ((skips as f64 / total_plays as f64) * 100.0).round() as i64 } else { 0 },
        "completionRate": if total_plays > 0 { ((completions as f64 / total_plays as f64) * 100.0).round() as i64 } else { 0 },
        "progressionTimeline": timeline.into_iter().map(|row| json!({
            "month": row.ym,
            "plays": row.plays.unwrap_or(0),
            "hours": round_one_decimal(row.ms.unwrap_or(0) as f64 / 3_600_000.0),
        })).collect::<Vec<_>>(),
    });

    edge_cache_put(&cache_url, &payload.to_string(), 3600).await;
    json_with_cache(
        &payload,
        200,
        "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    )
}

// ============================================================================
// 8. GET /album & /album-dive
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AlbumInfoRow {
    name: Option<String>,
    artist: Option<String>,
    image_url: Option<String>,
    release_date: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AlbumTrackRow {
    name: String,
    spotify_uri: String,
    plays: Option<i64>,
    ms: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AlbumTotalsRow {
    total_plays: Option<i64>,
    total_ms: Option<i64>,
    first_played: Option<i64>,
    last_played: Option<i64>,
}

pub async fn handle_album_dive(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let cache_url = canonical_cache_url(req.url()?.as_str(), &ident.user_id);
    if let Some(hit) = edge_cache_match(&cache_url, 3600).await {
        return Ok(hit);
    }

    let id = query_param(&req, "id");
    let album_name = query_param(&req, "albumName");
    let artist_name = query_param(&req, "artistName");

    if id.is_none() && (album_name.is_none() || artist_name.is_none()) {
        return Response::from_json(&json!({
            "error": "Missing required query parameters: Provide 'id' or 'albumName' + 'artistName'."
        }))
        .map(|r| r.with_status(400));
    }

    let db = ctx.env.d1("DB")?;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let user_id = resolve_effective_user_id(&db, &raw_user).await;

    let alb_name = album_name.clone().unwrap_or_default();
    let art_name = artist_name.clone().unwrap_or_default();
    let canonical_album_id = id
        .clone()
        .unwrap_or_else(|| format!("{}:::{}", alb_name.to_lowercase(), art_name.to_lowercase()));
    let target_album_name = if !alb_name.is_empty() {
        alb_name.clone()
    } else {
        canonical_album_id
            .split(":::")
            .next()
            .unwrap_or("")
            .to_string()
    };
    let target_artist_name = if !art_name.is_empty() {
        art_name.clone()
    } else {
        canonical_album_id
            .split(":::")
            .nth(1)
            .unwrap_or("")
            .to_string()
    };

    // Uses `idx_albums_name_artist`, `idx_tracks_album_artist` (COLLATE NOCASE), and
    // `idx_plays_user_track_ts_ms` so SQLite starts from the ~12 album tracks instead of scanning 128k plays.
    let (album_where, album_params, track_filter) = if !target_artist_name.is_empty() {
        (
            "WHERE name = ? AND artist = ?",
            vec![json!(target_album_name), json!(target_artist_name)],
            "t.album_name = ? AND t.artist = ?",
        )
    } else {
        (
            "WHERE id = ?",
            vec![json!(canonical_album_id)],
            "t.album_name = ?",
        )
    };

    let stmts = vec![
        prepare_stmt(
            &db,
            &format!(
                "SELECT id, name, artist, image_url as imageUrl, release_date as releaseDate
                 FROM albums
                 {album_where}
                 ORDER BY CASE WHEN image_url IS NOT NULL AND image_url != '' THEN 0 ELSE 1 END
                 LIMIT 1"
            ),
            &album_params,
        )?,
        prepare_stmt(
            &db,
            &format!(
                "SELECT
                    t.name,
                    t.id as spotifyUri,
                    COUNT(*) as plays,
                    SUM(p.ms_played) as ms
                 FROM tracks t
                 JOIN plays p ON p.track_uri = t.id AND p.user_id = ?
                 WHERE {track_filter}
                 GROUP BY t.id
                 ORDER BY plays DESC"
            ),
            &if !target_artist_name.is_empty() {
                vec![json!(user_id), json!(target_album_name), json!(target_artist_name)]
            } else {
                vec![json!(user_id), json!(target_album_name)]
            },
        )?,
        prepare_stmt(
            &db,
            &format!(
                "SELECT
                    strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
                    COUNT(*) as plays,
                    SUM(p.ms_played) as ms
                 FROM tracks t
                 JOIN plays p ON p.track_uri = t.id AND p.user_id = ?
                 WHERE {track_filter}
                 GROUP BY ym
                 ORDER BY ym ASC"
            ),
            &if !target_artist_name.is_empty() {
                vec![json!(user_id), json!(target_album_name), json!(target_artist_name)]
            } else {
                vec![json!(user_id), json!(target_album_name)]
            },
        )?,
        prepare_stmt(
            &db,
            &format!(
                "SELECT
                    COUNT(*) as totalPlays,
                    SUM(p.ms_played) as totalMs,
                    MIN(p.timestamp) as firstPlayed,
                    MAX(p.timestamp) as lastPlayed
                 FROM tracks t
                 JOIN plays p ON p.track_uri = t.id AND p.user_id = ?
                 WHERE {track_filter}"
            ),
            &if !target_artist_name.is_empty() {
                vec![json!(user_id), json!(target_album_name), json!(target_artist_name)]
            } else {
                vec![json!(user_id), json!(target_album_name)]
            },
        )?,
    ];

    let results = db.batch(stmts).await?;
    let info = results
        .first()
        .and_then(|r| r.results::<AlbumInfoRow>().ok())
        .and_then(|v| v.into_iter().next());
    let tracklist = results
        .get(1)
        .and_then(|r| r.results::<AlbumTrackRow>().ok())
        .unwrap_or_default();
    let timeline = results
        .get(2)
        .and_then(|r| r.results::<TimelineMonthRow>().ok())
        .unwrap_or_default();
    let totals = results
        .get(3)
        .and_then(|r| r.results::<AlbumTotalsRow>().ok())
        .and_then(|v| v.into_iter().next());

    let payload = json!({
        "id": canonical_album_id,
        "name": info.as_ref().and_then(|i| i.name.clone()).or(album_name),
        "artist": info.as_ref().and_then(|i| i.artist.clone()).or(artist_name),
        "imageUrl": info.as_ref().and_then(|i| i.image_url.clone()),
        "releaseDate": info.as_ref().and_then(|i| i.release_date.clone()).unwrap_or_else(|| "Unknown".to_string()),
        "totalPlays": totals.as_ref().and_then(|t| t.total_plays).unwrap_or(0),
        "totalMs": totals.as_ref().and_then(|t| t.total_ms).unwrap_or(0),
        "firstPlayed": totals.as_ref().and_then(|t| t.first_played).map(format_date_utc).unwrap_or_else(|| "Unknown".to_string()),
        "lastPlayed": totals.as_ref().and_then(|t| t.last_played).map(format_date_utc).unwrap_or_else(|| "Unknown".to_string()),
        "tracklist": tracklist.into_iter().map(|t| json!({
            "name": t.name,
            "spotifyUri": t.spotify_uri,
            "plays": t.plays.unwrap_or(0),
            "hours": round_one_decimal(t.ms.unwrap_or(0) as f64 / 3_600_000.0),
        })).collect::<Vec<_>>(),
        "monthlyProgression": timeline.into_iter().map(|row| json!({
            "month": row.ym,
            "plays": row.plays.unwrap_or(0),
            "hours": round_one_decimal(row.ms.unwrap_or(0) as f64 / 3_600_000.0),
        })).collect::<Vec<_>>(),
    });

    edge_cache_put(&cache_url, &payload.to_string(), 3600).await;
    json_with_cache(
        &payload,
        200,
        "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    )
}

// ============================================================================
// 9. GET /artist, /artist-dive, /artist/:name, /artist-dive/:name
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArtistDiveInfoRow {
    name: Option<String>,
    genres: Option<String>,
    image_url: Option<String>,
    spotify_uri: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArtistTopTrackRow {
    name: String,
    uri: String,
    album_image_url: Option<String>,
    audio_preview_url: Option<String>,
    plays: Option<i64>,
    ms: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct ArtistTopAlbumRow {
    name: String,
    plays: Option<i64>,
    ms: Option<i64>,
}

pub async fn handle_artist_dive(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let cache_url = canonical_cache_url(req.url()?.as_str(), &ident.user_id);
    if let Some(hit) = edge_cache_match(&cache_url, 3600).await {
        return Ok(hit);
    }

    let artist_name = ctx
        .param("name")
        .map(|s| decode_uri_component(s))
        .or_else(|| query_param(&req, "artistName"))
        .or_else(|| query_param(&req, "name"));

    let Some(artist_name) = artist_name.filter(|s| !s.is_empty()) else {
        return Response::from_json(&json!({
            "error": "Missing required query parameter: 'artistName'."
        }))
        .map(|r| r.with_status(400));
    };

    let db = ctx.env.d1("DB")?;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let user_id = resolve_effective_user_id(&db, &raw_user).await;

    // Uses `artists(name COLLATE NOCASE)` PK, `idx_tracks_artist`, and `idx_plays_user_track_ts_ms`
    // (eliminating LOWER() full-table scans across 128k plays).
    let stmts = vec![
        prepare_stmt(
            &db,
            "SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
             FROM artists
             WHERE name = ?
             LIMIT 1",
            &[json!(artist_name)],
        )?,
        prepare_stmt(
            &db,
            "SELECT
                t.name,
                t.id as uri,
                t.album_image_url as albumImageUrl,
                t.audio_preview_url as audioPreviewUrl,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
             FROM tracks t
             JOIN plays p ON p.track_uri = t.id AND p.user_id = ?
             WHERE t.artist = ?
             GROUP BY t.id
             ORDER BY plays DESC
             LIMIT 20",
            &[json!(user_id), json!(artist_name)],
        )?,
        prepare_stmt(
            &db,
            "SELECT
                t.album_name as name,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
             FROM tracks t
             JOIN plays p ON p.track_uri = t.id AND p.user_id = ?
             WHERE t.artist = ? AND t.album_name IS NOT NULL
             GROUP BY t.album_name
             ORDER BY plays DESC
             LIMIT 15",
            &[json!(user_id), json!(artist_name)],
        )?,
        prepare_stmt(
            &db,
            "SELECT
                strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
                COUNT(*) as plays,
                SUM(p.ms_played) as ms
             FROM tracks t
             JOIN plays p ON p.track_uri = t.id AND p.user_id = ?
             WHERE t.artist = ?
             GROUP BY ym
             ORDER BY ym ASC",
            &[json!(user_id), json!(artist_name)],
        )?,
    ];

    let results = db.batch(stmts).await?;
    let info = results
        .first()
        .and_then(|r| r.results::<ArtistDiveInfoRow>().ok())
        .and_then(|v| v.into_iter().next());
    let top_tracks = results
        .get(1)
        .and_then(|r| r.results::<ArtistTopTrackRow>().ok())
        .unwrap_or_default();
    let top_albums = results
        .get(2)
        .and_then(|r| r.results::<ArtistTopAlbumRow>().ok())
        .unwrap_or_default();
    let timeline = results
        .get(3)
        .and_then(|r| r.results::<TimelineMonthRow>().ok())
        .unwrap_or_default();

    let total_plays: i64 = timeline.iter().map(|r| r.plays.unwrap_or(0)).sum();
    let total_ms: i64 = timeline.iter().map(|r| r.ms.unwrap_or(0)).sum();

    let genres: Vec<String> = info
        .as_ref()
        .and_then(|i| i.genres.as_deref())
        .map(|g| {
            g.split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from)
                .collect()
        })
        .unwrap_or_default();

    let payload = json!({
        "name": info.as_ref().and_then(|i| i.name.clone()).unwrap_or(artist_name),
        "imageUrl": info.as_ref().and_then(|i| i.image_url.clone()),
        "genres": genres,
        "spotifyUri": info.as_ref().and_then(|i| i.spotify_uri.clone()),
        "totalPlays": total_plays,
        "totalMs": total_ms,
        "topTracks": top_tracks.into_iter().map(|t| json!({
            "name": t.name,
            "uri": t.uri,
            "albumImageUrl": t.album_image_url,
            "audioPreviewUrl": t.audio_preview_url,
            "plays": t.plays.unwrap_or(0),
            "hours": round_one_decimal(t.ms.unwrap_or(0) as f64 / 3_600_000.0),
        })).collect::<Vec<_>>(),
        "topAlbums": top_albums.into_iter().map(|a| json!({
            "name": a.name,
            "plays": a.plays.unwrap_or(0),
            "hours": round_one_decimal(a.ms.unwrap_or(0) as f64 / 3_600_000.0),
        })).collect::<Vec<_>>(),
        "timeline": timeline.into_iter().map(|row| json!({
            "month": row.ym,
            "plays": row.plays.unwrap_or(0),
            "hours": round_one_decimal(row.ms.unwrap_or(0) as f64 / 3_600_000.0),
        })).collect::<Vec<_>>(),
    });

    edge_cache_put(&cache_url, &payload.to_string(), 3600).await;
    json_with_cache(
        &payload,
        200,
        "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    )
}

// ============================================================================
// 10. GET & PUT /tracks
// ============================================================================

pub async fn handle_get_tracks(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let q = query_param(&req, "q").unwrap_or_default();
    let limit = query_param(&req, "limit")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(50)
        .clamp(1, 500);
    let db = ctx.env.d1("DB")?;

    let rows = if !q.is_empty() {
        let like = format!("%{q}%");
        d1_query::<Value>(
            &db,
            "SELECT * FROM tracks WHERE name LIKE ? OR artist LIKE ? LIMIT ?",
            &[json!(like), json!(like), json!(limit)],
        )
        .await?
    } else {
        d1_query::<Value>(&db, "SELECT * FROM tracks LIMIT ?", &[json!(limit)]).await?
    };

    json_with_cache(&Value::Array(rows), 200, "public, max-age=300")
}

pub async fn handle_get_track_by_id(
    _req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let id = decode_uri_component(ctx.param("id").map(String::as_str).unwrap_or(""));
    let db = ctx.env.d1("DB")?;
    let rows = d1_query::<Value>(&db, "SELECT * FROM tracks WHERE id = ? LIMIT 1", &[json!(id)])
        .await?;
    match rows.into_iter().next() {
        Some(track) => json_with_cache(&track, 200, "public, max-age=86400"),
        None => Response::from_json(&json!({ "error": format!("Track not found: {id}") }))
            .map(|r| r.with_status(404)),
    }
}

pub async fn handle_put_track_by_id(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let id = decode_uri_component(ctx.param("id").map(String::as_str).unwrap_or(""));
    let body: Value = req.json().await.unwrap_or_else(|_| json!({}));

    let album_image_url = body
        .get("album_image_url")
        .or_else(|| body.get("albumImageUrl"))
        .cloned()
        .unwrap_or(Value::Null);
    let audio_preview_url = body
        .get("audio_preview_url")
        .or_else(|| body.get("audioPreviewUrl"))
        .cloned()
        .unwrap_or(Value::Null);
    let genres = body.get("genres").cloned().unwrap_or(Value::Null);
    let needs_enrichment = match body.get("needs_enrichment") {
        Some(Value::Bool(b)) => json!(if *b { 1 } else { 0 }),
        Some(Value::Number(n)) => Value::Number(n.clone()),
        _ => Value::Null,
    };

    let db = ctx.env.d1("DB")?;
    d1_run(
        &db,
        "UPDATE tracks SET
            album_image_url = COALESCE(?, album_image_url),
            audio_preview_url = COALESCE(?, audio_preview_url),
            genres = COALESCE(?, genres),
            needs_enrichment = COALESCE(?, needs_enrichment),
            last_enriched_at = ?
         WHERE id = ?",
        &[
            album_image_url,
            audio_preview_url,
            genres,
            needs_enrichment,
            json!(current_time_ms()),
            json!(id),
        ],
    )
    .await?;

    Response::from_json(&json!({ "success": true, "id": id }))
}

// ============================================================================
// 11. GET, POST, PUT /albums
// ============================================================================

pub async fn handle_get_albums(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let q = query_param(&req, "q").unwrap_or_default();
    let limit = query_param(&req, "limit")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(50)
        .clamp(1, 500);
    let db = ctx.env.d1("DB")?;

    let rows = if !q.is_empty() {
        let like = format!("%{q}%");
        d1_query::<Value>(
            &db,
            "SELECT * FROM albums WHERE name LIKE ? OR artist LIKE ? ORDER BY total_plays DESC LIMIT ?",
            &[json!(like), json!(like), json!(limit)],
        )
        .await?
    } else {
        d1_query::<Value>(
            &db,
            "SELECT * FROM albums ORDER BY total_plays DESC LIMIT ?",
            &[json!(limit)],
        )
        .await?
    };

    json_with_cache(&Value::Array(rows), 200, "public, max-age=300")
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateAlbumBody {
    name: Option<String>,
    artist: Option<String>,
    image_url: Option<String>,
    release_date: Option<String>,
}

pub async fn handle_post_album(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let body: CreateAlbumBody = req.json().await.unwrap_or(CreateAlbumBody {
        name: None,
        artist: None,
        image_url: None,
        release_date: None,
    });
    let Some(name) = body.name.filter(|s| !s.is_empty()) else {
        return Response::from_json(&json!({
            "error": "Missing required 'name' and 'artist' properties."
        }))
        .map(|r| r.with_status(400));
    };
    let Some(artist) = body.artist.filter(|s| !s.is_empty()) else {
        return Response::from_json(&json!({
            "error": "Missing required 'name' and 'artist' properties."
        }))
        .map(|r| r.with_status(400));
    };

    let album_id = format!("{}:::{}", name.to_lowercase(), artist.to_lowercase());
    let db = ctx.env.d1("DB")?;
    d1_run(
        &db,
        "INSERT OR IGNORE INTO artists (name) VALUES (?)",
        &[json!(artist)],
    )
    .await?;
    d1_run(
        &db,
        "INSERT INTO albums (id, name, artist, image_url, release_date)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           image_url = COALESCE(excluded.image_url, albums.image_url),
           release_date = COALESCE(excluded.release_date, albums.release_date)",
        &[
            json!(album_id),
            json!(name),
            json!(artist),
            json!(body.image_url),
            json!(body.release_date),
        ],
    )
    .await?;

    Response::from_json(&json!({ "success": true, "id": album_id })).map(|r| r.with_status(201))
}

pub async fn handle_get_album_by_id(
    _req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let id = decode_uri_component(ctx.param("id").map(String::as_str).unwrap_or(""));
    let db = ctx.env.d1("DB")?;
    let rows = d1_query::<Value>(&db, "SELECT * FROM albums WHERE id = ? LIMIT 1", &[json!(id)])
        .await?;
    match rows.into_iter().next() {
        Some(album) => json_with_cache(&album, 200, "public, max-age=86400"),
        None => Response::from_json(&json!({ "error": format!("Album not found: {id}") }))
            .map(|r| r.with_status(404)),
    }
}

pub async fn handle_put_album_by_id(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let id = decode_uri_component(ctx.param("id").map(String::as_str).unwrap_or(""));
    let body: Value = req.json().await.unwrap_or_else(|_| json!({}));

    let image_url = body
        .get("imageUrl")
        .or_else(|| body.get("image_url"))
        .cloned()
        .unwrap_or(Value::Null);
    let release_date = body
        .get("releaseDate")
        .or_else(|| body.get("release_date"))
        .cloned()
        .unwrap_or(Value::Null);

    let db = ctx.env.d1("DB")?;
    d1_run(
        &db,
        "UPDATE albums SET
            image_url = COALESCE(?, image_url),
            release_date = COALESCE(?, release_date)
         WHERE id = ?",
        &[image_url, release_date, json!(id)],
    )
    .await?;

    Response::from_json(&json!({ "success": true, "id": id }))
}

// ============================================================================
// 12. GET /artists
// ============================================================================

pub async fn handle_get_artists(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let limit = query_param(&req, "limit")
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(50)
        .clamp(1, 500);
    let sort_raw = query_param(&req, "sort_by").unwrap_or_else(|| "total_plays".to_string());
    let sort_col = sanitize_identifier(&sort_raw);
    let sort_col = if sort_col.is_empty() {
        "total_plays"
    } else {
        sort_col.as_str()
    };
    let order = if query_param(&req, "order")
        .map(|o| o.eq_ignore_ascii_case("asc"))
        .unwrap_or(false)
    {
        "ASC"
    } else {
        "DESC"
    };

    let db = ctx.env.d1("DB")?;
    let sql = format!("SELECT * FROM artists ORDER BY {sort_col} {order} LIMIT ?");
    let rows = d1_query::<Value>(&db, &sql, &[json!(limit)]).await?;
    json_with_cache(&Value::Array(rows), 200, "public, max-age=300")
}

// ============================================================================
// 13. POST /enrich
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EnrichBody {
    track_ids: Option<Vec<String>>,
}

pub async fn handle_enrich(mut req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let Some(token) = ident.access_token else {
        return Response::from_json(&json!({ "error": "Unauthorized: Missing access token" }))
            .map(|r| r.with_status(401));
    };

    let body: EnrichBody = req
        .json()
        .await
        .unwrap_or(EnrichBody { track_ids: None });
    let Some(track_ids) = body.track_ids.filter(|v| !v.is_empty()) else {
        return Response::from_json(&json!({ "error": "Missing or invalid trackIds array." }))
            .map(|r| r.with_status(400));
    };

    let clean_ids: Vec<String> = track_ids
        .into_iter()
        .take(50)
        .map(|id| id.replace("spotify:track:", ""))
        .filter(|id| !id.is_empty() && !id.starts_with("local:"))
        .collect();

    if clean_ids.is_empty() {
        return Response::from_json(&json!({ "tracks": [] }));
    }

    let endpoint = format!("/tracks?ids={}", clean_ids.join(","));
    match spotify_fetch::<Value>(&ctx.env, &endpoint, Some(&token), Method::Get, None, 2).await {
        Ok(Some(data)) => {
            let tracks = data.get("tracks").cloned().unwrap_or_else(|| json!([]));
            json_with_cache(
                &json!({ "tracks": tracks }),
                200,
                "public, max-age=86400, stale-while-revalidate=604800",
            )
        }
        Ok(None) => Response::from_json(&json!({ "tracks": [] })),
        Err(err) => {
            if err.status == 401 || err.message.contains("token") {
                Response::from_json(&json!({
                    "error": "Spotify access token expired. Please refresh session."
                }))
                .map(|r| r.with_status(401))
            } else {
                Response::from_json(&json!({ "error": err.message })).map(|r| r.with_status(500))
            }
        }
    }
}

// ============================================================================
// 13.5 POST /sync-recent
// ============================================================================

#[derive(Debug, Deserialize)]
struct RecentPlayedResp {
    #[serde(default)]
    items: Vec<RecentPlayedItem>,
}

#[derive(Debug, Deserialize)]
struct RecentPlayedItem {
    track: Option<RecentTrack>,
    played_at: String,
}

#[derive(Debug, Deserialize)]
struct RecentTrack {
    #[serde(default)]
    id: String,
    #[serde(default)]
    uri: String,
    #[serde(default)]
    name: String,
    duration_ms: Option<i64>,
    #[serde(default)]
    artists: Vec<RecentArtist>,
    album: Option<RecentAlbum>,
}

#[derive(Debug, Deserialize)]
struct RecentArtist {
    name: String,
}

#[derive(Debug, Deserialize)]
struct RecentAlbum {
    name: Option<String>,
    #[serde(default)]
    images: Vec<RecentImage>,
}

#[derive(Debug, Deserialize)]
struct RecentImage {
    url: String,
}

pub async fn handle_sync_recent(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let Some(token) = ident.access_token else {
        return Response::from_json(&json!({
            "error": "Spotify authentication required for stream sync."
        }))
        .map(|r| r.with_status(401));
    };

    let db = ctx.env.d1("DB")?;
    let raw_user = query_param(&req, "userId").unwrap_or(ident.user_id);
    let user_id = resolve_effective_user_id(&db, &raw_user).await;

    let recent = match spotify_fetch::<RecentPlayedResp>(
        &ctx.env,
        "/me/player/recently-played?limit=50",
        Some(&token),
        Method::Get,
        None,
        2,
    )
    .await
    {
        Ok(Some(data)) => data.items,
        Ok(None) => Vec::new(),
        Err(err) => {
            return Response::from_json(&json!({ "error": err.message })).map(|r| r.with_status(500));
        }
    };

    if recent.is_empty() {
        return Response::from_json(&json!({
            "success": true,
            "synced": 0,
            "skippedDuplicates": 0,
            "message": "No recent plays found on Spotify.",
        }));
    }

    // Pre-check existing timestamps in D1 so clicking "Sync Recent" when 0 new plays exist
    // executes 0 D1 writes and preserves warm R2 chart/ML/snapshot caches!
    let mut parsed_recent: Vec<(i64, RecentPlayedItem)> = Vec::with_capacity(recent.len());
    let mut min_ts = i64::MAX;
    let mut max_ts = i64::MIN;
    let mut seen_ts: HashSet<i64> = HashSet::with_capacity(recent.len());
    let mut skipped_duplicates: usize = 0;

    for item in recent {
        let Some(played_at) = parse_iso8601_millis(&item.played_at) else {
            continue;
        };
        if !seen_ts.insert(played_at) {
            skipped_duplicates += 1;
            continue;
        }
        if played_at < min_ts {
            min_ts = played_at;
        }
        if played_at > max_ts {
            max_ts = played_at;
        }
        parsed_recent.push((played_at, item));
    }

    let mut existing_ts: HashSet<i64> = HashSet::new();
    if min_ts <= max_ts {
        if let Ok(rows) = d1_query::<ExistingTsRow>(
            &db,
            "SELECT timestamp FROM plays WHERE user_id = ? AND timestamp >= ? AND timestamp <= ?",
            &[json!(user_id), json!(min_ts), json!(max_ts)],
        )
        .await
        {
            for r in rows {
                existing_ts.insert(r.timestamp);
            }
        }
    }

    let mut artist_rows: Vec<Vec<Value>> = Vec::new();
    let mut album_rows: Vec<Vec<Value>> = Vec::new();
    let mut track_rows: Vec<Vec<Value>> = Vec::new();
    let mut play_rows: Vec<Vec<Value>> = Vec::new();

    let mut artist_set: HashSet<String> = HashSet::new();
    let mut album_set: HashSet<String> = HashSet::new();
    let mut track_set: HashSet<String> = HashSet::new();
    let mut valid_count = 0usize;

    for (played_at, item) in parsed_recent {
        if existing_ts.contains(&played_at) {
            skipped_duplicates += 1;
            continue;
        }
        let Some(track) = item.track else { continue };
        let track_name = track.name.trim().to_string();
        if track_name.is_empty() {
            continue;
        }

        let artist_name = track
            .artists
            .first()
            .map(|a| a.name.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Unknown Artist".to_string());
        let album_name = track
            .album
            .as_ref()
            .and_then(|a| a.name.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Unknown Album")
            .to_string();
        let album_image_url = track
            .album
            .as_ref()
            .and_then(|a| a.images.first())
            .map(|i| i.url.clone());

        let track_uri = if !track.uri.is_empty() {
            track.uri.clone()
        } else if !track.id.is_empty() {
            format!("spotify:track:{}", track.id)
        } else {
            format!(
                "local:{}:{}",
                artist_name.to_ascii_lowercase(),
                track_name.to_ascii_lowercase()
            )
        };
        let spotify_id: Option<String> = if !track.id.is_empty() {
            Some(track.id)
        } else {
            track_uri
                .strip_prefix("spotify:track:")
                .map(String::from)
        };
        let duration_ms = track.duration_ms.unwrap_or(180_000);

        valid_count += 1;

        if artist_set.insert(artist_name.to_lowercase()) {
            artist_rows.push(vec![json!(artist_name)]);
        }
        let album_key = format!("{}:::{}", album_name.to_lowercase(), artist_name.to_lowercase());
        if album_set.insert(album_key.clone()) {
            album_rows.push(vec![
                json!(album_key),
                json!(album_name),
                json!(artist_name),
                json!(album_image_url),
            ]);
        }

        if track_set.insert(track_uri.clone()) {
            track_rows.push(vec![
                json!(track_uri),
                json!(spotify_id),
                json!(track_uri),
                json!(track_name),
                json!(artist_name),
                json!(album_name),
                json!(album_image_url),
                json!(duration_ms),
            ]);
        }

        play_rows.push(vec![
            json!(user_id),
            json!(track_uri),
            json!(played_at),
            json!(duration_ms),
            json!("recent_sync"),
            json!("trackdone"),
            json!("Spotify Live"),
        ]);
    }

    if play_rows.is_empty() {
        return Response::from_json(&json!({
            "success": true,
            "synced": 0,
            "skippedDuplicates": skipped_duplicates,
            "timestamp": current_time_ms(),
            "message": format!("Vault is already up to date ({skipped_duplicates} recent plays already saved)."),
        }));
    }

    let mut all_stmts: Vec<SqlStatement> = Vec::new();
    all_stmts.extend(build_multi_row_insert(
        "artists",
        &["name"],
        &artist_rows,
        "OR IGNORE",
    ));
    all_stmts.extend(build_multi_row_insert(
        "albums",
        &["id", "name", "artist", "image_url"],
        &album_rows,
        "OR IGNORE",
    ));
    all_stmts.extend(build_multi_row_insert(
        "tracks",
        &[
            "id",
            "spotify_id",
            "spotify_uri",
            "name",
            "artist",
            "album_name",
            "album_image_url",
            "duration_ms",
        ],
        &track_rows,
        "OR IGNORE",
    ));
    all_stmts.extend(build_multi_row_insert(
        "plays",
        &[
            "user_id",
            "track_uri",
            "timestamp",
            "ms_played",
            "reason_start",
            "reason_end",
            "platform",
        ],
        &play_rows,
        "OR IGNORE",
    ));

    d1_batch_execute(&db, &all_stmts, 80).await?;
    invalidate_user_caches(&ctx.env, &user_id).await;

    Response::from_json(&json!({
        "success": true,
        "synced": valid_count,
        "skippedDuplicates": skipped_duplicates,
        "timestamp": current_time_ms(),
        "message": format!("Successfully synchronized {valid_count} new recent plays ({skipped_duplicates} already saved)."),
    }))
}

// ============================================================================
// 14. GET /health
// ============================================================================

pub async fn handle_vault_health(
    _req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let is_d1_healthy = match ctx.env.d1("DB") {
        Ok(db) => d1_query::<Value>(&db, "SELECT 1 as alive;", &[]).await.is_ok(),
        Err(_) => false,
    };

    Response::from_json(&json!({
        "status": "ok",
        "cloudAvailable": is_d1_healthy,
        "d1Database": if is_d1_healthy { "connected" } else { "offline" },
        "standard": "rust/workers-rs-d1",
        "timestamp": format_iso_utc(current_time_ms()),
    }))
}

// ============================================================================
// 15. GET / PUT / POST /backup-zip (R2 Archive upload & download)
// ============================================================================

pub async fn handle_backup_zip(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let user_id = ident.user_id;
    let latest_key = format!("backups/{user_id}/latest_spotify_vault.zip");

    match req.method() {
        Method::Get => {
            let Ok(bucket) = ctx.env.bucket("BUCKET") else {
                return Response::error("Archive Storage Offline", 503);
            };
            let Some(object) = bucket.get(&latest_key).execute().await? else {
                return Response::error("Archive Not Found", 404);
            };
            let Some(body) = object.body() else {
                return Response::error("Archive Empty", 404);
            };
            let bytes = body.bytes().await?;
            let mut res = Response::from_bytes(bytes)?;
            let _ = res.headers_mut().set("Content-Type", "application/zip");
            let _ = res.headers_mut().set("ETag", &object.http_etag());
            Ok(res)
        }
        Method::Put | Method::Post => {
            let now_ms = current_time_ms();
            let archive_key = format!("backups/{user_id}/{now_ms}_my_spotify_data.zip");
            let bytes = req.bytes().await?;
            let size_bytes = bytes.len();

            if ctx.env.bucket("BUCKET").is_ok() {
                r2_put_bytes(
                    &ctx.env,
                    &latest_key,
                    bytes,
                    "application/zip",
                    vec![
                        ("userId", user_id.clone()),
                        ("sizeBytes", size_bytes.to_string()),
                        ("uploadedAt", format_iso_utc(now_ms)),
                    ],
                )
                .await?;
            }

            Response::from_json(&json!({
                "success": true,
                "key": latest_key,
                "archiveKey": archive_key,
                "sizeBytes": size_bytes,
                "userId": user_id,
            }))
        }
        _ => Response::error("Method Not Allowed", 405),
    }
}

// ============================================================================
// 16. GET / PUT / POST /model/:modelName (R2 Model storage)
// ============================================================================

pub async fn handle_model_r2(mut req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let user_id = ident.user_id;
    let model_name = ctx
        .param("modelName")
        .map(|s| decode_uri_component(s))
        .unwrap_or_else(|| "unknown-model".to_string());
    let key = format!("models/{user_id}/{model_name}.json");

    match req.method() {
        Method::Put | Method::Post => {
            let bytes = req.bytes().await?;
            let size_bytes = bytes.len();
            if ctx.env.bucket("BUCKET").is_ok() {
                r2_put_bytes(
                    &ctx.env,
                    &key,
                    bytes,
                    "application/octet-stream",
                    vec![
                        ("userId", user_id),
                        ("modelName", model_name),
                        ("updatedAt", format_iso_utc(current_time_ms())),
                    ],
                )
                .await?;
            }
            Response::from_json(&json!({
                "success": true,
                "key": key,
                "sizeBytes": size_bytes,
            }))
        }
        Method::Get => {
            let Ok(bucket) = ctx.env.bucket("BUCKET") else {
                return Response::error("Model Storage Offline", 503);
            };
            let Some(object) = bucket.get(&key).execute().await? else {
                return Response::error("Model Not Found", 404);
            };
            let Some(body) = object.body() else {
                return Response::error("Model Empty", 404);
            };
            let bytes = body.bytes().await?;
            let mut headers = Headers::new();
            let _ = headers.set(
                "Content-Type",
                object
                    .http_metadata()
                    .content_type
                    .as_deref()
                    .unwrap_or("application/json"),
            );
            let _ = headers.set("etag", &object.http_etag());
            Ok(Response::from_bytes(bytes)?.with_headers(headers))
        }
        _ => Response::error("Method Not Allowed", 405),
    }
}

// ============================================================================
// 16.5 POST /catalog-sync
// ============================================================================

#[derive(Debug, Deserialize)]
struct CatalogSyncBody {
    artists: Option<Vec<CatalogArtistInput>>,
    albums: Option<Vec<CatalogAlbumInput>>,
}

#[derive(Debug, Deserialize)]
struct CatalogArtistInput {
    name: String,
}

#[derive(Debug, Deserialize)]
struct CatalogAlbumInput {
    id: String,
    name: String,
    artist: String,
}

pub async fn handle_catalog_sync(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let body: CatalogSyncBody = req.json().await.unwrap_or(CatalogSyncBody {
        artists: None,
        albums: None,
    });

    let mut seen_artists: HashSet<String> = HashSet::new();
    let artist_rows: Vec<Vec<Value>> = body
        .artists
        .unwrap_or_default()
        .into_iter()
        .filter(|a| !a.name.trim().is_empty() && seen_artists.insert(a.name.trim().to_lowercase()))
        .map(|a| vec![json!(a.name.trim())])
        .collect();
    let mut seen_albums: HashSet<String> = HashSet::new();
    let album_rows: Vec<Vec<Value>> = body
        .albums
        .unwrap_or_default()
        .into_iter()
        .filter_map(|alb| {
            let name = alb.name.trim().to_string();
            let artist = alb.artist.trim().to_string();
            if name.is_empty() || artist.is_empty() {
                return None;
            }
            let canonical_id = if !alb.id.is_empty() && !alb.id.contains(":::") {
                alb.id
            } else {
                format!("{}:::{}", name.to_lowercase(), artist.to_lowercase())
            };
            if seen_albums.insert(canonical_id.clone()) {
                Some(vec![json!(canonical_id), json!(name), json!(artist)])
            } else {
                None
            }
        })
        .collect();

    let mut all_stmts = build_multi_row_insert("artists", &["name"], &artist_rows, "OR IGNORE");
    all_stmts.extend(build_multi_row_insert(
        "albums",
        &["id", "name", "artist"],
        &album_rows,
        "OR IGNORE",
    ));

    if !all_stmts.is_empty() {
        let db = ctx.env.d1("DB")?;
        d1_batch_execute(&db, &all_stmts, 80).await?;
    }

    Response::from_json(&json!({
        "success": true,
        "syncedArtists": artist_rows.len(),
        "syncedAlbums": album_rows.len(),
    }))
}

// ============================================================================
// 17. POST /batch-ingest
// ============================================================================

#[derive(Debug, Deserialize)]
struct ExistingTsRow {
    timestamp: i64,
}

pub async fn handle_batch_ingest(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    let ident = resolve_identity(&req, &ctx.env).await;
    let req_origin = req
        .url()
        .ok()
        .map(|u| format!("{}://{}", u.scheme(), u.host_str().unwrap_or("127.0.0.1")) + &u.port().map(|p| format!(":{p}")).unwrap_or_default())
        .unwrap_or_default();
    let body: Value = req.json().await.unwrap_or_else(|_| json!({}));

    let (raw_records, request_user_id, should_finalize) = if let Some(arr) = body.as_array() {
        (arr.clone(), ident.user_id, true)
    } else {
        let arr = body
            .get("records")
            .or_else(|| body.get("plays"))
            .and_then(|r| r.as_array())
            .cloned()
            .unwrap_or_default();
        let uid = body
            .get("userId")
            .and_then(|u| u.as_str())
            .map(String::from)
            .unwrap_or(ident.user_id);
        let finalize = body
            .get("finalize")
            .and_then(|f| f.as_bool())
            .unwrap_or(true);
        (arr, uid, finalize)
    };

    if raw_records.is_empty() {
        return Response::from_json(&json!({
            "success": true,
            "processed": 0,
            "inserted": 0,
            "skippedDuplicates": 0,
            "rawReceived": 0,
            "userId": request_user_id,
        }));
    }

    // Pass 1: Deduplicate incoming batch by timestamp and compute [min_ts, max_ts] window
    let mut batch_seen_ts: HashSet<i64> = HashSet::with_capacity(raw_records.len());
    let mut unique_items: Vec<(i64, &serde_json::Map<String, Value>)> =
        Vec::with_capacity(raw_records.len());
    let mut min_ts = i64::MAX;
    let mut max_ts = i64::MIN;
    let mut skipped_duplicates: usize = 0;

    for item in &raw_records {
        let Some(obj) = item.as_object() else {
            continue;
        };
        let timestamp = obj
            .get("timestamp")
            .and_then(|v| v.as_i64())
            .or_else(|| {
                obj.get("ts")
                    .or_else(|| obj.get("endTime"))
                    .and_then(|v| {
                        v.as_i64()
                            .or_else(|| v.as_str().and_then(parse_iso8601_millis))
                    })
            });
        let Some(ts) = timestamp else { continue };

        if !batch_seen_ts.insert(ts) {
            skipped_duplicates += 1;
            continue;
        }
        if ts < min_ts {
            min_ts = ts;
        }
        if ts > max_ts {
            max_ts = ts;
        }
        unique_items.push((ts, obj));
    }

    if unique_items.is_empty() {
        return Response::from_json(&json!({
            "success": true,
            "processed": 0,
            "inserted": 0,
            "skippedDuplicates": skipped_duplicates,
            "rawReceived": raw_records.len(),
            "userId": request_user_id,
        }));
    }

    // Pass 2: Pre-check existing timestamps in D1 via covering unique index `idx_plays_unique_event`
    // so already-stored plays skip ALL 4 table writes and preserve warm R2 caches.
    let db = ctx.env.d1("DB")?;
    let mut existing_ts: HashSet<i64> = HashSet::new();
    if min_ts <= max_ts {
        if let Ok(rows) = d1_query::<ExistingTsRow>(
            &db,
            "SELECT timestamp FROM plays WHERE user_id = ? AND timestamp >= ? AND timestamp <= ?",
            &[json!(request_user_id), json!(min_ts), json!(max_ts)],
        )
        .await
        {
            existing_ts.reserve(rows.len());
            for row in rows {
                existing_ts.insert(row.timestamp);
            }
        }
    }

    let mut track_rows: Vec<Vec<Value>> = Vec::new();
    let mut play_rows: Vec<Vec<Value>> = Vec::new();
    let mut artist_rows: Vec<Vec<Value>> = Vec::new();
    let mut album_rows: Vec<Vec<Value>> = Vec::new();

    let mut artist_set: HashSet<String> = HashSet::new();
    let mut album_set: HashSet<String> = HashSet::new();
    let mut track_set: HashSet<String> = HashSet::new();
    let mut cleaned_count = 0usize;

    for (ts, obj) in unique_items {
        if existing_ts.contains(&ts) {
            skipped_duplicates += 1;
            continue;
        }

        let track_name = obj
            .get("master_metadata_track_name")
            .or_else(|| obj.get("trackName"))
            .or_else(|| obj.get("name"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let artist_name = obj
            .get("master_metadata_album_artist_name")
            .or_else(|| obj.get("artistName"))
            .or_else(|| obj.get("artist"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if track_name.is_empty() || artist_name.is_empty() {
            continue;
        }

        let album_name = obj
            .get("master_metadata_album_album_name")
            .or_else(|| obj.get("albumName"))
            .or_else(|| obj.get("album"))
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Unknown Album")
            .to_string();

        let ms_played = obj
            .get("ms_played")
            .or_else(|| obj.get("msPlayed"))
            .and_then(|v| v.as_i64())
            .unwrap_or(0)
            .max(0);

        let raw_id = obj
            .get("spotify_track_uri")
            .or_else(|| obj.get("spotifyTrackUri"))
            .or_else(|| obj.get("uri"))
            .or_else(|| obj.get("trackId"))
            .or_else(|| obj.get("id"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let (track_id, spotify_id) = if let Some(sid) = raw_id.strip_prefix("spotify:track:") {
            (raw_id.clone(), Some(sid.to_string()))
        } else if raw_id.len() == 22 && !raw_id.contains(':') {
            (format!("spotify:track:{raw_id}"), Some(raw_id))
        } else if raw_id.is_empty() || raw_id.starts_with("local:") {
            (
                format!(
                    "local:{}:{}",
                    artist_name.to_ascii_lowercase(),
                    track_name.to_ascii_lowercase()
                ),
                None,
            )
        } else {
            (raw_id, None)
        };

        cleaned_count += 1;

        if artist_set.insert(artist_name.to_lowercase()) {
            artist_rows.push(vec![json!(artist_name)]);
        }

        let album_key = format!("{}:::{}", album_name.to_lowercase(), artist_name.to_lowercase());
        if album_set.insert(album_key.clone()) {
            album_rows.push(vec![json!(album_key), json!(album_name), json!(artist_name)]);
        }

        if track_set.insert(track_id.clone()) {
            let full_uri = spotify_id.as_ref().map(|sid| format!("spotify:track:{sid}"));
            track_rows.push(vec![
                json!(track_id),
                json!(spotify_id),
                json!(full_uri),
                json!(track_name),
                json!(artist_name),
                json!(album_name),
            ]);
        }

        let reason_start = obj
            .get("reason_start")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let reason_end = obj.get("reason_end").and_then(|v| v.as_str()).unwrap_or("");
        let platform = obj.get("platform").and_then(|v| v.as_str()).unwrap_or("");

        play_rows.push(vec![
            json!(request_user_id),
            json!(track_id),
            json!(ts),
            json!(ms_played),
            json!(reason_start),
            json!(reason_end),
            json!(platform),
        ]);
    }

    if play_rows.is_empty() {
        return Response::from_json(&json!({
            "success": true,
            "processed": 0,
            "inserted": 0,
            "skippedDuplicates": skipped_duplicates,
            "rawReceived": raw_records.len(),
            "userId": request_user_id,
        }));
    }

    let mut all_stmts = BTreeMap::<usize, Vec<SqlStatement>>::new();
    all_stmts.insert(
        0,
        build_multi_row_insert("artists", &["name"], &artist_rows, "OR IGNORE"),
    );
    all_stmts.insert(
        1,
        build_multi_row_insert("albums", &["id", "name", "artist"], &album_rows, "OR IGNORE"),
    );
    all_stmts.insert(
        2,
        build_multi_row_insert(
            "tracks",
            &["id", "spotify_id", "spotify_uri", "name", "artist", "album_name"],
            &track_rows,
            "OR IGNORE",
        ),
    );
    all_stmts.insert(
        3,
        build_multi_row_insert(
            "plays",
            &[
                "user_id",
                "track_uri",
                "timestamp",
                "ms_played",
                "reason_start",
                "reason_end",
                "platform",
            ],
            &play_rows,
            "OR IGNORE",
        ),
    );

    let flat_stmts: Vec<SqlStatement> = all_stmts.into_values().flatten().collect();
    if !flat_stmts.is_empty() {
        d1_batch_execute(&db, &flat_stmts, 80).await?;
    }

    // Only invalidate R2/edge caches once on the final chunk (avoids 100+ redundant R2 LIST/DELETE sweeps)
    if should_finalize {
        invalidate_user_caches(&ctx.env, &request_user_id).await;
        if !req_origin.is_empty() {
            let stats_url_1 = canonical_cache_url(
                &format!("{req_origin}/api/vault/stats?userId={request_user_id}"),
                &request_user_id,
            );
            let stats_url_2 =
                canonical_cache_url(&format!("{req_origin}/api/vault/stats"), &request_user_id);
            edge_cache_delete(&stats_url_1).await;
            edge_cache_delete(&stats_url_2).await;
        }
    } else {
        invalidate_isolate_cache(&request_user_id);
    }

    Response::from_json(&json!({
        "success": true,
        "processed": cleaned_count,
        "inserted": cleaned_count,
        "skippedDuplicates": skipped_duplicates,
        "rawReceived": raw_records.len(),
        "userId": request_user_id,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_timestamp_param_and_all_time() {
        assert_eq!(parse_timestamp_param(None), 0);
        assert_eq!(parse_timestamp_param(Some("undefined")), 0);
        assert_eq!(parse_timestamp_param(Some("null")), 0);
        assert_eq!(parse_timestamp_param(Some("1700000000000")), 1_700_000_000_000);
        assert!(is_all_time_range(0, 0, 1_700_000_000_000));
        assert!(!is_all_time_range(1_600_000_000_000, 1_650_000_000_000, 1_700_000_000_000));
    }

    #[test]
    fn test_compact_plays_snapshot_roundtrip() {
        let records = vec![
            PlayRecord {
                ts: 1_700_000_000_000,
                ms_played: 210_000,
                master_metadata_album_artist_name: "Radiohead".into(),
                master_metadata_track_name: "Paranoid Android".into(),
                master_metadata_album_album_name: Some("OK Computer".into()),
                album_image_url: Some("https://img.example/ok.jpg".into()),
                reason_start: Some("clickrow".into()),
                reason_end: Some("trackdone".into()),
                platform: Some("osx".into()),
                spotify_track_uri: Some("spotify:track:abc".into()),
            },
            PlayRecord {
                ts: 1_700_000_215_000,
                ms_played: 185_000,
                master_metadata_album_artist_name: "Radiohead".into(),
                master_metadata_track_name: "Paranoid Android".into(),
                master_metadata_album_album_name: Some("OK Computer".into()),
                album_image_url: Some("https://img.example/ok.jpg".into()),
                reason_start: Some("trackdone".into()),
                reason_end: Some("fwdbtn".into()),
                platform: Some("osx".into()),
                spotify_track_uri: Some("spotify:track:abc".into()),
            },
        ];

        let snap = CompactPlaysSnapshot::from_records(&records);
        assert_eq!(snap.a.len(), 1);
        assert_eq!(snap.t.len(), 1);
        assert_eq!(snap.p.len(), 2);

        let encoded = serde_json::to_vec(&snap).expect("encode snapshot");
        let decoded: CompactPlaysSnapshot =
            serde_json::from_slice(&encoded).expect("decode snapshot");
        let restored = decoded.into_records();
        assert_eq!(restored.len(), 2);
        assert_eq!(restored[0].ts, records[0].ts);
        assert_eq!(restored[1].ts, records[1].ts);
        assert_eq!(restored[1].master_metadata_track_name, "Paranoid Android");
        assert_eq!(restored[1].reason_end.as_deref(), Some("fwdbtn"));
        assert_eq!(restored[0].album_image_url.as_deref(), Some("https://img.example/ok.jpg"));
    }
}
