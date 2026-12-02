use std::collections::{HashMap, HashSet};

use crate::time::round_4;
use crate::types::{
    DateRangeFilter, MarkovModelSummary, MarkovPrediction, MarkovRecommendation, MarkovResult,
    MarkovSequence, PlayRecord,
};

const SESSION_GAP_MS: i64 = 25 * 60 * 1000;
const TOP_SEED_LIMIT: usize = 200;

#[derive(Clone)]
struct TrackMeta {
    album_image_url: Option<String>,
    spotify_uri: Option<String>,
}

/// Builds a 1st-order Markov transition matrix paired with data-driven session
/// co-occurrence fallback (zero hardcoded artist lists) and a lean top-200 seed catalog.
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
    let mut artist_cooccurrence: HashMap<String, HashMap<String, u64>> = HashMap::new();
    let mut artist_top_tracks: HashMap<String, HashMap<String, u64>> = HashMap::new();

    let mut total_transitions_count: u64 = 0;

    // Track session-level artist sets for data-driven cold-start co-occurrence fallback
    let mut current_session_artists: HashSet<String> = HashSet::new();
    let mut prev_session_end: Option<i64> = None;

    let flush_session = |session_artists: &mut HashSet<String>,
                         cooc: &mut HashMap<String, HashMap<String, u64>>| {
        if session_artists.len() >= 2 && session_artists.len() <= 25 {
            let list: Vec<String> = session_artists.iter().cloned().collect();
            for i in 0..list.len() {
                for j in (i + 1)..list.len() {
                    *cooc
                        .entry(list[i].clone())
                        .or_default()
                        .entry(list[j].clone())
                        .or_insert(0) += 1;
                    *cooc
                        .entry(list[j].clone())
                        .or_default()
                        .entry(list[i].clone())
                        .or_insert(0) += 1;
                }
            }
        }
        session_artists.clear();
    };

    for play in &filtered {
        if play.ms_played < 20_000 {
            continue;
        }
        let artist_lower = play.master_metadata_album_artist_name.trim().to_lowercase();
        let track_name = play.master_metadata_track_name.trim();
        if artist_lower.is_empty() || track_name.is_empty() {
            continue;
        }

        if let Some(prev_end) = prev_session_end {
            if play.ts - prev_end > SESSION_GAP_MS {
                flush_session(&mut current_session_artists, &mut artist_cooccurrence);
            }
        }
        current_session_artists.insert(artist_lower.clone());
        prev_session_end = Some(play.ts + play.ms_played);

        let track_key = format!(
            "{}:::{}",
            track_name,
            play.master_metadata_album_artist_name.trim()
        );
        *artist_top_tracks
            .entry(artist_lower)
            .or_default()
            .entry(track_key.clone())
            .or_insert(0) += 1;

        if !track_metadata_map.contains_key(&track_key)
            && (play.album_image_url.is_some() || play.spotify_track_uri.is_some())
        {
            track_metadata_map.insert(
                track_key,
                TrackMeta {
                    album_image_url: play.album_image_url.clone(),
                    spotify_uri: play.spotify_track_uri.clone(),
                },
            );
        }
    }
    flush_session(&mut current_session_artists, &mut artist_cooccurrence);

    for pair in filtered.windows(2) {
        let current = pair[0];
        let next = pair[1];

        if current.ms_played < 20_000 || next.ms_played < 20_000 {
            continue;
        }
        if next.ts - (current.ts + current.ms_played) > SESSION_GAP_MS {
            continue;
        }

        let current_track = current.master_metadata_track_name.trim();
        let current_artist = current.master_metadata_album_artist_name.trim();
        let next_track = next.master_metadata_track_name.trim();
        let next_artist = next.master_metadata_album_artist_name.trim();
        if current_track.is_empty()
            || current_artist.is_empty()
            || next_track.is_empty()
            || next_artist.is_empty()
        {
            continue;
        }

        let from_key = format!("{current_track}:::{current_artist}");
        let to_key = format!("{next_track}:::{next_artist}");

        if from_key == to_key {
            continue;
        }

        *track_counts.entry(from_key.clone()).or_insert(0) += 1;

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
    // Cap seed list to top 200 tracks to avoid bloating JSON payloads (was 236 KB!)
    let top_track_list: Vec<String> = top_tracks_sorted
        .into_iter()
        .take(TOP_SEED_LIMIT)
        .map(|(k, _)| k)
        .collect();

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
            let unique_next = from_map.len() as f64;
            let mut predictions: Vec<MarkovPrediction> = from_map
                .iter()
                .map(|(to_key, &cnt)| {
                    let mut parts = to_key.splitn(2, ":::");
                    let t_name = parts.next().unwrap_or("").to_string();
                    let a_name = parts.next().unwrap_or("").to_string();
                    let meta = track_metadata_map.get(to_key);

                    let user_prob = cnt as f64 / total_from_seed.max(1) as f64;
                    // Laplace-smoothed transition confidence (bounded 1..=100)
                    let smoothed = ((cnt as f64 + 0.5)
                        / (total_from_seed as f64 + 0.5 * unique_next.max(2.0)))
                        .clamp(0.0, 1.0);
                    let fine_tuned_score = ((smoothed * 100.0).round() as u64).clamp(1, 100);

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
                        probability: ((user_prob * 100.0).round() as u64).min(100),
                        count: cnt,
                        confidence: confidence.to_string(),
                        fine_tuned_score,
                        album_image_url: meta.and_then(|m| m.album_image_url.clone()),
                        spotify_uri: meta.and_then(|m| m.spotify_uri.clone()),
                    }
                })
                .collect();

            predictions.sort_by(|a, b| {
                b.count
                    .cmp(&a.count)
                    .then_with(|| b.fine_tuned_score.cmp(&a.fine_tuned_score))
                    .then_with(|| a.track.cmp(&b.track))
            });
            predictions.truncate(6);

            MarkovRecommendation {
                seed_track: seed_key.replacen(":::", " - ", 1),
                seed_album_image_url: seed_meta.and_then(|m| m.album_image_url.clone()),
                predictions,
                total_transitions_from_seed: total_from_seed,
                tuning_model: "FIRST_ORDER_MARKOV_LAPLACE".to_string(),
            }
        } else {
            // Data-driven session co-occurrence fallback for unseen seeds
            let seed_art_lower = seed_artist.trim().to_lowercase();
            let mut predictions: Vec<MarkovPrediction> = Vec::new();
            if let Some(neighbors) = artist_cooccurrence.get(&seed_art_lower) {
                let mut ranked: Vec<(&String, u64)> =
                    neighbors.iter().map(|(k, &v)| (k, v)).collect();
                ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
                let max_cooc = ranked.first().map(|r| r.1).unwrap_or(1).max(1) as f64;

                for (rel_artist, cooc_cnt) in ranked.into_iter().take(6) {
                    if let Some(tracks_map) = artist_top_tracks.get(rel_artist) {
                        if let Some((best_key, _)) = tracks_map
                            .iter()
                            .filter(|(k, _)| *k != &seed_key)
                            .max_by(|a, b| a.1.cmp(b.1).then_with(|| b.0.cmp(a.0)))
                        {
                            let mut parts = best_key.splitn(2, ":::");
                            let t_name = parts.next().unwrap_or("").to_string();
                            let a_name = parts.next().unwrap_or("").to_string();
                            let meta = track_metadata_map.get(best_key);
                            let score =
                                (((cooc_cnt as f64 / max_cooc) * 75.0).round() as u64).clamp(15, 85);
                            predictions.push(MarkovPrediction {
                                track: t_name,
                                artist: a_name,
                                probability: score,
                                count: cooc_cnt,
                                confidence: if cooc_cnt >= 3 {
                                    "Medium".to_string()
                                } else {
                                    "Emerging".to_string()
                                },
                                fine_tuned_score: score,
                                album_image_url: meta.and_then(|m| m.album_image_url.clone()),
                                spotify_uri: meta.and_then(|m| m.spotify_uri.clone()),
                            });
                        }
                    }
                }
            }
            predictions.truncate(6);

            MarkovRecommendation {
                seed_track: seed_key.replacen(":::", " - ", 1),
                seed_album_image_url: seed_meta.and_then(|m| m.album_image_url.clone()),
                predictions,
                total_transitions_from_seed: 0,
                tuning_model: "SESSION_COOCCURRENCE_FALLBACK".to_string(),
            }
        }
    });

    let tuning_status = if total_transitions_count > 100 {
        "Laplace-Smoothed Markov Chain Active"
    } else {
        "Session Co-Occurrence Fallback Active"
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
