pub mod anomaly_rediscovery;
pub mod artist_similarity;
pub mod genre_migration;
pub mod kmeans;
pub mod markov;
pub mod obsession_lifecycle;
pub mod personality_profiler;
pub mod skip_classifier;
pub mod sound_capsule;
pub mod taste_drift;
pub mod taste_evolution;

pub use anomaly_rediscovery::run_rediscovery;
pub use artist_similarity::run_artist_similarity;
pub use genre_migration::run_genre_migration;
pub use kmeans::{run_context_clustering, run_context_clustering_with_tz};
pub use markov::build_transition_matrix;
pub use obsession_lifecycle::run_obsession_lifecycle;
pub use personality_profiler::{run_profiling, run_profiling_with_tz};
pub use skip_classifier::{run_skip_classification, run_skip_classification_with_tz};
pub use sound_capsule::run_sound_capsule;
pub use taste_drift::run_taste_drift;
pub use taste_evolution::run_taste_evolution;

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
        "kmeans" | "context-clusterer" => {
            let k = params
                .get("k")
                .and_then(|v| v.as_u64())
                .map(|v| v as usize)
                .filter(|&v| v > 0)
                .unwrap_or(4);
            let res = run_context_clustering_with_tz(plays, date_range, k, tz_offset);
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
        "similarity" | "artist-similarity" => {
            let res = run_artist_similarity(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "drift" | "taste-drift" => {
            let res = run_taste_drift(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "obsession" | "obsession-lifecycle" => {
            let res = run_obsession_lifecycle(plays, date_range, now_ms);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "anomaly" | "anomaly-rediscovery" => {
            let res = run_rediscovery(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "migration" | "genre-migration" => {
            let res = run_genre_migration(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "personality" | "personality-profiler" => {
            let res = run_profiling_with_tz(plays, date_range, tz_offset);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        // Legacy compatibility aliases retained for existing API callers
        "taste" | "taste-evolution" => {
            let res = run_taste_evolution(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "capsule" | "sound-capsule" => {
            let target_period = params
                .get("targetPeriod")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty());
            let res = run_sound_capsule(plays, date_range, target_period);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        _ => Err(format!("Unknown ML model: {model}")),
    }
}
