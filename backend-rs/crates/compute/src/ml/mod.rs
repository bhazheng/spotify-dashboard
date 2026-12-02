pub mod anomaly_rediscovery;
pub mod genre_migration;
pub mod kmeans;
pub mod markov;
pub mod obsession_lifecycle;
pub mod personality_profiler;
pub mod skip_classifier;
pub mod sound_capsule;
pub mod taste_evolution;

pub use anomaly_rediscovery::run_rediscovery;
pub use genre_migration::run_genre_migration;
pub use kmeans::run_context_clustering;
pub use markov::build_transition_matrix;
pub use obsession_lifecycle::run_obsession_lifecycle;
pub use personality_profiler::run_profiling;
pub use skip_classifier::run_skip_classification;
pub use sound_capsule::run_sound_capsule;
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

/// Dispatches an ML model computation by its `/api/vault/ml?model=...` identifier.
pub fn run_ml_model(
    model: &str,
    plays: &[PlayRecord],
    params: &serde_json::Value,
    now_ms: i64,
) -> Result<serde_json::Value, String> {
    let date_range = extract_date_range(params);
    let model_key = model.trim().to_ascii_lowercase();

    match model_key.as_str() {
        "kmeans" | "context-clusterer" => {
            let k = params
                .get("k")
                .and_then(|v| v.as_u64())
                .map(|v| v as usize)
                .filter(|&v| v > 0)
                .unwrap_or(4);
            let res = run_context_clustering(plays, date_range, k);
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
            let res = run_skip_classification(plays, date_range);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "taste" | "taste-evolution" => {
            let res = run_taste_evolution(plays, date_range);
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
            let res = run_profiling(plays, date_range);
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
