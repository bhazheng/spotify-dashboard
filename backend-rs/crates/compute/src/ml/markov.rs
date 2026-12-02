use std::collections::HashMap;

use crate::time::round_4;
use crate::types::{
    DateRangeFilter, MarkovModelSummary, MarkovPrediction, MarkovRecommendation, MarkovResult,
    MarkovSequence, PlayRecord,
};

const SESSION_GAP_MS: i64 = 25 * 60 * 1000;

fn artist_harmonic_priors(artist_lower: &str) -> &'static [&'static str] {
    match artist_lower {
        "arctic monkeys" => &["the strokes", "the 1975", "franz ferdinand", "foals"],
        "the strokes" => &["arctic monkeys", "phoenix", "interpol", "vampire weekend"],
        "kendrick lamar" => &["j. cole", "kanye west", "travis scott", "tyler, the creator"],
        "taylor swift" => &["olivia rodrigo", "phoebe bridgers", "sabrina carpenter", "lorde"],
        "radiohead" => &["the smile", "thom yorke", "portishead", "massive attack"],
        "daft punk" => &["justice", "kavinsky", "gesaffelstein", "breakbot"],
        "tame impala" => &["pond", "unknown mortal orchestra", "mgmt", "mac demarco"],
        "the weeknd" => &["gesaffelstein", "kavinsky", "lana del rey", "post malone"],
        _ => &[],
    }
}

#[derive(Clone)]
struct TrackMeta {
    album_image_url: Option<String>,
    spotify_uri: Option<String>,
}

