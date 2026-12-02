use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use worker::{D1Result, Env, Request, Response, RouteContext};

use crate::d1_utils::{
    d1_batch_execute, prepare_stmt, sanitize_identifier, sanitize_keyword, SqlStatement,
};

const D1_BATCH_CHUNK: usize = 400;

#[derive(Debug, Deserialize)]
struct QueryRequestBody {
    sql: Option<String>,
    query: Option<String>,
    params: Option<Vec<Value>>,
    batch: Option<Vec<BatchItem>>,
}

#[derive(Debug, Deserialize)]
struct BatchItem {
    sql: Option<String>,
    query: Option<String>,
    params: Option<Vec<Value>>,
}

#[derive(Debug, Serialize)]
struct D1ResultJson {
    results: Vec<Value>,
    success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    meta: Option<Value>,
}

fn d1_meta_to_json(m: worker::D1ResultMeta) -> Value {
    json!({
        "changed_db": m.changed_db,
        "changes": m.changes,
        "duration": m.duration,
        "last_row_id": m.last_row_id,
        "rows_read": m.rows_read,
        "rows_written": m.rows_written,
        "size_after": m.size_after,
    })
}

fn d1_result_to_json(res: D1Result) -> D1ResultJson {
    let success = res.success();
    let meta = res.meta().ok().flatten().map(d1_meta_to_json);
    let results = res.results::<Value>().unwrap_or_default();
    D1ResultJson {
        results,
        success,
        meta,
    }
}

/// Validates `X-Secret-Key`, `X-D1-Secret`, or `Authorization: Bearer` against `D1_REST_SECRET` / `AUTH_SECRET`.
pub fn check_secret_auth(req: &Request, env: &Env) -> Option<Response> {
    let expected = env
        .secret("D1_REST_SECRET")
        .or_else(|_| env.var("D1_REST_SECRET"))
        .or_else(|_| env.secret("AUTH_SECRET"))
        .or_else(|_| env.var("AUTH_SECRET"))
        .map(|v| v.to_string())
        .unwrap_or_default();

    if expected.is_empty() {
        return None;
    }

    let provided = req
        .headers()
        .get("X-Secret-Key")
        .ok()
        .flatten()
        .or_else(|| req.headers().get("X-D1-Secret").ok().flatten())
        .or_else(|| {
            req.headers()
                .get("Authorization")
                .ok()
                .flatten()
                .and_then(|h| {
                    let t = h.trim();
                    if t.len() > 7 && t[..7].eq_ignore_ascii_case("bearer ") {
                        Some(t[7..].trim().to_string())
                    } else {
                        None
                    }
                })
        })
        .unwrap_or_default();

    if provided != expected {
        return Response::from_json(&json!({ "error": "Unauthorized: Invalid D1 Secret Key" }))
            .ok()
            .map(|r| r.with_status(401));
    }

    None
}

/// `POST /api/query`, `POST /api/d1/query`, `POST /query`
pub async fn handle_query(mut req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    if let Some(unauth) = check_secret_auth(&req, &ctx.env) {
        return Ok(unauth);
    }

    let body: QueryRequestBody = match req.json().await {
        Ok(b) => b,
        Err(_) => {
            return Response::from_json(&json!({
                "error": "Invalid payload. Provide 'query'/'sql' + 'params', or 'batch' array."
            }))
            .map(|r| r.with_status(400));
        }
    };

    let db = ctx.env.d1("DB")?;

    // 1. Single SQL query execution
    if let Some(sql) = body.sql.or(body.query).filter(|s| !s.trim().is_empty()) {
        let params = body.params.unwrap_or_default();
        let stmt = prepare_stmt(&db, &sql, &params)?;
        let res = stmt.all().await?;
        return Response::from_json(&d1_result_to_json(res));
    }

    // 2. Batched SQL queries execution (chunked to 400 statements for Cloudflare limits)
    if let Some(batch) = body.batch {
        let stmts: Vec<SqlStatement> = batch
            .into_iter()
            .filter_map(|item| {
                let sql = item.sql.or(item.query)?;
                Some(SqlStatement {
                    sql,
                    params: item.params.unwrap_or_default(),
                })
            })
            .collect();

        let results = d1_batch_execute(&db, &stmts, D1_BATCH_CHUNK).await?;
        let json_results: Vec<D1ResultJson> = results.into_iter().map(d1_result_to_json).collect();
        return Response::from_json(&json!({
            "success": true,
            "result": json_results
        }));
    }

    Response::from_json(&json!({
        "error": "Invalid payload. Provide 'query'/'sql' + 'params', or 'batch' array."
    }))
    .map(|r| r.with_status(400))
}

