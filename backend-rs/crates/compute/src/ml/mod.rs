pub mod artist_similarity;
pub mod markov;
pub mod obsession_lifecycle;
pub mod skip_classifier;
pub mod taste_drift;

pub use artist_similarity::run_artist_similarity;
pub use markov::build_transition_matrix;
pub use obsession_lifecycle::run_obsession_lifecycle;
pub use skip_classifier::{run_skip_classification, run_skip_classification_with_tz};
pub use taste_drift::run_taste_drift;

use crate::types::{DateRangeFilter, PlayRecord};

fn extract_date_range(params: &serde_json::Value) -> Option<DateRangeFilter> {
    if let Some(dr) = params.get("dateRange") {
        if let Ok(parsed) = serde_json::from_value::<DateRangeFilter>(dr.clone()) {
            return Some(parsed);
        }
    }
    let start = params.get("start").and_then(|v| v.as_i64());
    let end = params.get("end").and_then(|v| v.as_i64());
    match (start, end) {
        (Some(s), Some(e)) => Some(DateRangeFilter { start: s, end: e }),
        _ => None,
    }
}

fn extract_tz_offset(params: &serde_json::Value) -> i32 {
    params
        .get("tzOffset")
        .or_else(|| params.get("tz_offset"))
        .and_then(|v| v.as_i64())
        .map(|v| v as i32)
        .unwrap_or(0)
}

/// Dispatches an ML model computation by its `/api/vault/ml?model=...` identifier.
pub fn run_ml_model(
    model: &str,
    plays: &[PlayRecord],
    params: &serde_json::Value,
    now_ms: i64,
) -> Result<serde_json::Value, String> {
    let date_range = extract_date_range(params);
    let tz_offset = extract_tz_offset(params);
    let model_key = model.trim().to_ascii_lowercase();

    match model_key.as_str() {
        "similarity" | "artist-similarity" => {
            let res = run_artist_similarity(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "drift" | "taste-drift" => {
            let res = run_taste_drift(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "markov" | "next-track" => {
            let seed_track = params
                .get("seedTrack")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty());
            let res = build_transition_matrix(plays, date_range, seed_track);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "skip" | "skip-classifier" => {
            let res = run_skip_classification_with_tz(plays, date_range, tz_offset);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "obsession" | "obsession-lifecycle" => {
            let res = run_obsession_lifecycle(plays, date_range, now_ms);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        _ => Err(format!("Unknown ML model: {model}")),
    }
}
