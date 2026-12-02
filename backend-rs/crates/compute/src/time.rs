use chrono::{DateTime, Datelike, NaiveDate, NaiveDateTime, Timelike, Utc};

/// Milliseconds per day constant.
pub const MS_PER_DAY: i64 = 86_400_000;

/// Converts a UTC epoch timestamp (ms) plus timezone offset (ms) into a `DateTime<Utc>`
/// representing local wall-clock components in UTC fields.
#[inline]
pub fn offset_datetime(ts_ms: i64, offset_ms: i64) -> DateTime<Utc> {
    let adjusted = ts_ms.saturating_add(offset_ms);
    DateTime::from_timestamp_millis(adjusted)
        .unwrap_or_else(|| DateTime::<Utc>::from_timestamp(0, 0).expect("unix epoch valid"))
}

/// Converts a UTC epoch timestamp (ms) into a `DateTime<Utc>`.
#[inline]
pub fn utc_datetime(ts_ms: i64) -> DateTime<Utc> {
    DateTime::from_timestamp_millis(ts_ms)
        .unwrap_or_else(|| DateTime::<Utc>::from_timestamp(0, 0).expect("unix epoch valid"))
}

/// Formats `YYYY-MM` from a `DateTime<Utc>`.
#[inline]
pub fn format_ym(dt: &DateTime<Utc>) -> String {
    format!("{:04}-{:02}", dt.year(), dt.month())
}

/// Formats `YYYY-MM-DD` from a `DateTime<Utc>`.
#[inline]
pub fn format_ymd(dt: &DateTime<Utc>) -> String {
    format!("{:04}-{:02}-{:02}", dt.year(), dt.month(), dt.day())
}

/// Formats `YYYY` from a `DateTime<Utc>`.
#[inline]
pub fn format_year(dt: &DateTime<Utc>) -> String {
    format!("{:04}", dt.year())
}

/// Formats a `NaiveDate` as `YYYY-MM-DD`.
#[inline]
pub fn format_naive_ymd(d: NaiveDate) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), d.month(), d.day())
}

/// Parses a timestamp string that may be epoch milliseconds or an ISO-8601 / RFC3339 date.
pub fn parse_timestamp_str(raw: &str) -> Option<i64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(n) = trimmed.parse::<i64>() {
        return Some(n);
    }
    if let Ok(f) = trimmed.parse::<f64>() {
        if f.is_finite() {
            return Some(f as i64);
        }
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.timestamp_millis());
    }
    if let Ok(ndt) = NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%d %H:%M:%S") {
        return Some(ndt.and_utc().timestamp_millis());
    }
    if let Ok(ndt) = NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%dT%H:%M:%S") {
        return Some(ndt.and_utc().timestamp_millis());
    }
    if let Ok(nd) = NaiveDate::parse_from_str(trimmed, "%Y-%m-%d") {
        return nd
            .and_hms_opt(0, 0, 0)
            .map(|ndt| ndt.and_utc().timestamp_millis());
    }
    None
}

/// Rounds a floating-point number to 1 decimal place (matching JS `Number(v.toFixed(1))`).
#[inline]
pub fn round_1(val: f64) -> f64 {
    if !val.is_finite() {
        return 0.0;
    }
    (val * 10.0).round() / 10.0
}

/// Rounds a floating-point number to 4 decimal places (matching JS `Number(v.toFixed(4))`).
#[inline]
pub fn round_4(val: f64) -> f64 {
    if !val.is_finite() {
        return 0.0;
    }
    (val * 10_000.0).round() / 10_000.0
}

/// Extracts `(year, month, day, hour)` in UTC+offset.
#[inline]
pub fn offset_ymdh(ts_ms: i64, offset_ms: i64) -> (i32, u32, u32, u32) {
    let dt = offset_datetime(ts_ms, offset_ms);
    (dt.year(), dt.month(), dt.day(), dt.hour())
}
