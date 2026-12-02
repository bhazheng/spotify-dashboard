use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum TimestampValue {
    Millis(i64),
    Iso(String),
}

impl TimestampValue {
    pub fn as_millis(&self) -> Option<i64> {
        match self {
            TimestampValue::Millis(ms) => Some(*ms),
            TimestampValue::Iso(s) => {
                if let Ok(n) = s.trim().parse::<i64>() {
                    return Some(n);
                }
                parse_iso8601_millis(s)
            }
        }
    }
}

/// Minimal dependency-free ISO-8601 UTC/offset timestamp parser -> epoch milliseconds.
pub fn parse_iso8601_millis(input: &str) -> Option<i64> {
    let s = input.trim();
    if s.len() < 10 {
        return None;
    }
    let bytes = s.as_bytes();
    let year: i64 = s.get(0..4)?.parse().ok()?;
    if bytes.get(4).copied()? != b'-' {
        return None;
    }
    let month: i64 = s.get(5..7)?.parse().ok()?;
    if bytes.get(7).copied()? != b'-' {
        return None;
    }
    let day: i64 = s.get(8..10)?.parse().ok()?;

    let mut hour: i64 = 0;
    let mut minute: i64 = 0;
    let mut second: i64 = 0;
    let mut millis: i64 = 0;

    if s.len() >= 19 && (bytes[10] == b'T' || bytes[10] == b't' || bytes[10] == b' ') {
        hour = s.get(11..13)?.parse().ok()?;
        minute = s.get(14..16)?.parse().ok()?;
        second = s.get(17..19)?.parse().ok()?;
        if s.len() > 19 && bytes[19] == b'.' {
            let frac_end = s[20..]
                .find(|c: char| !c.is_ascii_digit())
                .map(|i| 20 + i)
                .unwrap_or(s.len());
            let frac_str = &s[20..frac_end];
            if !frac_str.is_empty() {
                let mut padded = frac_str.chars().take(3).collect::<String>();
                while padded.len() < 3 {
                    padded.push('0');
                }
                millis = padded.parse().ok().unwrap_or(0);
            }
        }
    }

    let days = days_from_civil(year, month, day);
    let secs = days * 86_400 + hour * 3_600 + minute * 60 + second;
    Some(secs * 1000 + millis)
}

/// Howard Hinnant's civil-from-days algorithm (days since 1970-01-01 -> (year, month, day)).
pub fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = y + if m <= 2 { 1 } else { 0 };
    (y, m as u32, d as u32)
}

/// Howard Hinnant's days-from-civil algorithm ((year, month, day) -> days since 1970-01-01).
pub fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = y - if m <= 2 { 1 } else { 0 };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// Format epoch milliseconds as ISO-8601 UTC string `YYYY-MM-DDTHH:MM:SS.mmmZ`.
pub fn format_iso_utc(ms: i64) -> String {
    let secs = ms.div_euclid(1000);
    let millis = ms.rem_euclid(1000);
    let days = secs.div_euclid(86_400);
    let sod = secs.rem_euclid(86_400);
    let hour = sod / 3_600;
    let min = (sod % 3_600) / 60;
    let sec = sod % 60;
    let (year, month, day) = civil_from_days(days);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        year, month, day, hour, min, sec, millis
    )
}

/// Format epoch milliseconds as `YYYY-MM-DD` UTC.
pub fn format_date_utc(ms: i64) -> String {
    let days = ms.div_euclid(86_400_000);
    let (year, month, day) = civil_from_days(days);
    format!("{:04}-{:02}-{:02}", year, month, day)
}

/// Day of week (0 = Sunday .. 6 = Saturday) for epoch days (1970-01-01 was Thursday = 4).
pub fn day_of_week_from_days(days: i64) -> usize {
    ((days + 4).rem_euclid(7)) as usize
}

/// Current epoch milliseconds (WASM uses `js_sys::Date::now()`, native tests use `SystemTime`).
pub fn current_time_ms() -> i64 {
    #[cfg(target_arch = "wasm32")]
    {
        js_sys::Date::now() as i64
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlayLog {
    pub ts: TimestampValue,
    pub ms_played: i64,
    pub master_metadata_album_artist_name: String,
    pub master_metadata_track_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub master_metadata_album_album_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason_start: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason_end: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub platform: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spotify_track_uri: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistSummary {
    pub name: String,
    pub plays: i64,
    pub ms: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub genres: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub followers: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub popularity: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spotify_uri: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackSummary {
    pub name: String,
    pub artist: String,
    pub plays: i64,
    pub ms: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uri: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_preview_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumSummary {
    pub name: String,
    pub artist: String,
    pub plays: i64,
    pub ms: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub top_track: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub top_track_plays: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DateRangeFilter {
    pub start: i64,
    pub end: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientTimezoneInfo {
    pub offset_minutes: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_zone: Option<String>,
}

/// Request-scoped user identity resolved by auth middleware.
#[derive(Debug, Clone)]
pub struct RequestIdentity {
    pub user_id: String,
    pub access_token: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_civil_roundtrip_and_formatting() {
        // 2024-02-29T12:34:56.789Z
        let ms = parse_iso8601_millis("2024-02-29T12:34:56.789Z").unwrap();
        assert_eq!(format_iso_utc(ms), "2024-02-29T12:34:56.789Z");
        assert_eq!(format_date_utc(ms), "2024-02-29");
    }

    #[test]
    fn test_play_log_deserialization_variants() {
        let json_num = r#"{
            "ts": 1700000000000,
            "ms_played": 210000,
            "master_metadata_album_artist_name": "Arctic Monkeys",
            "master_metadata_track_name": "505"
        }"#;
        let play: PlayLog = serde_json::from_str(json_num).unwrap();
        assert_eq!(play.ts.as_millis(), Some(1_700_000_000_000));

        let json_iso = r#"{
            "ts": "2023-11-14T22:13:20.000Z",
            "ms_played": 210000,
            "master_metadata_album_artist_name": "Arctic Monkeys",
            "master_metadata_track_name": "505"
        }"#;
        let play2: PlayLog = serde_json::from_str(json_iso).unwrap();
        assert_eq!(play2.ts.as_millis(), Some(1_700_000_000_000));
    }
}
