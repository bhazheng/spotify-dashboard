//! Bridge module connecting the Worker HTTP layer to `spotify-vault-compute`.
//!
//! Converts `backend-rs`'s D1 `PlayLog` records into `spotify_vault_compute::PlayRecord`
//! and delegates analytics + all 9 ML models directly to `spotify_vault_compute::*`.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::types::{current_time_ms, ClientTimezoneInfo, DateRangeFilter, PlayLog};

pub use spotify_vault_compute::{
    AlbumSummary, ArchetypeDimension, Artifact, ArtifactStatus, ArtistSimilarityResult,
    BehaviorAnalytics, BehaviorItem, BusiestDay, CalendarAnalytics, CalendarDay, CapsuleTrack,
    ClusterCharacteristics, ClusteringResult, CompletedArtistStat, ContextCluster, DayDistPoint,
    DiscoveryAnalytics, DiscoveryTimelinePoint, DriftArtistShift, DriftPeriodPoint, DurationBin,
    DurationSpectrumAnalytics, EraArtistShare, EraMigrationNode, FatigueRecommendation, GalaxyNode,
    GenreItem, GoldenHourAnalytics, GoldenHourInfo, GoldenHourRadarPoint, HourlyDistPoint,
    LifecycleStatus, LongestMarathon, MarkovModelSummary, MarkovPrediction, MarkovRecommendation,
    MarkovResult, MarkovSequence, MonthlyPlayCount, MusicSignature, PersonalityProfile, PlayRecord,
    SampleArtist, SessionCategory, SessionsAnalytics, SimilarityCommunity, SimilarityEdge,
    SimilarityNode, SkipInsights, SkippedArtistStat, SoundCapsule, TasteDriftResult,
    TasteEvolutionResult, TastePivotPoint, TimeOfDayRisk, TopGenresAnalytics, TrackDurationSummary,
    TrackLifecycle, VaultAnalyticsResult, VelocityPoint,
};

// Backwards-compatible type aliases for earlier stub names
pub type TrackDurationExtremum = TrackDurationSummary;
pub type DurationSpectrum = DurationSpectrumAnalytics;
pub type MarathonRecord = LongestMarathon;
pub type SessionAnalytics = SessionsAnalytics;
pub type DiscoveryPoint = DiscoveryTimelinePoint;
pub type GoldenHourPoint = GoldenHourRadarPoint;
pub type NameValueColor = BehaviorItem;
pub type SkipFatigueRecommendation = FatigueRecommendation;
pub type HourDistPoint = HourlyDistPoint;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MlParams {
    pub k: Option<usize>,
    pub seed_track: Option<String>,
    pub target_period: Option<String>,
    pub tz_offset: Option<i32>,
}

pub const ML_MODEL_NAMES: [&str; 9] = [
    "personality",
    "anomaly",
    "obsession",
    "markov",
    "skip",
    "migration",
    "kmeans",
    "similarity",
    "drift",
];

/// Converts a Worker `PlayLog` (from D1 or JSON ingest) into `spotify_vault_compute::PlayRecord`.
#[inline]
pub fn play_log_to_record(play: &PlayLog) -> PlayRecord {
    PlayRecord {
        ts: play.ts.as_millis().unwrap_or(0),
        ms_played: play.ms_played,
        master_metadata_album_artist_name: play.master_metadata_album_artist_name.clone(),
        master_metadata_track_name: play.master_metadata_track_name.clone(),
        master_metadata_album_album_name: play.master_metadata_album_album_name.clone(),
        album_image_url: play.album_image_url.clone(),
        reason_start: play.reason_start.clone(),
        reason_end: play.reason_end.clone(),
        platform: play.platform.clone(),
        spotify_track_uri: play.spotify_track_uri.clone(),
    }
}

/// Converts a slice of Worker `PlayLog` entries into `spotify_vault_compute::PlayRecord`s.
pub fn play_logs_to_records(plays: &[PlayLog]) -> Vec<PlayRecord> {
    plays.iter().map(play_log_to_record).collect()
}