/// `GET /api/rest/:table` & `GET /api/rest/:table/:id` (plus `/rest/...`)
pub async fn handle_rest_get(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    if let Some(unauth) = check_secret_auth(&req, &ctx.env) {
        return Ok(unauth);
    }

    let table_raw = ctx.param("table").map(String::as_str).unwrap_or("");
    if sanitize_identifier(table_raw).is_empty() {
        return Response::from_json(&json!({ "error": "Invalid table name" }))
            .map(|r| r.with_status(400));
    }
    let table = sanitize_keyword(table_raw);
    let id = ctx.param("id").map(|s| decode_uri_component(s));

    let url = req.url()?;
    let mut query = format!("SELECT * FROM {table}");
    let mut conditions: Vec<String> = Vec::new();
    let mut params: Vec<Value> = Vec::new();

    if let Some(record_id) = id {
        conditions.push("id = ?".to_string());
        params.push(Value::String(record_id));
    }

    let mut sort_by: Option<String> = None;
    let mut order = "ASC".to_string();
    let mut limit: Option<i64> = None;
    let mut offset: Option<i64> = None;
    let mut user_id_filter: Option<String> = None;

    for (k, v) in url.query_pairs() {
        match k.as_ref() {
            "sort_by" => sort_by = Some(v.into_owned()),
            "order" => {
                if v.eq_ignore_ascii_case("DESC") {
                    order = "DESC".to_string();
                }
            }
            "limit" => limit = v.parse::<i64>().ok(),
            "offset" => offset = v.parse::<i64>().ok(),
            "userId" | "user_id" => user_id_filter = Some(v.into_owned()),
            other => {
                let col = sanitize_identifier(other);
                if !col.is_empty() {
                    conditions.push(format!("{col} = ?"));
                    params.push(Value::String(v.into_owned()));
                }
            }
        }
    }

    if let Some(uid) = user_id_filter {
        if table_raw == "plays" {
            conditions.push("user_id = ?".to_string());
            params.push(Value::String(uid));
        }
    }

    if !conditions.is_empty() {
        query.push_str(&format!(" WHERE {}", conditions.join(" AND ")));
    }

    if let Some(sb) = sort_by {
        let col = sanitize_identifier(&sb);
        if !col.is_empty() {
            query.push_str(&format!(" ORDER BY {col} {order}"));
        }
    }

    if let Some(lim) = limit {
        query.push_str(" LIMIT ?");
        params.push(json!(lim));
        if let Some(off) = offset {
            query.push_str(" OFFSET ?");
            params.push(json!(off));
        }
    }

    let db = ctx.env.d1("DB")?;
    let res = prepare_stmt(&db, &query, &params)?.all().await?;
    Response::from_json(&d1_result_to_json(res))
}

