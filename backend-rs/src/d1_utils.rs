use serde::de::DeserializeOwned;
use serde_json::Value;
use wasm_bindgen::JsValue;
use worker::{D1Database, D1PreparedStatement, D1Result};

/// Converts a `serde_json::Value` parameter into a `JsValue` compatible with D1 `.bind(...)`.
pub fn json_to_d1_param(val: &Value) -> JsValue {
    match val {
        Value::Null => JsValue::NULL,
        Value::Bool(b) => JsValue::from_f64(if *b { 1.0 } else { 0.0 }),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                JsValue::from_f64(i as f64)
            } else if let Some(u) = n.as_u64() {
                JsValue::from_f64(u as f64)
            } else {
                JsValue::from_f64(n.as_f64().unwrap_or(0.0))
            }
        }
        Value::String(s) => JsValue::from_str(s),
        other => JsValue::from_str(&other.to_string()),
    }
}

/// Converts a slice of `serde_json::Value` into `Vec<JsValue>`.
pub fn json_params_to_d1(params: &[Value]) -> Vec<JsValue> {
    params.iter().map(json_to_d1_param).collect()
}

/// Sanitizes a SQL table or column identifier to `[a-zA-Z0-9_]`.
pub fn sanitize_identifier(identifier: &str) -> String {
    identifier
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_')
        .collect()
}

/// Wraps a sanitized SQL identifier in backticks for safe table names.
pub fn sanitize_keyword(identifier: &str) -> String {
    format!("`{}`", sanitize_identifier(identifier))
}

#[derive(Debug, Clone)]
pub struct SqlStatement {
    pub sql: String,
    pub params: Vec<Value>,
}

/// Builds multi-row `INSERT` statements respecting D1's 100-bind-variable ceiling (uses <= 90 vars/stmt).
pub fn build_multi_row_insert(
    table: &str,
    columns: &[&str],
    rows: &[Vec<Value>],
    on_conflict_clause: &str,
) -> Vec<SqlStatement> {
    if rows.is_empty() || columns.is_empty() {
        return Vec::new();
    }
    let col_count = columns.len();
    let max_rows_per_stmt = (90 / col_count).max(1);
    let mut statements = Vec::new();

    let single_row_placeholder = format!(
        "({})",
        std::iter::repeat("?")
            .take(col_count)
            .collect::<Vec<_>>()
            .join(", ")
    );
    let cols_joined = columns.join(", ");

    let insert_prefix = if on_conflict_clause.starts_with("OR ") {
        format!("INSERT {on_conflict_clause} INTO {table}")
    } else {
        format!("INSERT INTO {table}")
    };

    let conflict_suffix = if on_conflict_clause.starts_with("ON CONFLICT") {
        format!(" {on_conflict_clause}")
    } else {
        String::new()
    };

    for chunk in rows.chunks(max_rows_per_stmt) {
        let placeholders = std::iter::repeat(single_row_placeholder.as_str())
            .take(chunk.len())
            .collect::<Vec<_>>()
            .join(", ");

        let mut params = Vec::with_capacity(chunk.len() * col_count);
        for row in chunk {
            for c in 0..col_count {
                params.push(row.get(c).cloned().unwrap_or(Value::Null));
            }
        }

        let sql = format!("{insert_prefix} ({cols_joined}) VALUES {placeholders}{conflict_suffix}");
        statements.push(SqlStatement { sql, params });
    }

    statements
}

/// Prepares and executes a single D1 `all()` query returning deserialized rows.
pub async fn d1_query<T: DeserializeOwned>(
    db: &D1Database,
    sql: &str,
    params: &[Value],
) -> worker::Result<Vec<T>> {
    let stmt = prepare_stmt(db, sql, params)?;
    let res = stmt.all().await?;
    res.results::<T>()
}

/// Prepares and executes a single D1 statement (`run()`).
pub async fn d1_run(db: &D1Database, sql: &str, params: &[Value]) -> worker::Result<D1Result> {
    let stmt = prepare_stmt(db, sql, params)?;
    stmt.run().await
}

/// Executes statements in batches of at most `chunk_size` (<= 25 or 400) via `db.batch()`.
pub async fn d1_batch_execute(
    db: &D1Database,
    stmts: &[SqlStatement],
    chunk_size: usize,
) -> worker::Result<Vec<D1Result>> {
    if stmts.is_empty() {
        return Ok(Vec::new());
    }
    let chunk_size = chunk_size.max(1);
    let mut all_results = Vec::new();

    for chunk in stmts.chunks(chunk_size) {
        let mut prepared = Vec::with_capacity(chunk.len());
        for s in chunk {
            prepared.push(prepare_stmt(db, &s.sql, &s.params)?);
        }
        let mut res = db.batch(prepared).await?;
        all_results.append(&mut res);
    }

    Ok(all_results)
}

pub fn prepare_stmt(
    db: &D1Database,
    sql: &str,
    params: &[Value],
) -> worker::Result<D1PreparedStatement> {
    let stmt = db.prepare(sql);
    if params.is_empty() {
        Ok(stmt)
    } else {
        let js_params = json_params_to_d1(params);
        stmt.bind(&js_params)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn test_sanitize_identifier_strips_sql_injection() {
        assert_eq!(sanitize_identifier("artists; DROP TABLE plays;--"), "artistsDROPTABLEplays");
        assert_eq!(sanitize_keyword("user_tracks"), "`user_tracks`");
    }

    #[test]
    fn test_build_multi_row_insert_chunks_under_90_params() {
        // 8 columns -> max 11 rows per statement (88 params <= 90)
        let cols = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
        let row = vec![json!(1); 8];
        let rows = vec![row; 25];
        let stmts = build_multi_row_insert("plays", &cols, &rows, "OR IGNORE");
        assert_eq!(stmts.len(), 3); // 11 + 11 + 3
        assert_eq!(stmts[0].params.len(), 88);
        assert_eq!(stmts[1].params.len(), 88);
        assert_eq!(stmts[2].params.len(), 24);
        assert!(stmts[0].sql.starts_with("INSERT OR IGNORE INTO plays"));
    }
}