#[inline]
fn to_compute_date_range(
    date_range: Option<&DateRangeFilter>,
) -> Option<spotify_vault_compute::DateRangeFilter> {
    date_range.map(|dr| spotify_vault_compute::DateRangeFilter {
        start: dr.start,
        end: dr.end,
    })
}

#[inline]
fn to_compute_timezone(
    timezone: Option<&ClientTimezoneInfo>,
) -> Option<spotify_vault_compute::ClientTimezoneInfo> {
    timezone.map(|tz| spotify_vault_compute::ClientTimezoneInfo {
        offset_minutes: tz.offset_minutes,
        time_zone: tz.time_zone.clone(),
    })
}

fn build_ml_params_value(
    date_range: Option<&DateRangeFilter>,
    params: Option<&MlParams>,
) -> Value {
    let mut map = Map::new();
    if let Some(dr) = date_range {
        if let Ok(val) = serde_json::to_value(spotify_vault_compute::DateRangeFilter {
            start: dr.start,
            end: dr.end,
        }) {
            map.insert("dateRange".to_string(), val);
        }
    }
    if let Some(p) = params {
        if let Some(k) = p.k {
            map.insert("k".to_string(), Value::from(k as u64));
        }
        if let Some(ref seed) = p.seed_track {
            map.insert("seedTrack".to_string(), Value::String(seed.clone()));
        }
        if let Some(ref period) = p.target_period {
            map.insert("targetPeriod".to_string(), Value::String(period.clone()));
        }
        if let Some(tz) = p.tz_offset {
            map.insert("tzOffset".to_string(), Value::from(tz));
        }
    }
    Value::Object(map)
}

pub fn compute_analytics(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
    timezone: Option<&ClientTimezoneInfo>,
) -> VaultAnalyticsResult {
    let records = play_logs_to_records(plays);
    let dr = to_compute_date_range(date_range);
    let tz = to_compute_timezone(timezone);
    spotify_vault_compute::compute_vault_analytics(&records, dr, tz.as_ref(), current_time_ms())
}

pub fn extract_chart_metric(analytics: &VaultAnalyticsResult, chart: Option<&str>) -> Value {
    spotify_vault_compute::extract_chart_metric(analytics, chart)
}

pub fn run_kmeans(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
    k: usize,
) -> ClusteringResult {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::kmeans::run_context_clustering(
        &records,
        to_compute_date_range(date_range),
        k,
    )
}

pub fn run_markov(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
    seed_track: Option<&str>,
) -> MarkovResult {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::markov::build_transition_matrix(
        &records,
        to_compute_date_range(date_range),
        seed_track,
    )
}

pub fn run_skip_classifier(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
) -> SkipInsights {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::skip_classifier::run_skip_classification(
        &records,
        to_compute_date_range(date_range),
    )
}

pub fn run_taste_evolution(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
) -> TasteEvolutionResult {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::taste_evolution::run_taste_evolution(
        &records,
        to_compute_date_range(date_range),
    )
}

pub fn run_obsession_lifecycle(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
) -> Vec<TrackLifecycle> {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::obsession_lifecycle::run_obsession_lifecycle(
        &records,
        to_compute_date_range(date_range),
        current_time_ms(),
    )
}

pub fn run_anomaly_rediscovery(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
) -> Vec<Artifact> {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::anomaly_rediscovery::run_rediscovery(
        &records,
        to_compute_date_range(date_range),
    )
}

pub fn run_genre_migration(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
) -> Vec<EraMigrationNode> {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::genre_migration::run_genre_migration(
        &records,
        to_compute_date_range(date_range),
    )
}

pub fn run_personality_profiler(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
) -> PersonalityProfile {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::personality_profiler::run_profiling(
        &records,
        to_compute_date_range(date_range),
    )
}

pub fn run_sound_capsule(
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
    target_period: Option<&str>,
) -> SoundCapsule {
    let records = play_logs_to_records(plays);
    spotify_vault_compute::sound_capsule::run_sound_capsule(
        &records,
        to_compute_date_range(date_range),
        target_period,
    )
}

