use serde::{Deserialize, Deserializer, Serialize};

use crate::time::parse_timestamp_str;

fn deserialize_ts_ms<'de, D>(deserializer: D) -> Result<i64, D::Error>
where
    D: Deserializer<'de>,
{
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum TsVal {
        Int(i64),
        Float(f64),
        Str(String),
        Null,
    }

    match TsVal::deserialize(deserializer)? {
        TsVal::Int(v) => Ok(v),
        TsVal::Float(v) => Ok(if v.is_finite() { v as i64 } else { 0 }),
        TsVal::Str(s) => Ok(parse_timestamp_str(&s).unwrap_or(0)),
        TsVal::Null => Ok(0),
    }
}

fn deserialize_i64_lenient<'de, D>(deserializer: D) -> Result<i64, D::Error>
where
    D: Deserializer<'de>,
{
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum NumVal {
        Int(i64),
        Float(f64),
        Str(String),
        Null,
    }

    match NumVal::deserialize(deserializer)? {
        NumVal::Int(v) => Ok(v),
        NumVal::Float(v) => Ok(if v.is_finite() { v as i64 } else { 0 }),
        NumVal::Str(s) => Ok(s.trim().parse::<i64>().unwrap_or(0)),
        NumVal::Null => Ok(0),
    }
}

fn deserialize_null_default<'de, D, T>(deserializer: D) -> Result<T, D::Error>
where
    T: Default + Deserialize<'de>,
    D: Deserializer<'de>,
{
    Ok(Option::deserialize(deserializer)?.unwrap_or_default())
}