/// `POST /api/rest/:table` & `POST /rest/:table`
pub async fn handle_rest_post(mut req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    if let Some(unauth) = check_secret_auth(&req, &ctx.env) {
        return Ok(unauth);
    }

    let table_raw = ctx.param("table").map(String::as_str).unwrap_or("");
    let table = sanitize_keyword(table_raw);
    let data: Value = req.json().await.unwrap_or(Value::Null);

    let Some(obj) = data.as_object() else {
        return Response::from_json(&json!({ "error": "Invalid data format" }))
            .map(|r| r.with_status(400));
    };

    let mut columns = Vec::new();
    let mut params = Vec::new();
    for (k, v) in obj {
        let col = sanitize_identifier(k);
        if !col.is_empty() {
            columns.push(col);
            params.push(v.clone());
        }
    }

    if columns.is_empty() {
        return Response::from_json(&json!({ "error": "No valid columns provided" }))
            .map(|r| r.with_status(400));
    }

    let placeholders = vec!["?"; columns.len()].join(", ");
    let query = format!(
        "INSERT INTO {table} ({}) VALUES ({placeholders})",
        columns.join(", ")
    );

    let db = ctx.env.d1("DB")?;
    let result = prepare_stmt(&db, &query, &params)?.run().await?;
    let meta = result.meta().ok().flatten().map(d1_meta_to_json);

    Response::from_json(&json!({
        "message": "Resource created successfully",
        "data": data,
        "meta": meta
    }))
    .map(|r| r.with_status(201))
}

/// `PUT` / `PATCH` `/api/rest/:table/:id` & `/rest/:table/:id`
pub async fn handle_rest_update(
    mut req: Request,
    ctx: RouteContext<()>,
) -> worker::Result<Response> {
    if let Some(unauth) = check_secret_auth(&req, &ctx.env) {
        return Ok(unauth);
    }

    let table_raw = ctx.param("table").map(String::as_str).unwrap_or("");
    let table = sanitize_keyword(table_raw);
    let Some(id_raw) = ctx.param("id") else {
        return Response::from_json(&json!({ "error": "Record ID required" }))
            .map(|r| r.with_status(400));
    };
    let id = decode_uri_component(id_raw);

    let data: Value = req.json().await.unwrap_or(Value::Null);
    let Some(obj) = data.as_object() else {
        return Response::from_json(&json!({ "error": "Invalid data format" }))
            .map(|r| r.with_status(400));
    };

    let mut set_clauses = Vec::new();
    let mut params = Vec::new();
    for (k, v) in obj {
        let col = sanitize_identifier(k);
        if !col.is_empty() {
            set_clauses.push(format!("{col} = ?"));
            params.push(v.clone());
        }
    }

    if set_clauses.is_empty() {
        return Response::from_json(&json!({ "error": "No valid columns to update" }))
            .map(|r| r.with_status(400));
    }

    params.push(Value::String(id));
    let query = format!("UPDATE {table} SET {} WHERE id = ?", set_clauses.join(", "));

    let db = ctx.env.d1("DB")?;
    let result = prepare_stmt(&db, &query, &params)?.run().await?;
    let meta = result.meta().ok().flatten().map(d1_meta_to_json);

    Response::from_json(&json!({
        "message": "Resource updated successfully",
        "data": data,
        "meta": meta
    }))
}

/// `DELETE /api/rest/:table/:id` & `DELETE /rest/:table/:id`
pub async fn handle_rest_delete(req: Request, ctx: RouteContext<()>) -> worker::Result<Response> {
    if let Some(unauth) = check_secret_auth(&req, &ctx.env) {
        return Ok(unauth);
    }

    let table_raw = ctx.param("table").map(String::as_str).unwrap_or("");
    let table = sanitize_keyword(table_raw);
    let Some(id_raw) = ctx.param("id") else {
        return Response::from_json(&json!({ "error": "Record ID required" }))
            .map(|r| r.with_status(400));
    };
    let id = decode_uri_component(id_raw);

    let db = ctx.env.d1("DB")?;
    let query = format!("DELETE FROM {table} WHERE id = ?");
    let result = prepare_stmt(&db, &query, &[Value::String(id)])?.run().await?;
    let meta = result.meta().ok().flatten().map(d1_meta_to_json);

    Response::from_json(&json!({
        "message": "Resource deleted successfully",
        "meta": meta
    }))
}

pub fn decode_uri_component(s: &str) -> String {
    url::form_urlencoded::parse(s.as_bytes())
        .next()
        .map(|(k, v)| {
            if v.is_empty() {
                k.into_owned()
            } else {
                format!("{k}={v}")
            }
        })
        .unwrap_or_else(|| s.to_string())
}
