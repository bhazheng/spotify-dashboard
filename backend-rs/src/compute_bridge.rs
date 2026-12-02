//! Bridge module decoupling the Worker HTTP layer from `spotify-vault-compute`.
//!
//! Another worker owns `backend-rs/crates/compute/` (`spotify-vault-compute`).
//! During integration, replace the stub bodies below with direct calls into
//! `spotify_vault_compute::*` while keeping the public types and function
//! signatures intact.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::types::{AlbumSummary, ClientTimezoneInfo, DateRangeFilter, PlayLog};

// ============================================================================
// VaultAnalyticsResult Types (matches src/server/services/analytics-service.ts)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct VelocityPoint {
    pub month: String,
    pub value: f64,
    pub plays: i64,
    pub ms: i64,
    pub top_track: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CalendarDay {
    pub date_str: String,
    pub plays: i64,
    pub ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BusiestDay {
    pub date_str: String,
    pub plays: i64,
    pub hours: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CalendarAnalytics {
    pub days_array: Vec<CalendarDay>,
    pub longest_streak: i64,
    pub busiest_day: Option<BusiestDay>,
    pub active_days_count: i64,
    pub total_days_count: i64,
    pub max_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DurationBin {
    pub name: String,
    pub count: i64,
    pub hours: f64,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackDurationExtremum {
    pub name: String,
    pub artist: String,
    pub duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DurationSpectrum {
    pub chart_data: Vec<DurationBin>,
    pub avg_duration_sec: i64,
    pub shortest_track: Option<TrackDurationExtremum>,
    pub longest_track: Option<TrackDurationExtremum>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionCategory {
    pub name: String,
    pub count: i64,
    pub hours: f64,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarathonRecord {
    pub duration: String,
    pub date: String,
    pub track_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SessionAnalytics {
    pub session_categories: Vec<SessionCategory>,
    pub total_sessions: i64,
    pub avg_session_mins: i64,
    pub longest_marathon: Option<MarathonRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryPoint {
    pub month: String,
    pub new_plays: i64,
    pub repeat_plays: i64,
    pub discovery_rate: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryAnalytics {
    pub tracks_timeline: Vec<DiscoveryPoint>,
    pub artists_timeline: Vec<DiscoveryPoint>,
    pub overall_track_discovery_pct: i64,
    pub overall_artist_discovery_pct: i64,
    pub total_new_tracks: i64,
    pub total_new_artists: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldenHourPoint {
    pub hour: String,
    pub full_hour: i32,
    pub plays: i64,
    pub ms: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldenHourInfo {
    pub hour_label: String,
    pub plays: i64,
    pub hours: f64,
    pub pct: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GoldenHourAnalytics {
    pub radar_data: Vec<GoldenHourPoint>,
    pub golden_hour_info: Option<GoldenHourInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NameValueColor {
    pub name: String,
    pub value: i64,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorAnalytics {
    pub reason_data: Vec<NameValueColor>,
    pub platform_data: Vec<NameValueColor>,
    pub completion_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenreItem {
    pub name: String,
    pub plays: i64,
    pub hours: f64,
    pub percentage: i64,
    pub top_artists: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TopGenresAnalytics {
    pub genres_list: Vec<GenreItem>,
    pub total_genres_mapped: i64,
    pub dominant_genre: Option<GenreItem>,
    pub total_plays: i64,
    pub total_hours: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct VaultAnalyticsResult {
    pub velocity: Vec<VelocityPoint>,
    pub calendar: CalendarAnalytics,
    pub duration_spectrum: DurationSpectrum,
    pub sessions: SessionAnalytics,
    pub discovery: DiscoveryAnalytics,
    pub golden_hour: GoldenHourAnalytics,
    pub behavior: BehaviorAnalytics,
    pub top_albums: Vec<AlbumSummary>,
    pub top_genres: TopGenresAnalytics,
}

// ============================================================================
// 9 ML Model Types (matching src/server/ml/*.ts)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MlParams {
    pub k: Option<usize>,
    pub seed_track: Option<String>,
    pub target_period: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClusterArtistSample {
    pub name: String,
    pub count: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClusterCharacteristics {
    pub night_owl_score: f64,
    pub weekend_affinity: f64,
    pub desktop_ratio: f64,
    pub mobile_ratio: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextCluster {
    pub id: usize,
    pub name: String,
    pub description: String,
    pub icon: String,
    pub color: String,
    pub size: usize,
    pub percentage: f64,
    pub peak_hour: i32,
    pub top_platform: String,
    pub top_day: String,
    pub sample_artists: Vec<ClusterArtistSample>,
    pub avg_session_minutes: f64,
    pub avg_duration_sec: f64,
    pub characteristics: ClusterCharacteristics,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HourDistPoint {
    pub hour: i32,
    pub label: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayDistPoint {
    pub day: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ClusteringResult {
    pub total_analyzed: usize,
    pub clusters: Vec<ContextCluster>,
    pub hourly_distribution: Vec<HourDistPoint>,
    pub day_distribution: Vec<DayDistPoint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovPrediction {
    pub track: String,
    pub artist: String,
    pub probability: f64,
    pub count: usize,
    pub confidence: String,
    pub fine_tuned_score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spotify_uri: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovRecommendation {
    pub seed_track: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub seed_album_image_url: Option<String>,
    pub predictions: Vec<MarkovPrediction>,
    pub total_transitions_from_seed: usize,
    pub tuning_model: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkipFatigueRecommendation {
    pub artist: String,
    pub risk_level: String,
    pub skip_rate: f64,
    pub advice: String,
    pub fine_tuned_score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedArtistStat {
    pub artist: String,
    pub skip_rate: f64,
    pub total_plays: usize,
    pub skipped_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletedArtistStat {
    pub artist: String,
    pub completion_rate: f64,
    pub total_plays: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeOfDaySkipRisk {
    pub time_slot: String,
    pub skip_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkipInsights {
    pub overall_skip_rate: f64,
    pub total_analyzed: usize,
    pub personalized_threshold: f64,
    pub tuning_model: String,
    pub fatigue_recommendations: Vec<SkipFatigueRecommendation>,
    pub top_skipped_artists: Vec<SkippedArtistStat>,
    pub top_completed_artists: Vec<CompletedArtistStat>,
    pub time_of_day_risk: Vec<TimeOfDaySkipRisk>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GalaxyNode {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub node_type: String,
    pub year: String,
    pub plays: usize,
    pub hours: f64,
    pub x: f64,
    pub y: f64,
    pub radius: f64,
    pub color: String,
    pub connections: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TasteEvolutionResult {
    pub nodes: Vec<GalaxyNode>,
    pub year_eras: Vec<String>,
    pub total_artists_mapped: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyPlayCount {
    pub month: String,
    pub plays: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackLifecycle {
    pub track_name: String,
    pub artist_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uri: Option<String>,
    pub total_plays: usize,
    pub total_hours: f64,
    pub first_played: String,
    pub last_played: String,
    pub peak_month: String,
    pub peak_month_plays: usize,
    pub half_life_days: f64,
    pub decay_rate: f64,
    pub status: String,
    pub monthly_timeline: Vec<MonthlyPlayCount>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Artifact {
    pub track_name: String,
    pub artist_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    pub peak_period: String,
    pub peak_plays: usize,
    pub recent_plays: usize,
    pub dropoff_pct: f64,
    pub total_plays: usize,
    pub total_hours: f64,
    pub uri: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EraArtistShare {
    pub name: String,
    pub share: f64,
    pub plays: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EraMigrationNode {
    pub year: String,
    pub top_artists: Vec<EraArtistShare>,
    pub sound_dominance: String,
    pub diversity_index: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchetypeDimension {
    pub name: String,
    pub left_label: String,
    pub right_label: String,
    pub score: f64,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MusicSignature {
    pub top_decade: String,
    pub loyalty_rate: f64,
    pub nocturnal_ratio: f64,
    pub skip_tolerance: f64,
    pub session_endurance_mins: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PersonalityProfile {
    pub archetype_title: String,
    pub archetype_badge: String,
    pub tagline: String,
    pub summary: String,
    pub dominant_traits: Vec<String>,
    pub dimensions: Vec<ArchetypeDimension>,
    pub music_signature: MusicSignature,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapsuleTrack {
    pub name: String,
    pub artist: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    pub plays: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uri: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SoundCapsule {
    pub period_label: String,
    pub era_description: String,
    pub vibe_theme: String,
    pub total_streams: usize,
    pub total_hours: f64,
    pub top_artists: Vec<String>,
    pub capsule_tracks: Vec<CapsuleTrack>,
}

// ============================================================================
// Bridge Entry Points (Stubbed pending `spotify-vault-compute` crate integration)
// ============================================================================

pub const ML_MODEL_NAMES: [&str; 9] = [
    "kmeans",
    "markov",
    "skip",
    "taste",
    "obsession",
    "anomaly",
    "migration",
    "personality",
    "capsule",
];

pub fn compute_analytics(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
    _timezone: Option<&ClientTimezoneInfo>,
) -> VaultAnalyticsResult {
    VaultAnalyticsResult::default()
}

pub fn extract_chart_metric(analytics: &VaultAnalyticsResult, chart: Option<&str>) -> Value {
    match chart.map(|c| c.to_ascii_lowercase()).as_deref() {
        Some("velocity") => serde_json::to_value(&analytics.velocity).unwrap_or(Value::Null),
        Some("calendar") => serde_json::to_value(&analytics.calendar).unwrap_or(Value::Null),
        Some("duration") | Some("duration-spectrum") => {
            serde_json::to_value(&analytics.duration_spectrum).unwrap_or(Value::Null)
        }
        Some("sessions") => serde_json::to_value(&analytics.sessions).unwrap_or(Value::Null),
        Some("discovery") => serde_json::to_value(&analytics.discovery).unwrap_or(Value::Null),
        Some("golden-hour") | Some("goldenhour") => {
            serde_json::to_value(&analytics.golden_hour).unwrap_or(Value::Null)
        }
        Some("behavior") => serde_json::to_value(&analytics.behavior).unwrap_or(Value::Null),
        Some("albums") | Some("top-albums") => {
            serde_json::to_value(&analytics.top_albums).unwrap_or(Value::Null)
        }
        Some("genres") | Some("top-genres") => {
            serde_json::to_value(&analytics.top_genres).unwrap_or(Value::Null)
        }
        _ => serde_json::to_value(analytics).unwrap_or(Value::Null),
    }
}

pub fn run_kmeans(
    plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
    _k: usize,
) -> ClusteringResult {
    ClusteringResult {
        total_analyzed: plays.len(),
        ..Default::default()
    }
}

pub fn run_markov(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
    seed_track: Option<&str>,
) -> MarkovRecommendation {
    MarkovRecommendation {
        seed_track: seed_track.unwrap_or_default().to_string(),
        seed_album_image_url: None,
        predictions: Vec::new(),
        total_transitions_from_seed: 0,
        tuning_model: "COLD_START_BASE_PRIOR".to_string(),
    }
}

pub fn run_skip_classifier(
    plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
) -> SkipInsights {
    SkipInsights {
        overall_skip_rate: 0.0,
        total_analyzed: plays.len(),
        personalized_threshold: 0.3,
        tuning_model: "GLOBAL_BASE_BASELINE".to_string(),
        fatigue_recommendations: Vec::new(),
        top_skipped_artists: Vec::new(),
        top_completed_artists: Vec::new(),
        time_of_day_risk: Vec::new(),
    }
}

pub fn run_taste_evolution(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
) -> TasteEvolutionResult {
    TasteEvolutionResult::default()
}

pub fn run_obsession_lifecycle(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
) -> Vec<TrackLifecycle> {
    Vec::new()
}

pub fn run_anomaly_rediscovery(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
) -> Vec<Artifact> {
    Vec::new()
}

pub fn run_genre_migration(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
) -> Vec<EraMigrationNode> {
    Vec::new()
}

pub fn run_personality_profiler(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
) -> PersonalityProfile {
    PersonalityProfile {
        archetype_title: "Eclectic Explorer".to_string(),
        archetype_badge: "EXPLORER".to_string(),
        tagline: "Pending compute crate integration".to_string(),
        summary: "Stub response from compute_bridge; attach spotify-vault-compute for full profiling."
            .to_string(),
        ..Default::default()
    }
}

pub fn run_sound_capsule(
    _plays: &[PlayLog],
    _date_range: Option<&DateRangeFilter>,
    target_period: Option<&str>,
) -> SoundCapsule {
    SoundCapsule {
        period_label: target_period.unwrap_or("All Time").to_string(),
        ..Default::default()
    }
}

pub fn run_ml_model(
    model: &str,
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
    params: Option<&MlParams>,
) -> Result<Value, String> {
    let res = match model {
        "kmeans" => {
            let k = params.and_then(|p| p.k).unwrap_or(4);
            serde_json::to_value(run_kmeans(plays, date_range, k))
        }
        "markov" => {
            let seed = params.and_then(|p| p.seed_track.as_deref());
            serde_json::to_value(run_markov(plays, date_range, seed))
        }
        "skip" => serde_json::to_value(run_skip_classifier(plays, date_range)),
        "taste" => serde_json::to_value(run_taste_evolution(plays, date_range)),
        "obsession" => serde_json::to_value(run_obsession_lifecycle(plays, date_range)),
        "anomaly" => serde_json::to_value(run_anomaly_rediscovery(plays, date_range)),
        "migration" => serde_json::to_value(run_genre_migration(plays, date_range)),
        "personality" => serde_json::to_value(run_personality_profiler(plays, date_range)),
        "capsule" => {
            let period = params.and_then(|p| p.target_period.as_deref());
            serde_json::to_value(run_sound_capsule(plays, date_range, period))
        }
        _ => return Err(format!("Unknown ML model: {model}")),
    };
    res.map_err(|e| format!("Failed to serialize ML output for {model}: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_all_9_ml_models_dispatch() {
        for model in ML_MODEL_NAMES {
            let out = run_ml_model(model, &[], None, None);
            assert!(out.is_ok(), "Model {model} failed: {:?}", out.err());
        }
        assert!(run_ml_model("nonexistent", &[], None, None).is_err());
    }

    #[test]
    fn test_extract_chart_metric_keys() {
        let analytics = VaultAnalyticsResult::default();
        assert!(extract_chart_metric(&analytics, Some("velocity")).is_array());
        assert!(extract_chart_metric(&analytics, Some("calendar")).get("daysArray").is_some());
        assert!(extract_chart_metric(&analytics, Some("duration-spectrum")).get("chartData").is_some());
        assert!(extract_chart_metric(&analytics, Some("goldenHour")).get("radarData").is_some());
        assert!(extract_chart_metric(&analytics, None).get("topGenres").is_some());
    }
}
