use chrono::{Datelike, Timelike};

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};
use crate::time::offset_datetime;
use crate::types::{
    ArchetypeDimension, DateRangeFilter, MusicSignature, PersonalityProfile, PlayRecord,
};

const SESSION_GAP_MS: i64 = 30 * 60 * 1000;

/// Multi-dimensional behavioral audio profiler (UTC default wrapper).
pub fn run_profiling(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> PersonalityProfile {
    run_profiling_with_tz(all_plays, date_range, 0)
}

/// Multi-dimensional behavioral audio profiler using the user's local timezone offset
/// (`tz_offset_minutes` follows JS `Date.getTimezoneOffset()`: `-420` = UTC+7).
pub fn run_profiling_with_tz(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    tz_offset_minutes: i32,
) -> PersonalityProfile {
    let offset_ms = -(tz_offset_minutes as i64) * 60_000;

    let mut artist_counts: FastHashMap<&str, u64> = fast_map_with_capacity(2048);
    let mut track_counts: FastHashMap<&str, u64> = fast_map_with_capacity(4096);
    let mut decade_counts: FastHashMap<i32, u64> = fast_map_with_capacity(8);
    let mut valid_plays: Vec<(i64, i64)> = Vec::new();

    let mut total_plays: u64 = 0;
    let mut completed_plays: u64 = 0;
    let mut skipped_plays: u64 = 0;
    let mut nocturnal_plays: u64 = 0;

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        if p.ms_played < 10_000 {
            continue;
        }

        total_plays += 1;
        valid_plays.push((p.ts, p.ms_played));

        let artist = p.master_metadata_album_artist_name.as_str();
        if !artist.is_empty() {
            *artist_counts.entry(artist).or_insert(0) += 1;
        }

        let track = p.master_metadata_track_name.as_str();
        if !track.is_empty() {
            *track_counts.entry(track).or_insert(0) += 1;
        }

        let dt = offset_datetime(p.ts, offset_ms);
        let hr = dt.hour();
        if hr >= 21 || hr <= 5 {
            nocturnal_plays += 1;
        }

        let decade = (dt.year() / 10) * 10;
        if decade >= 1990 {
            *decade_counts.entry(decade).or_insert(0) += 1;
        }

        let r = p.reason_end.as_deref().unwrap_or("");
        let is_trackdone = r.eq_ignore_ascii_case("trackdone");
        if is_trackdone || p.ms_played >= 30_000 {
            completed_plays += 1;
        }
        if r.eq_ignore_ascii_case("fwdbtn") || (p.ms_played < 30_000 && !is_trackdone) {
            skipped_plays += 1;
        }
    }

    if total_plays == 0 {
        return default_profile();
    }

    // Real session endurance via 30-minute inter-play gap segmentation
    if !valid_plays.windows(2).all(|w| w[0].0 <= w[1].0) {
        valid_plays.sort_unstable_by_key(|&(ts, _)| ts);
    }
    let mut session_count: u64 = 0;
    let mut total_session_ms: u64 = 0;
    let mut current_session_ms: u64 = 0;
    let mut prev_end_ts: Option<i64> = None;

    for (ts, ms) in valid_plays {
        let ms_u = ms.max(0) as u64;
        if let Some(prev_end) = prev_end_ts {
            if ts - prev_end > SESSION_GAP_MS {
                session_count += 1;
                total_session_ms += current_session_ms;
                current_session_ms = ms_u;
            } else {
                current_session_ms += ms_u;
            }
        } else {
            current_session_ms = ms_u;
        }
        prev_end_ts = Some(ts + ms);
    }
    if current_session_ms > 0 {
        session_count += 1;
        total_session_ms += current_session_ms;
    }
    let session_endurance_mins = if session_count > 0 {
        ((total_session_ms as f64 / session_count as f64) / 60_000.0)
            .round()
            .max(1.0) as u64
    } else {
        4
    };

    // Real dominant listening era/decade
    let top_decade = decade_counts
        .into_iter()
        .max_by(|a, b| a.1.cmp(&b.1).then_with(|| a.0.cmp(&b.0)))
        .map(|(dec, _)| format!("{dec}s"))
        .unwrap_or_else(|| "2020s".to_string());

    // 1. Loyalty Score (concentration of top 5 artists)
    let mut sorted_artists: Vec<u64> = artist_counts.into_values().collect();
    sorted_artists.sort_unstable_by(|a, b| b.cmp(a));
    let top5_plays: u64 = sorted_artists.into_iter().take(5).sum();
    let loyalty_score = (((top5_plays as f64 / total_plays as f64) * 100.0).round() as u64).min(100);

    // 2. Nocturnal Score (local wall-clock time)
    let nocturnal_score =
        (((nocturnal_plays as f64 / total_plays as f64) * 100.0).round() as u64).min(100);

    // 3. Patience Score
    let denom = (completed_plays + skipped_plays).max(1) as f64;
    let patience_score = (((completed_plays as f64 / denom) * 100.0).round() as u64).min(100);

    // 4. Unique Track Ratio
    let unique_track_ratio =
        (((track_counts.len() as f64 / total_plays as f64) * 100.0).round() as u64).min(100);

    let (archetype_title, archetype_badge, tagline, summary) =
        if loyalty_score >= 50 && nocturnal_score >= 45 {
            (
                "The Midnight Devotee",
                "LOYAL NIGHT-OWL",
                "Deep, repetitive listening under the cover of darkness.",
                "You build intimate, lasting bonds with a tight circle of artists, frequently looping full records during nocturnal focus hours.",
            )
        } else if unique_track_ratio >= 50 && patience_score <= 65 {
            (
                "The Hyper-Genre Nomad",
                "SONIC EXPLORER",
                "Fast-paced exploration across eclectic catalogs.",
                "You treat Spotify like an endless auditory banquet. You skim through playlists rapidly, hunting for that single spark of novel euphoria.",
            )
        } else if patience_score >= 80 && loyalty_score >= 40 {
            (
                "The Album Purist",
                "DEEP IMMERSION",
                "Patient, full-length narrative appreciation.",
                "You respect the artist's holistic vision. You rarely hit the skip button and prefer consuming long-form releases in uninterrupted sequence.",
            )
        } else if nocturnal_score <= 25 && patience_score >= 70 {
            (
                "The Daylight Connoisseur",
                "DIURNAL HARMONIST",
                "Energizing soundtracks calibrated for daylight rhythm.",
                "Your listening fuels your daytime flow, balancing focus, vitality, and upbeat harmonic clarity across daily rituals.",
            )
        } else if loyalty_score >= 60 {
            (
                "The Monolithic Loyalist",
                "ARTIST CHAMPION",
                "Fiercely committed to your defining musical pantheon.",
                "When you find an artist you love, they become part of your personal identity. You rarely stray far from your core rotation.",
            )
        } else {
            (
                "The Sonic Alchemist",
                "BALANCED ADVENTURER",
                "Constantly synthesizing familiar comforts with bold musical discoveries.",
                "You possess a well-balanced acoustic palate, alternating between trusted staples and unexpected soundscapes depending on your mood.",
            )
        };

    let dominant_traits = vec![
        if loyalty_score > 40 {
            "High Artist Loyalty".to_string()
        } else {
            "Eclectic Breadth".to_string()
        },
        if nocturnal_score > 40 {
            "Nocturnal Metabolism".to_string()
        } else {
            "Daylight Flow".to_string()
        },
        if patience_score > 75 {
            "High Track Completion".to_string()
        } else {
            "Rapid Skimmer".to_string()
        },
    ];

    let repeat_score = (((1.0 - (track_counts.len() as f64 / total_plays as f64)) * 100.0)
        .round()
        .max(0.0) as u64)
        .min(100);

    let dimensions = vec![
        ArchetypeDimension {
            name: "Discovery vs Loyalty".to_string(),
            left_label: "Broad Explorer".to_string(),
            right_label: "Fierce Loyalist".to_string(),
            score: loyalty_score,
            description: if loyalty_score > 40 {
                format!("{loyalty_score}% of your streams belong to your top 5 artists.")
            } else {
                format!("Top 5 artists account for {loyalty_score}% of plays — broad catalog spread.")
            },
        },
        ArchetypeDimension {
            name: "Circadian Rhythm".to_string(),
            left_label: "Daylight Focus".to_string(),
            right_label: "Midnight Phantom".to_string(),
            score: nocturnal_score,
            description: if nocturnal_score > 40 {
                format!("{nocturnal_score}% of plays occur during late-night local hours (21:00–05:00).")
            } else {
                format!("{}% of your listening happens during active daytime hours.", 100 - nocturnal_score)
            },
        },
        ArchetypeDimension {
            name: "Listening Discipline".to_string(),
            left_label: "Restless Skipper".to_string(),
            right_label: "Patient Purist".to_string(),
            score: patience_score,
            description: if patience_score > 70 {
                format!("{patience_score}% completion rate with minimal track skipping.")
            } else {
                "You skip decisively when a song doesn't immediately resonate.".to_string()
            },
        },
        ArchetypeDimension {
            name: "Track Repeat Factor".to_string(),
            left_label: "One-Off Glancer".to_string(),
            right_label: "Obsessive Looper".to_string(),
            score: repeat_score,
            description: format!(
                "{repeat_score}% repeat intensity across {} unique tracks.",
                track_counts.len()
            ),
        },
    ];

    PersonalityProfile {
        archetype_title: archetype_title.to_string(),
        archetype_badge: archetype_badge.to_string(),
        tagline: tagline.to_string(),
        summary: summary.to_string(),
        dominant_traits,
        dimensions,
        music_signature: MusicSignature {
            top_decade,
            loyalty_rate: loyalty_score,
            nocturnal_ratio: nocturnal_score,
            skip_tolerance: patience_score,
            session_endurance_mins,
        },
    }
}

fn default_profile() -> PersonalityProfile {
    PersonalityProfile {
        archetype_title: "The Sonic Explorer".to_string(),
        archetype_badge: "MODERN LISTENER".to_string(),
        tagline: "Eclectic acoustic journey across musical boundaries.".to_string(),
        summary: "Your listening journey is balanced across multiple styles and habits.".to_string(),
        dominant_traits: vec![
            "Eclectic Palette".to_string(),
            "Balanced Flow".to_string(),
        ],
        dimensions: vec![
            ArchetypeDimension {
                name: "Discovery vs Loyalty".to_string(),
                left_label: "Broad Explorer".to_string(),
                right_label: "Fierce Loyalist".to_string(),
                score: 50,
                description: "Balanced exploration".to_string(),
            },
            ArchetypeDimension {
                name: "Circadian Rhythm".to_string(),
                left_label: "Daylight Focus".to_string(),
                right_label: "Midnight Phantom".to_string(),
                score: 50,
                description: "Even daily distribution".to_string(),
            },
        ],
        music_signature: MusicSignature {
            top_decade: "2020s".to_string(),
            loyalty_rate: 50,
            nocturnal_ratio: 30,
            skip_tolerance: 80,
            session_endurance_mins: 4,
        },
    }
}