/// Builds the Markov transition matrix and returns predictions with album metadata.
pub fn build_transition_matrix(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    seed_track_query: Option<&str>,
) -> MarkovResult {
    let mut filtered: Vec<&PlayRecord> = all_plays
        .iter()
        .filter(|p| match date_range {
            Some(dr) => p.ts >= dr.start && p.ts <= dr.end,
            None => true,
        })
        .collect();

    if !filtered.windows(2).all(|w| w[0].ts <= w[1].ts) {
        filtered.sort_by_key(|p| p.ts);
    }

    let mut transitions: HashMap<String, HashMap<String, u64>> = HashMap::new();
    let mut track_counts: HashMap<String, u64> = HashMap::new();
    let mut track_metadata_map: HashMap<String, TrackMeta> = HashMap::new();
    let mut artist_tracks_map: HashMap<String, Vec<String>> = HashMap::new();

    let mut total_transitions_count: u64 = 0;

    for pair in filtered.windows(2) {
        let current = pair[0];
        let next = pair[1];

        if current.ms_played < 20_000 || next.ms_played < 20_000 {
            continue;
        }
        if next.ts - (current.ts + current.ms_played) > SESSION_GAP_MS {
            continue;
        }

        let current_track = if current.master_metadata_track_name.is_empty() {
            "Unknown"
        } else {
            current.master_metadata_track_name.as_str()
        };
        let current_artist = current.master_metadata_album_artist_name.as_str();
        let next_track = if next.master_metadata_track_name.is_empty() {
            "Unknown"
        } else {
            next.master_metadata_track_name.as_str()
        };
        let next_artist = next.master_metadata_album_artist_name.as_str();

        let from_key = format!("{current_track}:::{current_artist}");
        let to_key = format!("{next_track}:::{next_artist}");

        if from_key == to_key {
            continue;
        }

        *track_counts.entry(from_key.clone()).or_insert(0) += 1;

        if !track_metadata_map.contains_key(&from_key)
            && (current.album_image_url.is_some() || current.spotify_track_uri.is_some())
        {
            track_metadata_map.insert(
                from_key.clone(),
                TrackMeta {
                    album_image_url: current.album_image_url.clone(),
                    spotify_uri: current.spotify_track_uri.clone(),
                },
            );
        }
        if !track_metadata_map.contains_key(&to_key)
            && (next.album_image_url.is_some() || next.spotify_track_uri.is_some())
        {
            track_metadata_map.insert(
                to_key.clone(),
                TrackMeta {
                    album_image_url: next.album_image_url.clone(),
                    spotify_uri: next.spotify_track_uri.clone(),
                },
            );
        }

        let a_lower = next_artist.to_lowercase();
        let a_list = artist_tracks_map.entry(a_lower).or_default();
        if !a_list.contains(&to_key) {
            a_list.push(to_key.clone());
        }

        let from_map = transitions.entry(from_key).or_default();
        *from_map.entry(to_key).or_insert(0) += 1;
        total_transitions_count += 1;
    }

    let unique_tracks_count = track_counts.len();
    let matrix_density = if unique_tracks_count > 1 {
        round_4(
            total_transitions_count as f64
                / (unique_tracks_count * (unique_tracks_count - 1)) as f64,
        )
    } else {
        0.0
    };

    let mut top_sequences: Vec<MarkovSequence> = Vec::new();
    for (from_key, next_map) in &transitions {
        let from_name = from_key.split(":::").next().unwrap_or("");
        for (to_key, &count) in next_map {
            if count >= 2 {
                let to_name = to_key.split(":::").next().unwrap_or("");
                top_sequences.push(MarkovSequence {
                    sequence: format!("{from_name} -> {to_name}"),
                    count,
                });
            }
        }
    }
    top_sequences.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.sequence.cmp(&b.sequence)));
    top_sequences.truncate(10);

    let mut top_tracks_sorted: Vec<(String, u64)> = track_counts.into_iter().collect();
    top_tracks_sorted.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let top_track_list: Vec<String> = top_tracks_sorted.into_iter().map(|(k, _)| k).collect();

    let seed = seed_track_query
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| top_track_list.first().cloned());

    let recommendation = seed.map(|seed_key| {
        let seed_artist = seed_key.split(":::").nth(1).unwrap_or("");
        let seed_meta = track_metadata_map.get(&seed_key);

        if let Some(from_map) = transitions.get(&seed_key).filter(|m| !m.is_empty()) {
            let total_from_seed: u64 = from_map.values().sum();
            let mut predictions: Vec<MarkovPrediction> = from_map
                .iter()
                .map(|(to_key, &cnt)| {
                    let mut parts = to_key.splitn(2, ":::");
                    let t_name = parts.next().unwrap_or("").to_string();
                    let a_name = parts.next().unwrap_or("").to_string();
                    let meta = track_metadata_map.get(to_key);

                    let user_prob = cnt as f64 / total_from_seed.max(1) as f64;
                    let alpha = (0.5 + (cnt as f64 / 10.0) * 0.45).min(0.95);
                    let fine_tuned_score =
                        ((user_prob * alpha + (1.0 - alpha) * 0.1) * 100.0).round() as u64;

                    let confidence = if cnt >= 4 {
                        "High"
                    } else if cnt >= 2 {
                        "Medium"
                    } else {
                        "Emerging"
                    };

                    MarkovPrediction {
                        track: t_name,
                        artist: a_name,
                        probability: (user_prob * 100.0).round() as u64,
                        count: cnt,
                        confidence: confidence.to_string(),
                        fine_tuned_score,
                        album_image_url: meta.and_then(|m| m.album_image_url.clone()),
                        spotify_uri: meta.and_then(|m| m.spotify_uri.clone()),
                    }
                })
                .collect();

            predictions.sort_by(|a, b| {
                b.fine_tuned_score
                    .cmp(&a.fine_tuned_score)
                    .then_with(|| b.count.cmp(&a.count))
                    .then_with(|| a.track.cmp(&b.track))
            });
            predictions.truncate(6);

            MarkovRecommendation {
                seed_track: seed_key.replacen(":::", " - ", 1),
                seed_album_image_url: seed_meta.and_then(|m| m.album_image_url.clone()),
                predictions,
                total_transitions_from_seed: total_from_seed,
                tuning_model: "HYBRID_BAYESIAN_FINE_TUNED".to_string(),
            }
        } else {
            let related = artist_harmonic_priors(&seed_artist.to_lowercase());
            let mut predictions: Vec<MarkovPrediction> = Vec::new();
            for &rel_art in related {
                if let Some(matched_songs) = artist_tracks_map.get(rel_art) {
                    for s_key in matched_songs.iter().take(2) {
                        let mut parts = s_key.splitn(2, ":::");
                        let t_name = parts.next().unwrap_or("").to_string();
                        let a_name = parts.next().unwrap_or("").to_string();
                        let meta = track_metadata_map.get(s_key);
                        predictions.push(MarkovPrediction {
                            track: t_name,
                            artist: a_name,
                            probability: 65,
                            count: 1,
                            confidence: "Emerging".to_string(),
                            fine_tuned_score: 65,
                            album_image_url: meta.and_then(|m| m.album_image_url.clone()),
                            spotify_uri: meta.and_then(|m| m.spotify_uri.clone()),
                        });
                    }
                }
            }
            predictions.truncate(6);

            MarkovRecommendation {
                seed_track: seed_key.replacen(":::", " - ", 1),
                seed_album_image_url: seed_meta.and_then(|m| m.album_image_url.clone()),
                predictions,
                total_transitions_from_seed: 0,
                tuning_model: "COLD_START_BASE_PRIOR".to_string(),
            }
        }
    });

    let tuning_status = if total_transitions_count > 100 {
        "Bayesian Fine-Tuned on Personal Catalog"
    } else {
        "Cold-Start Transfer Prior Active"
    };

    MarkovResult {
        summary: MarkovModelSummary {
            total_unique_tracks: unique_tracks_count,
            total_transitions: total_transitions_count,
            matrix_density,
            top_sequences,
            tuning_status: tuning_status.to_string(),
        },
        recommendation,
        top_track_list,
    }
}