pub fn run_ml_model(
    model: &str,
    plays: &[PlayLog],
    date_range: Option<&DateRangeFilter>,
    params: Option<&MlParams>,
) -> Result<Value, String> {
    let records = play_logs_to_records(plays);
    let params_val = build_ml_params_value(date_range, params);
    spotify_vault_compute::run_ml_model(model, &records, &params_val, current_time_ms())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{parse_iso8601_millis, TimestampValue};

    fn ts(iso: &str) -> i64 {
        parse_iso8601_millis(iso).expect("valid iso timestamp")
    }

    #[allow(clippy::too_many_arguments)]
    fn make_play_log(
        ts_ms: i64,
        ms_played: i64,
        artist: &str,
        track: &str,
        album: &str,
        reason_end: &str,
        platform: &str,
        uri: &str,
    ) -> PlayLog {
        PlayLog {
            ts: TimestampValue::Millis(ts_ms),
            ms_played,
            master_metadata_album_artist_name: artist.to_string(),
            master_metadata_track_name: track.to_string(),
            master_metadata_album_album_name: Some(album.to_string()),
            album_image_url: Some("https://example.com/cover.jpg".to_string()),
            reason_start: Some("trackdone".to_string()),
            reason_end: Some(reason_end.to_string()),
            platform: Some(platform.to_string()),
            spotify_track_uri: Some(uri.to_string()),
        }
    }

    fn build_realistic_play_logs() -> Vec<PlayLog> {
        let mut plays = Vec::new();

        // 2023-01 to 2023-06: Heavy Radiohead obsession (past plays -> anomaly + lifecycle + markov)
        for m in 1..=6 {
            for d in 1..=4 {
                let base = ts(&format!("2023-{m:02}-{d:02}T16:00:00.000Z"));
                plays.push(make_play_log(
                    base,
                    210_000,
                    "Radiohead",
                    "Paranoid Android",
                    "OK Computer",
                    "trackdone",
                    "macOS",
                    "spotify:track:radiohead1",
                ));
                plays.push(make_play_log(
                    base + 220_000,
                    200_000,
                    "Radiohead",
                    "Karma Police",
                    "OK Computer",
                    "trackdone",
                    "macOS",
                    "spotify:track:radiohead2",
                ));
            }
        }

        // 2023-07: Consecutive 5-day streak + marathon session (> 2h)
        for d in 10..=14 {
            let mut cursor = ts(&format!("2023-07-{d:02}T14:00:00.000Z"));
            let count = if d == 10 { 38 } else { 4 };
            for idx in 0..count {
                let (artist, track, album, uri) = match idx % 3 {
                    0 => ("Kendrick Lamar", "HUMBLE.", "DAMN.", "spotify:track:kdot1"),
                    1 => ("BTS", "Dynamite", "BE", "spotify:track:bts1"),
                    _ => ("Tame Impala", "Let It Happen", "Currents", "spotify:track:tame1"),
                };
                plays.push(make_play_log(
                    cursor,
                    210_000,
                    artist,
                    track,
                    album,
                    "trackdone",
                    "iOS",
                    uri,
                ));
                cursor += 220_000;
            }
        }

        // 2024-02 to 2024-05: Recent era with skips + completions (skips -> skip_classifier)
        for m in 2..=5 {
            for d in 1..=5 {
                let base = ts(&format!("2024-{m:02}-{d:02}T23:00:00.000Z"));
                plays.push(make_play_log(
                    base,
                    195_000,
                    "Arctic Monkeys",
                    "505",
                    "Favourite Worst Nightmare",
                    "trackdone",
                    "Windows",
                    "spotify:track:am1",
                ));
                plays.push(make_play_log(
                    base + 210_000,
                    12_000,
                    "Fatigued Artist",
                    "Skipped Song",
                    "Skip Album",
                    "fwdbtn",
                    "Android",
                    "spotify:track:skip1",
                ));
            }
        }

        plays
    }

    #[test]
    fn test_play_log_to_record_preserves_all_fields() {
        let log_iso = PlayLog {
            ts: TimestampValue::Iso("2024-03-15T08:30:00.000Z".to_string()),
            ms_played: 185_000,
            master_metadata_album_artist_name: "Radiohead".to_string(),
            master_metadata_track_name: "Nude".to_string(),
            master_metadata_album_album_name: Some("In Rainbows".to_string()),
            album_image_url: Some("https://i.scdn.co/image/abc".to_string()),
            reason_start: Some("clickrow".to_string()),
            reason_end: Some("trackdone".to_string()),
            platform: Some("macOS".to_string()),
            spotify_track_uri: Some("spotify:track:35YyxFpE0ZTOoqFx5bADW8".to_string()),
        };

        let rec = play_log_to_record(&log_iso);
        assert_eq!(rec.ts, ts("2024-03-15T08:30:00.000Z"));
        assert_eq!(rec.ms_played, 185_000);
        assert_eq!(rec.master_metadata_album_artist_name, "Radiohead");
        assert_eq!(rec.master_metadata_track_name, "Nude");
        assert_eq!(
            rec.master_metadata_album_album_name.as_deref(),
            Some("In Rainbows")
        );
        assert_eq!(
            rec.album_image_url.as_deref(),
            Some("https://i.scdn.co/image/abc")
        );
        assert_eq!(rec.reason_start.as_deref(), Some("clickrow"));
        assert_eq!(rec.reason_end.as_deref(), Some("trackdone"));
        assert_eq!(rec.platform.as_deref(), Some("macOS"));
        assert_eq!(
            rec.spotify_track_uri.as_deref(),
            Some("spotify:track:35YyxFpE0ZTOoqFx5bADW8")
        );
    }

    #[test]
    fn test_compute_analytics_and_all_9_chart_extractions() {
        let plays = build_realistic_play_logs();
        let tz = ClientTimezoneInfo {
            offset_minutes: -420,
            time_zone: Some("Asia/Jakarta".to_string()),
        };

        let analytics = compute_analytics(&plays, None, Some(&tz));
        assert!(!analytics.velocity.is_empty());
        assert!(analytics.calendar.longest_streak >= 5);
        assert!(analytics.sessions.total_sessions > 0);
        assert!(analytics.discovery.total_new_tracks > 0);
        assert!(!analytics.top_albums.is_empty());
        assert!(!analytics.top_genres.genres_list.is_empty());

        // Verify all 9 chart names + aliases + full payload
        let velocity = extract_chart_metric(&analytics, Some("velocity"));
        assert!(velocity.as_array().is_some_and(|a| !a.is_empty()));

        let calendar = extract_chart_metric(&analytics, Some("calendar"));
        assert!(calendar["daysArray"].as_array().is_some_and(|a| !a.is_empty()));

        for dur_key in ["duration", "duration-spectrum"] {
            let dur = extract_chart_metric(&analytics, Some(dur_key));
            assert!(dur["chartData"].as_array().is_some_and(|a| a.len() == 6));
        }

        let sessions = extract_chart_metric(&analytics, Some("sessions"));
        assert!(sessions["totalSessions"].as_u64().unwrap_or(0) > 0);

        let discovery = extract_chart_metric(&analytics, Some("discovery"));
        assert!(discovery["totalNewTracks"].as_u64().unwrap_or(0) > 0);

        for gh_key in ["golden-hour", "goldenHour"] {
            let gh = extract_chart_metric(&analytics, Some(gh_key));
            assert_eq!(gh["radarData"].as_array().map(|a| a.len()), Some(24));
        }

        let behavior = extract_chart_metric(&analytics, Some("behavior"));
        assert!(behavior["reasonData"].as_array().is_some_and(|a| !a.is_empty()));
        assert!(behavior["platformData"].as_array().is_some_and(|a| !a.is_empty()));

        for alb_key in ["albums", "top-albums"] {
            let albums = extract_chart_metric(&analytics, Some(alb_key));
            assert!(albums.as_array().is_some_and(|a| !a.is_empty()));
        }

        for gen_key in ["genres", "top-genres"] {
            let genres = extract_chart_metric(&analytics, Some(gen_key));
            assert!(genres["genresList"].as_array().is_some_and(|a| !a.is_empty()));
        }

        let full = extract_chart_metric(&analytics, None);
        assert!(full.get("topGenres").is_some());
        assert!(full.get("velocity").is_some());

        // Date-range filtering still preserves historical discovery baselines
        let dr = DateRangeFilter {
            start: ts("2024-01-01T00:00:00.000Z"),
            end: ts("2024-12-31T23:59:59.000Z"),
        };
        let scoped = compute_analytics(&plays, Some(&dr), Some(&tz));
        assert!(scoped.velocity.iter().all(|v| v.month.starts_with("2024-")));
        assert_eq!(scoped.discovery.total_new_tracks, 2);
    }

    #[test]
    fn test_all_9_ml_models_dispatch_and_compute() {
        let plays = build_realistic_play_logs();

        // Empty dataset safety for all 9 models
        for model in ML_MODEL_NAMES {
            let out = run_ml_model(model, &[], None, None);
            assert!(out.is_ok(), "Empty-dataset model {model} failed: {:?}", out.err());
        }
        assert!(run_ml_model("nonexistent", &[], None, None).is_err());

        // 1. kmeans
        let kmeans = run_ml_model(
            "kmeans",
            &plays,
            None,
            Some(&MlParams {
                k: Some(4),
                ..Default::default()
            }),
        )
        .unwrap();
        assert!(kmeans["totalAnalyzed"].as_u64().unwrap_or(0) > 0);
        assert!(!kmeans["clusters"].as_array().unwrap().is_empty());

        // 2. markov
        let markov = run_ml_model(
            "markov",
            &plays,
            None,
            Some(&MlParams {
                seed_track: Some("Paranoid Android:::Radiohead".to_string()),
                ..Default::default()
            }),
        )
        .unwrap();
        assert!(markov["summary"]["totalTransitions"].as_u64().unwrap_or(0) > 0);
        assert_eq!(
            markov["recommendation"]["predictions"][0]["track"],
            "Karma Police"
        );

        // 3. skip
        let skip = run_ml_model("skip", &plays, None, None).unwrap();
        assert_eq!(skip["totalAnalyzed"].as_u64(), Some(plays.len() as u64));
        assert!(skip["topSkippedArtists"]
            .as_array()
            .unwrap()
            .iter()
            .any(|a| a["artist"] == "Fatigued Artist"));

        // 4. taste
        let taste = run_ml_model("taste", &plays, None, None).unwrap();
        assert!(!taste["nodes"].as_array().unwrap().is_empty());
        assert_eq!(taste["yearEras"].as_array().unwrap().len(), 2);

        // 5. obsession
        let obsession = run_ml_model("obsession", &plays, None, None).unwrap();
        assert!(!obsession.as_array().unwrap().is_empty());

        // 6. anomaly
        let anomaly = run_ml_model("anomaly", &plays, None, None).unwrap();
        assert!(anomaly
            .as_array()
            .unwrap()
            .iter()
            .any(|a| a["trackName"] == "Paranoid Android"));

        // 7. migration
        let migration = run_ml_model("migration", &plays, None, None).unwrap();
        assert_eq!(migration.as_array().unwrap().len(), 2);

        // 8. personality
        let personality = run_ml_model("personality", &plays, None, None).unwrap();
        assert!(personality["archetypeTitle"]
            .as_str()
            .is_some_and(|s| !s.is_empty()));
        assert!(!personality["dimensions"].as_array().unwrap().is_empty());

        // 9. capsule
        let capsule = run_ml_model(
            "capsule",
            &plays,
            None,
            Some(&MlParams {
                target_period: Some("2023".to_string()),
                ..Default::default()
            }),
        )
        .unwrap();
        assert!(capsule["totalStreams"].as_u64().unwrap_or(0) > 0);
        assert!(!capsule["capsuleTracks"].as_array().unwrap().is_empty());
    }
}