/// Core play record matching `PlayLog` (`src/shared/types/vault.ts`) and D1 joined query rows.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlayRecord {
    #[serde(default, deserialize_with = "deserialize_ts_ms")]
    pub ts: i64,
    #[serde(default, deserialize_with = "deserialize_i64_lenient")]
    pub ms_played: i64,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub master_metadata_album_artist_name: String,
    #[serde(default, deserialize_with = "deserialize_null_default")]
    pub master_metadata_track_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub master_metadata_album_album_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason_start: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reason_end: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub platform: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spotify_track_uri: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DateRangeFilter {
    pub start: i64,
    pub end: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientTimezoneInfo {
    #[serde(default)]
    pub offset_minutes: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub time_zone: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumSummary {
    pub name: String,
    pub artist: String,
    pub plays: u64,
    pub ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub top_track: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub top_track_plays: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenreItem {
    pub name: String,
    pub plays: u64,
    pub hours: f64,
    pub percentage: u64,
    pub top_artists: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VelocityPoint {
    pub month: String,
    pub value: f64,
    pub plays: u64,
    pub ms: u64,
    pub top_track: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarDay {
    pub date_str: String,
    pub plays: u64,
    pub ms: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BusiestDay {
    pub date_str: String,
    pub plays: u64,
    pub hours: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarAnalytics {
    pub days_array: Vec<CalendarDay>,
    pub longest_streak: u64,
    pub busiest_day: Option<BusiestDay>,
    pub active_days_count: usize,
    pub total_days_count: usize,
    pub max_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DurationBin {
    pub name: String,
    pub count: u64,
    pub hours: f64,
    pub color: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackDurationSummary {
    pub name: String,
    pub artist: String,
    pub duration: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DurationSpectrumAnalytics {
    pub chart_data: Vec<DurationBin>,
    pub avg_duration_sec: u64,
    pub shortest_track: Option<TrackDurationSummary>,
    pub longest_track: Option<TrackDurationSummary>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionCategory {
    pub name: String,
    pub count: u64,
    pub hours: f64,
    pub color: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LongestMarathon {
    pub duration: String,
    pub date: String,
    pub track_count: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionsAnalytics {
    pub session_categories: Vec<SessionCategory>,
    pub total_sessions: u64,
    pub avg_session_mins: u64,
    pub longest_marathon: Option<LongestMarathon>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryTimelinePoint {
    pub month: String,
    pub new_plays: u64,
    pub repeat_plays: u64,
    pub discovery_rate: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryAnalytics {
    pub tracks_timeline: Vec<DiscoveryTimelinePoint>,
    pub artists_timeline: Vec<DiscoveryTimelinePoint>,
    pub overall_track_discovery_pct: u64,
    pub overall_artist_discovery_pct: u64,
    pub total_new_tracks: usize,
    pub total_new_artists: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldenHourRadarPoint {
    pub hour: String,
    pub full_hour: usize,
    pub plays: u64,
    pub ms: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldenHourInfo {
    pub hour_label: String,
    pub plays: u64,
    pub hours: f64,
    pub pct: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldenHourAnalytics {
    pub radar_data: Vec<GoldenHourRadarPoint>,
    pub golden_hour_info: Option<GoldenHourInfo>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorItem {
    pub name: String,
    pub value: u64,
    pub color: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorAnalytics {
    pub reason_data: Vec<BehaviorItem>,
    pub platform_data: Vec<BehaviorItem>,
    pub completion_rate: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TopGenresAnalytics {
    pub genres_list: Vec<GenreItem>,
    pub total_genres_mapped: usize,
    pub dominant_genre: Option<GenreItem>,
    pub total_plays: u64,
    pub total_hours: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultAnalyticsResult {
    pub velocity: Vec<VelocityPoint>,
    pub calendar: CalendarAnalytics,
    pub duration_spectrum: DurationSpectrumAnalytics,
    pub sessions: SessionsAnalytics,
    pub discovery: DiscoveryAnalytics,
    pub golden_hour: GoldenHourAnalytics,
    pub behavior: BehaviorAnalytics,
    pub top_albums: Vec<AlbumSummary>,
    pub top_genres: TopGenresAnalytics,
}

// ============================================================================
// ML Model Types (1:1 with src/server/ml/*.ts)
// ============================================================================

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchetypeDimension {
    pub name: String,
    pub left_label: String,
    pub right_label: String,
    pub score: u64,
    pub description: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicSignature {
    pub top_decade: String,
    pub loyalty_rate: u64,
    pub nocturnal_ratio: u64,
    pub skip_tolerance: u64,
    pub session_endurance_mins: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapsuleTrack {
    pub name: String,
    pub artist: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    pub plays: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uri: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SoundCapsule {
    pub period_label: String,
    pub era_description: String,
    pub vibe_theme: String,
    pub total_streams: u64,
    pub total_hours: f64,
    pub top_artists: Vec<String>,
    pub capsule_tracks: Vec<CapsuleTrack>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ArtifactStatus {
    BuriedTreasure,
    ColdTurkey,
    SuddenDrop,
    FadedAnthem,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Artifact {
    pub track_name: String,
    pub artist_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    pub peak_period: String,
    pub peak_plays: u64,
    pub recent_plays: u64,
    pub dropoff_pct: u64,
    pub total_plays: u64,
    pub total_hours: f64,
    pub uri: String,
    pub status: ArtifactStatus,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LifecycleStatus {
    Surging,
    Peak,
    Decaying,
    DormantLegend,
    Evergreen,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyPlayCount {
    pub month: String,
    pub plays: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackLifecycle {
    pub track_name: String,
    pub artist_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub uri: Option<String>,
    pub total_plays: u64,
    pub total_hours: f64,
    pub first_played: String,
    pub last_played: String,
    pub peak_month: String,
    pub peak_month_plays: u64,
    pub half_life_days: u64,
    pub decay_rate: u64,
    pub status: LifecycleStatus,
    pub monthly_timeline: Vec<MonthlyPlayCount>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovPrediction {
    pub track: String,
    pub artist: String,
    pub probability: u64,
    pub count: u64,
    pub confidence: String,
    pub fine_tuned_score: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album_image_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spotify_uri: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovRecommendation {
    pub seed_track: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seed_album_image_url: Option<String>,
    pub predictions: Vec<MarkovPrediction>,
    pub total_transitions_from_seed: u64,
    pub tuning_model: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovSequence {
    pub sequence: String,
    pub count: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovModelSummary {
    pub total_unique_tracks: usize,
    pub total_transitions: u64,
    pub matrix_density: f64,
    pub top_sequences: Vec<MarkovSequence>,
    pub tuning_status: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkovResult {
    pub summary: MarkovModelSummary,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recommendation: Option<MarkovRecommendation>,
    pub top_track_list: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FatigueRecommendation {
    pub artist: String,
    pub risk_level: String,
    pub skip_rate: u64,
    pub advice: String,
    pub fine_tuned_score: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedArtistStat {
    pub artist: String,
    pub skip_rate: u64,
    pub total_plays: u64,
    pub skipped_count: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletedArtistStat {
    pub artist: String,
    pub completion_rate: u64,
    pub total_plays: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeOfDayRisk {
    pub time_slot: String,
    pub skip_rate: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkipInsights {
    pub overall_skip_rate: u64,
    pub total_analyzed: usize,
    pub personalized_threshold: u64,
    pub tuning_model: String,
    pub fatigue_recommendations: Vec<FatigueRecommendation>,
    pub top_skipped_artists: Vec<SkippedArtistStat>,
    pub top_completed_artists: Vec<CompletedArtistStat>,
    pub time_of_day_risk: Vec<TimeOfDayRisk>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EraArtistShare {
    pub name: String,
    pub share: u64,
    pub plays: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EraMigrationNode {
    pub year: String,
    pub top_artists: Vec<EraArtistShare>,
    pub sound_dominance: String,
    pub diversity_index: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SampleArtist {
    pub name: String,
    pub count: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClusterCharacteristics {
    pub night_owl_score: u64,
    pub weekend_affinity: u64,
    pub desktop_ratio: u64,
    pub mobile_ratio: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextCluster {
    pub id: usize,
    pub name: String,
    pub description: String,
    pub icon: String,
    pub color: String,
    pub size: usize,
    pub percentage: u64,
    pub peak_hour: usize,
    pub top_platform: String,
    pub top_day: String,
    pub sample_artists: Vec<SampleArtist>,
    pub avg_session_minutes: u64,
    pub avg_duration_sec: u64,
    pub characteristics: ClusterCharacteristics,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HourlyDistPoint {
    pub hour: usize,
    pub label: String,
    pub count: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayDistPoint {
    pub day: String,
    pub count: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClusteringResult {
    pub total_analyzed: usize,
    pub clusters: Vec<ContextCluster>,
    pub hourly_distribution: Vec<HourlyDistPoint>,
    pub day_distribution: Vec<DayDistPoint>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GalaxyNode {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub node_type: String,
    pub year: String,
    pub plays: u64,
    pub hours: f64,
    pub x: i64,
    pub y: i64,
    pub radius: u64,
    pub color: String,
    pub connections: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TasteEvolutionResult {
    pub nodes: Vec<GalaxyNode>,
    pub year_eras: Vec<String>,
    pub total_artists_mapped: usize,
}

// ============================================================================
// New Real ML Models: Artist Similarity Graph (PPMI+Cosine) & Taste Drift (JSD)
// ============================================================================

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimilarityNode {
    pub id: String,
    pub name: String,
    pub plays: u64,
    pub hours: f64,
    pub cluster_id: usize,
    pub degree: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub top_neighbor: Option<String>,
    pub top_score: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimilarityEdge {
    pub source: String,
    pub target: String,
    pub similarity: f64,
    pub co_occurrences: u64,
    pub ppmi: f64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimilarityCommunity {
    pub id: usize,
    pub label: String,
    pub anchor_artist: String,
    pub artists: Vec<String>,
    pub cohesion_score: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistSimilarityResult {
    pub nodes: Vec<SimilarityNode>,
    pub edges: Vec<SimilarityEdge>,
    pub communities: Vec<SimilarityCommunity>,
    pub total_sessions_analyzed: usize,
    pub total_artists_evaluated: usize,
    pub algorithm: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriftArtistShift {
    pub name: String,
    pub prev_share: u64,
    pub curr_share: u64,
    pub delta: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriftPeriodPoint {
    pub period: String,
    pub plays: u64,
    pub drift_score: u64,
    pub entropy_score: u64,
    pub top_artist: String,
    pub is_pivot: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TastePivotPoint {
    pub period: String,
    pub previous_period: String,
    pub drift_score: u64,
    pub z_score: f64,
    pub exiting_artists: Vec<DriftArtistShift>,
    pub rising_artists: Vec<DriftArtistShift>,
    pub summary: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TasteDriftResult {
    pub periods: Vec<DriftPeriodPoint>,
    pub pivots: Vec<TastePivotPoint>,
    pub average_drift: u64,
    pub stability_score: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub most_volatile_period: Option<String>,
    pub algorithm: String,
}
