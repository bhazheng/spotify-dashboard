use chrono::{TimeZone, Utc};
use serde_json::json;
use spotify_vault_compute::{
    compute_vault_analytics, extract_chart_metric, run_ml_model, ClientTimezoneInfo,
    DateRangeFilter, PlayRecord,
};

fn ts_utc(year: i32, month: u32, day: u32, hour: u32, min: u32) -> i64 {
    Utc.with_ymd_and_hms(year, month, day, hour, min, 0)
        .single()
        .expect("valid test timestamp")
        .timestamp_millis()
}

#[allow(clippy::too_many_arguments)]
fn make_play(
    ts: i64,
    ms_played: i64,
    artist: &str,
    track: &str,
    album: &str,
    reason_end: &str,
    platform: &str,
    uri: &str,
) -> PlayRecord {
    PlayRecord {
        ts,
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

fn build_synthetic_dataset() -> Vec<PlayRecord> {
    let mut plays = Vec::new();

    // 2023-01 to 2023-06: Heavy obsession on "Paranoid Android" by Radiohead (past plays -> anomaly + lifecycle)
    for m in 1..=6 {
        for d in 1..=4 {
            let base = ts_utc(2023, m, d, 16, 0); // 23:00 in UTC+7 (offsetMinutes = -420)
            plays.push(make_play(
                base,
                210_000,
                "Radiohead",
                "Paranoid Android",
                "OK Computer",
                "trackdone",
                "macOS",
                "spotify:track:radiohead1",
            ));
            // Immediate next track in same session -> Markov transition
            plays.push(make_play(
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
        let mut cursor = ts_utc(2023, 7, d, 14, 0);
        let track_count = if d == 10 { 38 } else { 4 }; // Day 10: 38 * 210s = 7980s = 133 mins (>2h marathon!)
        for idx in 0..track_count {
            let (artist, track, album, uri) = match idx % 3 {
                0 => (
                    "Kendrick Lamar",
                    "HUMBLE.",
                    "DAMN.",
                    "spotify:track:kdot1",
                ),
                1 => ("BTS", "Dynamite", "BE", "spotify:track:bts1"),
                _ => (
                    "Unknown Indie Gem",
                    "Starlight",
                    "Night Drive",
                    "spotify:track:indie1",
                ),
            };
            plays.push(make_play(
                cursor,
                210_000,
                artist,
                track,
                album,
                "trackdone",
                "iOS",
                uri,
            ));
            cursor += 215_000;
        }
    }

    // 2024-01 to 2024-04: Recent months with skipped artist & fresh discovery
    for m in 1..=4 {
        for d in 1..=5 {
            let base = ts_utc(2024, m, d, 9, 0);
            plays.push(make_play(
                base,
                15_000,
                "Fatigued Artist",
                "Overplayed Song",
                "Repeat Album",
                "fwdbtn",
                "Android",
                "spotify:track:skip1",
            ));
            plays.push(make_play(
                base + 30_000,
                245_000,
                "Daft Punk",
                "Instant Crush",
                "Random Access Memories",
                "trackdone",
                "Windows Desktop",
                "spotify:track:daft1",
            ));
            plays.push(make_play(
                base + 280_000,
                450_000,
                "Miles Davis",
                "So What",
                "Kind of Blue",
                "endplay",
                "Web Player (Chrome)",
                "spotify:track:miles1",
            ));
        }
    }

    // Add a short <2m track and a few backbtn plays for duration/behavior coverage
    plays.push(make_play(
        ts_utc(2024, 4, 20, 12, 0),
        65_000,
        "Arctic Monkeys",
        "505",
        "Favourite Worst Nightmare",
        "backbtn",
        "Smart TV",
        "spotify:track:am1",
    ));

    plays
}

#[test]
fn deserializes_flexible_play_records() {
    let raw = r#"[
        {
            "ts": "2023-05-10T14:30:00Z",
            "ms_played": 185000,
            "master_metadata_album_artist_name": "Radiohead",
            "master_metadata_track_name": "Creep",
            "master_metadata_album_album_name": null,
            "reason_end": "trackdone",
            "platform": "ios"
        },
        {
            "ts": 1700000000000,
            "ms_played": "120000",
            "master_metadata_album_artist_name": null,
            "master_metadata_track_name": null
        }
    ]"#;

    let records: Vec<PlayRecord> = serde_json::from_str(raw).expect("valid play records json");
    assert_eq!(records.len(), 2);
    assert_eq!(records[0].ts, ts_utc(2023, 5, 10, 14, 30));
    assert_eq!(records[0].ms_played, 185_000);
    assert_eq!(records[0].master_metadata_album_artist_name, "Radiohead");
    assert_eq!(records[1].ts, 1_700_000_000_000);
    assert_eq!(records[1].ms_played, 120_000);
    assert_eq!(records[1].master_metadata_album_artist_name, "");
}

#[test]
fn analytics_empty_dataset_is_safe() {
    let now_ms = ts_utc(2025, 6, 15, 0, 0);
    let res = compute_vault_analytics(&[], None, None, now_ms);

    assert!(res.velocity.is_empty());
    assert_eq!(res.calendar.active_days_count, 0);
    assert_eq!(res.calendar.longest_streak, 0);
    assert!(res.calendar.total_days_count >= 365);
    assert_eq!(res.calendar.max_ms, 1);
    assert_eq!(res.duration_spectrum.chart_data.len(), 6);
    assert_eq!(res.duration_spectrum.avg_duration_sec, 0);
    assert!(res.duration_spectrum.shortest_track.is_none());
    assert_eq!(res.sessions.session_categories.len(), 4);
    assert_eq!(res.sessions.total_sessions, 0);
    assert_eq!(res.golden_hour.radar_data.len(), 24);
    assert!(res.golden_hour.golden_hour_info.is_none());
    assert_eq!(res.behavior.completion_rate, 0.0);
    assert!(res.top_albums.is_empty());
    assert!(res.top_genres.genres_list.is_empty());
}

#[test]
fn analytics_full_dataset_and_chart_extraction() {
    let mut plays = build_synthetic_dataset();
    // Reverse order to verify unsorted input still produces identical chronological results
    plays.reverse();

    let tz = ClientTimezoneInfo {
        offset_minutes: -420, // UTC+7
        time_zone: Some("Asia/Jakarta".to_string()),
    };
    let now_ms = ts_utc(2024, 5, 1, 0, 0);

    let res = compute_vault_analytics(&plays, None, Some(&tz), now_ms);

    assert!(!res.velocity.is_empty());
    assert!(res.calendar.active_days_count > 10);
    assert!(res.calendar.longest_streak >= 5);
    assert!(res.calendar.busiest_day.is_some());

    assert_eq!(res.duration_spectrum.chart_data.len(), 6);
    assert_eq!(res.duration_spectrum.chart_data[0].color, "#7ad4f0");
    assert!(res.duration_spectrum.avg_duration_sec > 0);
    assert!(res.duration_spectrum.shortest_track.is_some());
    assert!(res.duration_spectrum.longest_track.is_some());

    assert!(res.sessions.total_sessions > 0);
    assert!(res.sessions.longest_marathon.is_some());
    assert_eq!(res.sessions.session_categories[3].count, 1); // Day 10 marathon

    assert!(!res.discovery.tracks_timeline.is_empty());
    assert!(res.discovery.total_new_tracks >= 6);
    assert!(res.discovery.total_new_artists >= 6);

    assert_eq!(res.golden_hour.radar_data.len(), 24);
    let gh = res
        .golden_hour
        .golden_hour_info
        .as_ref()
        .expect("golden hour info");
    assert!(gh.plays > 0);

    assert!(!res.behavior.reason_data.is_empty());
    assert!(!res.behavior.platform_data.is_empty());
    assert!(res.behavior.completion_rate > 0.0);

    assert!(!res.top_albums.is_empty());
    assert_eq!(res.top_albums[0].artist, "Radiohead");
    assert_eq!(res.top_albums[0].name, "OK Computer");

    assert!(res.top_genres.total_genres_mapped >= 4);
    assert!(res.top_genres.dominant_genre.is_some());

    // Verify extract_chart_metric for all chart endpoints
    for chart in [
        "velocity",
        "calendar",
        "duration",
        "duration-spectrum",
        "sessions",
        "discovery",
        "golden-hour",
        "goldenhour",
        "behavior",
        "albums",
        "top-albums",
        "genres",
        "top-genres",
    ] {
        let extracted = extract_chart_metric(&res, Some(chart));
        assert!(!extracted.is_null(), "chart {chart} returned null");
    }
    let full = extract_chart_metric(&res, None);
    assert!(full.get("durationSpectrum").is_some());
    assert!(full.get("goldenHour").is_some());

    // Date range filter restricts velocity months
    let dr = DateRangeFilter {
        start: ts_utc(2024, 1, 1, 0, 0),
        end: ts_utc(2024, 12, 31, 23, 59),
    };
    let filtered_res = compute_vault_analytics(&plays, Some(dr), Some(&tz), now_ms);
    assert!(filtered_res
        .velocity
        .iter()
        .all(|v| v.month.starts_with("2024-")));
}

#[test]
fn all_9_ml_models_handle_empty_dataset() {
    let now_ms = ts_utc(2025, 1, 1, 0, 0);
    let empty_params = json!({});

    for model in [
        "kmeans",
        "markov",
        "skip",
        "taste",
        "obsession",
        "anomaly",
        "migration",
        "personality",
        "capsule",
    ] {
        let out = run_ml_model(model, &[], &empty_params, now_ms)
            .unwrap_or_else(|e| panic!("model {model} failed on empty input: {e}"));
        let serialized = serde_json::to_string(&out).expect("valid json");
        assert!(!serialized.contains("NaN"), "model {model} emitted NaN");
    }

    let err = run_ml_model("nonexistent", &[], &empty_params, now_ms);
    assert!(err.is_err());
}

#[test]
fn all_9_ml_models_produce_expected_outputs() {
    let plays = build_synthetic_dataset();
    let now_ms = ts_utc(2024, 5, 1, 0, 0);

    // 1. Personality Profiler
    let personality = run_ml_model("personality", &plays, &json!({}), now_ms).unwrap();
    assert!(personality.get("archetypeTitle").is_some());
    assert_eq!(personality["dimensions"].as_array().unwrap().len(), 4);
    assert!(personality["musicSignature"]["loyaltyRate"].as_u64().is_some());

    // 2. Sound Capsule
    let capsule = run_ml_model(
        "capsule",
        &plays,
        &json!({ "targetPeriod": "2023" }),
        now_ms,
    )
    .unwrap();
    assert_eq!(capsule["periodLabel"], "Sound Capsule: 2023");
    assert!(capsule["totalStreams"].as_u64().unwrap() > 0);
    assert!(!capsule["capsuleTracks"].as_array().unwrap().is_empty());

    // 3. Anomaly Rediscovery
    let anomaly = run_ml_model("anomaly", &plays, &json!({}), now_ms).unwrap();
    let artifacts = anomaly.as_array().unwrap();
    assert!(
        artifacts
            .iter()
            .any(|a| a["trackName"] == "Paranoid Android"),
        "Expected Paranoid Android to be flagged as dropped obsession"
    );

    // 4. Obsession Lifecycle
    let obsession = run_ml_model("obsession", &plays, &json!({}), now_ms).unwrap();
    let lifecycles = obsession.as_array().unwrap();
    assert!(!lifecycles.is_empty());
    assert!(lifecycles[0]["monthlyTimeline"].is_array());
    assert!(lifecycles[0]["decayRate"].as_u64().unwrap() <= 100);

    // 5. Markov Recommender (both trained seed and cold-start fallback)
    let markov = run_ml_model(
        "markov",
        &plays,
        &json!({ "seedTrack": "Paranoid Android:::Radiohead" }),
        now_ms,
    )
    .unwrap();
    assert!(markov["summary"]["totalTransitions"].as_u64().unwrap() > 0);
    assert_eq!(
        markov["recommendation"]["tuningModel"],
        "FIRST_ORDER_MARKOV_LAPLACE"
    );
    assert_eq!(
        markov["recommendation"]["predictions"][0]["track"],
        "Karma Police"
    );

    let markov_cold = run_ml_model(
        "markov",
        &plays,
        &json!({ "seedTrack": "Unknown Song:::Kendrick Lamar" }),
        now_ms,
    )
    .unwrap();
    assert_eq!(
        markov_cold["recommendation"]["tuningModel"],
        "SESSION_COOCCURRENCE_FALLBACK"
    );

    // 6. Skip Classifier (Empirical Bayes smoothed, bounded <= 100)
    let skip = run_ml_model("skip", &plays, &json!({ "tzOffset": -420 }), now_ms).unwrap();
    assert_eq!(skip["totalAnalyzed"].as_u64().unwrap(), plays.len() as u64);
    assert!(skip["personalizedThreshold"].as_u64().unwrap() >= 25);
    assert!(skip["topSkippedArtists"]
        .as_array()
        .unwrap()
        .iter()
        .any(|a| a["artist"] == "Fatigued Artist"));
    for rec in skip["fatigueRecommendations"].as_array().unwrap() {
        assert!(rec["fineTunedScore"].as_u64().unwrap() <= 100);
    }

    // 7. Era Drift & Shannon Diversity Migration
    let migration = run_ml_model("migration", &plays, &json!({}), now_ms).unwrap();
    let eras = migration.as_array().unwrap();
    assert_eq!(eras.len(), 2); // 2023 and 2024 both have >= 15 plays
    assert_eq!(eras[0]["year"], "2023");
    assert_eq!(eras[1]["year"], "2024");
    assert!(eras[0]["diversityIndex"].as_u64().unwrap() <= 100);

    // 8. KMeans++ Context Clusterer (percentages sum to ~100%)
    let kmeans = run_ml_model("kmeans", &plays, &json!({ "k": 4, "tzOffset": -420 }), now_ms).unwrap();
    assert!(kmeans["totalAnalyzed"].as_u64().unwrap() > 0);
    let clusters = kmeans["clusters"].as_array().unwrap();
    assert!(!clusters.is_empty());
    let pct_sum: u64 = clusters
        .iter()
        .map(|c| c["percentage"].as_u64().unwrap_or(0))
        .sum();
    assert!((96..=104).contains(&pct_sum), "cluster percentages should sum to ~100%, got {pct_sum}");
    assert_eq!(kmeans["hourlyDistribution"].as_array().unwrap().len(), 24);
    assert_eq!(kmeans["dayDistribution"].as_array().unwrap().len(), 7);

    // 9. Artist Similarity Graph (Session PPMI + Cosine)
    let similarity = run_ml_model("similarity", &plays, &json!({}), now_ms).unwrap();
    assert_eq!(similarity["algorithm"], "SESSION_PPMI_COSINE_V1");
    assert!(!similarity["nodes"].as_array().unwrap().is_empty());
    assert!(similarity["totalSessionsAnalyzed"].as_u64().unwrap() > 0);

    // 10. Taste Drift & Change-Point Detection (Quarterly JSD)
    let drift = run_ml_model("drift", &plays, &json!({}), now_ms).unwrap();
    assert_eq!(drift["algorithm"], "JENSEN_SHANNON_DIVERGENCE_V1");
    assert!(drift["periods"].as_array().unwrap().len() >= 2);
    assert!(drift["stabilityScore"].as_u64().unwrap() <= 100);
}

#[test]
fn timezone_offset_shifts_golden_hour_and_calendar_date() {
    // 2024-06-01 20:00 UTC -> in UTC+7 (offsetMinutes = -420) this is 2024-06-02 03:00
    let play = make_play(
        ts_utc(2024, 6, 1, 20, 0),
        180_000,
        "Radiohead",
        "Nude",
        "In Rainbows",
        "trackdone",
        "macOS",
        "spotify:track:nude",
    );
    let tz_jakarta = ClientTimezoneInfo {
        offset_minutes: -420,
        time_zone: Some("Asia/Jakarta".to_string()),
    };
    let res = compute_vault_analytics(&[play], None, Some(&tz_jakarta), ts_utc(2024, 6, 2, 0, 0));
    let gh = res.golden_hour.golden_hour_info.expect("golden hour");
    assert_eq!(gh.hour_label, "03:00 – 04:00");
    let busiest = res.calendar.busiest_day.expect("busiest day");
    assert_eq!(busiest.date_str, "2024-06-02");
}

#[test]
fn kmeans_small_input_below_k_returns_empty_clusters() {
    let plays = vec![
        make_play(
            ts_utc(2024, 1, 1, 10, 0),
            120_000,
            "Artist A",
            "Track 1",
            "Album 1",
            "trackdone",
            "ios",
            "uri:1",
        ),
        make_play(
            ts_utc(2024, 1, 2, 11, 0),
            130_000,
            "Artist B",
            "Track 2",
            "Album 2",
            "trackdone",
            "windows",
            "uri:2",
        ),
    ];
    let res = run_ml_model("kmeans", &plays, &json!({ "k": 4 }), ts_utc(2024, 2, 1, 0, 0)).unwrap();
    assert_eq!(res["totalAnalyzed"], 2);
    assert_eq!(res["clusters"].as_array().unwrap().len(), 0);
}

