use crate::fast_hash::{fast_map_with_capacity, fast_set_with_capacity, FastHashMap, FastHashSet};
use crate::time::round_4;
use crate::types::{
    DateRangeFilter, MarkovModelSummary, MarkovPrediction, MarkovRecommendation, MarkovResult,
    MarkovSequence, PlayRecord,
};

const SESSION_GAP_MS: i64 = 25 * 60 * 1000;
const TOP_SEED_LIMIT: usize = 200;

struct InternedTrack<'a> {
    track: &'a str,
    artist: &'a str,
    album_image_url: Option<&'a str>,
    spotify_uri: Option<&'a str>,
}

#[inline]
fn pack_edge(from: u32, to: u32) -> u64 {
    ((from as u64) << 32) | (to as u64)
}

#[inline]
fn unpack_edge(edge: u64) -> (u32, u32) {
    ((edge >> 32) as u32, edge as u32)
}

/// Builds a 1st-order Markov transition matrix paired with a lazily-computed data-driven
/// session co-occurrence fallback (zero hardcoded artist lists) and a lean top-200 seed catalog.
///
/// Uses `FastHashMap` track interning + contiguous `Vec<u64>` sorted edge run-length encoding
/// so 125k+ play histories execute in ~20–40ms inside Cloudflare Workers WASM.
pub fn build_transition_matrix(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    seed_track_query: Option<&str>,
) -> MarkovResult {
    let mut filtered: Vec<&PlayRecord> = Vec::with_capacity(all_plays.len());
    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        if p.ms_played >= 20_000
            && !p.master_metadata_track_name.trim().is_empty()
            && !p.master_metadata_album_artist_name.trim().is_empty()
        {
            filtered.push(p);
        }
    }

    if !filtered.windows(2).all(|w| w[0].ts <= w[1].ts) {
        filtered.sort_unstable_by_key(|p| p.ts);
    }

    let mut track_to_id: FastHashMap<(&str, &str), u32> = fast_map_with_capacity(8192);
    let mut tracks: Vec<InternedTrack<'_>> = Vec::with_capacity(8192);
    let mut track_outgoing_counts: Vec<u64> = Vec::with_capacity(8192);
    let mut raw_edges: Vec<u64> = Vec::with_capacity(filtered.len());

    let mut prev_play: Option<(i64, u32)> = None;

    for play in &filtered {
        let track_name = play.master_metadata_track_name.trim();
        let artist_name = play.master_metadata_album_artist_name.trim();

        let track_id = if let Some(&id) = track_to_id.get(&(track_name, artist_name)) {
            let meta = &mut tracks[id as usize];
            if meta.album_image_url.is_none() {
                meta.album_image_url = play.album_image_url.as_deref().filter(|s| !s.is_empty());
            }
            if meta.spotify_uri.is_none() {
                meta.spotify_uri = play.spotify_track_uri.as_deref().filter(|s| !s.is_empty());
            }
            id
        } else {
            let id = tracks.len() as u32;
            track_to_id.insert((track_name, artist_name), id);
            tracks.push(InternedTrack {
                track: track_name,
                artist: artist_name,
                album_image_url: play.album_image_url.as_deref().filter(|s| !s.is_empty()),
                spotify_uri: play.spotify_track_uri.as_deref().filter(|s| !s.is_empty()),
            });
            track_outgoing_counts.push(0);
            id
        };

        if let Some((prev_end_ts, from_id)) = prev_play {
            if play.ts - prev_end_ts <= SESSION_GAP_MS && from_id != track_id {
                track_outgoing_counts[from_id as usize] += 1;
                raw_edges.push(pack_edge(from_id, track_id));
            }
        }
        prev_play = Some((play.ts + play.ms_played, track_id));
    }

    let total_transitions_count = raw_edges.len() as u64;
    raw_edges.sort_unstable();

    let unique_tracks_count = track_outgoing_counts.iter().filter(|&&c| c > 0).count();
    let matrix_density = if unique_tracks_count > 1 {
        round_4(
            total_transitions_count as f64
                / (unique_tracks_count * (unique_tracks_count - 1)) as f64,
        )
    } else {
        0.0
    };

    // Single linear run-length scan over sorted packed edges to extract top recurring sequences
    let mut top_seq_pairs: Vec<(u32, u32, u64)> = Vec::new();
    let mut i = 0;
    while i < raw_edges.len() {
        let edge = raw_edges[i];
        let mut j = i + 1;
        while j < raw_edges.len() && raw_edges[j] == edge {
            j += 1;
        }
        let count = (j - i) as u64;
        if count >= 2 {
            let (from_id, to_id) = unpack_edge(edge);
            top_seq_pairs.push((from_id, to_id, count));
        }
        i = j;
    }

    top_seq_pairs.sort_by(|a, b| {
        b.2.cmp(&a.2)
            .then_with(|| tracks[a.0 as usize].track.cmp(tracks[b.0 as usize].track))
            .then_with(|| tracks[a.1 as usize].track.cmp(tracks[b.1 as usize].track))
    });
    top_seq_pairs.truncate(10);
    let top_sequences: Vec<MarkovSequence> = top_seq_pairs
        .into_iter()
        .map(|(from_id, to_id, count)| MarkovSequence {
            sequence: format!(
                "{} -> {}",
                tracks[from_id as usize].track, tracks[to_id as usize].track
            ),
            count,
        })
        .collect();

    let mut top_track_ids: Vec<(u32, u64)> = track_outgoing_counts
        .iter()
        .enumerate()
        .filter(|(_, &cnt)| cnt > 0)
        .map(|(id, &cnt)| (id as u32, cnt))
        .collect();
    top_track_ids.sort_by(|a, b| {
        b.1.cmp(&a.1)
            .then_with(|| tracks[a.0 as usize].track.cmp(tracks[b.0 as usize].track))
            .then_with(|| tracks[a.0 as usize].artist.cmp(tracks[b.0 as usize].artist))
    });

    let top_track_list: Vec<String> = top_track_ids
        .iter()
        .take(TOP_SEED_LIMIT)
        .map(|&(id, _)| {
            let t = &tracks[id as usize];
            format!("{}:::{}", t.track, t.artist)
        })
        .collect();

    let seed = seed_track_query
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| top_track_list.first().cloned());

    let recommendation = seed.map(|seed_key| {
        let mut seed_parts = seed_key.splitn(2, ":::");
        let seed_track_str = seed_parts.next().unwrap_or("").trim();
        let seed_artist_str = seed_parts.next().unwrap_or("").trim();
        let seed_id = track_to_id.get(&(seed_track_str, seed_artist_str)).copied();
        let seed_meta = seed_id.map(|id| &tracks[id as usize]);

        // O(log E) binary search into sorted `raw_edges` for seed_id's outgoing transitions
        let mut outgoing: Vec<(u32, u64)> = Vec::new();
        if let Some(sid) = seed_id {
            if track_outgoing_counts[sid as usize] > 0 {
                let lo_key = pack_edge(sid, 0);
                let hi_key = pack_edge(sid, u32::MAX);
                let start = raw_edges.partition_point(|&e| e < lo_key);
                let mut idx = start;
                while idx < raw_edges.len() && raw_edges[idx] <= hi_key {
                    let edge = raw_edges[idx];
                    let mut end = idx + 1;
                    while end < raw_edges.len() && raw_edges[end] == edge {
                        end += 1;
                    }
                    outgoing.push((edge as u32, (end - idx) as u64));
                    idx = end;
                }
            }
        }

        if !outgoing.is_empty() {
            let total_from_seed: u64 = outgoing.iter().map(|&(_, c)| c).sum();
            let unique_next = outgoing.len() as f64;
            let mut predictions: Vec<MarkovPrediction> = outgoing
                .into_iter()
                .map(|(to_id, cnt)| {
                    let meta = &tracks[to_id as usize];
                    let user_prob = cnt as f64 / total_from_seed.max(1) as f64;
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
                        track: meta.track.to_string(),
                        artist: meta.artist.to_string(),
                        probability: ((user_prob * 100.0).round() as u64).min(100),
                        count: cnt,
                        confidence: confidence.to_string(),
                        fine_tuned_score,
                        album_image_url: meta.album_image_url.map(str::to_string),
                        spotify_uri: meta.spotify_uri.map(str::to_string),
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
                seed_album_image_url: seed_meta.and_then(|m| m.album_image_url.map(str::to_string)),
                predictions,
                total_transitions_from_seed: total_from_seed,
                tuning_model: "FIRST_ORDER_MARKOV_LAPLACE".to_string(),
            }
        } else {
            let predictions = compute_session_cooccurrence_fallback(
                &filtered,
                seed_artist_str,
                seed_track_str,
            );

            MarkovRecommendation {
                seed_track: seed_key.replacen(":::", " - ", 1),
                seed_album_image_url: seed_meta.and_then(|m| m.album_image_url.map(str::to_string)),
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

/// Computes session co-occurrence ONLY for `seed_artist` (O(N) linear scan, never O(N * k^2)).
fn compute_session_cooccurrence_fallback<'a>(
    filtered: &[&'a PlayRecord],
    seed_artist_str: &str,
    seed_track_str: &str,
) -> Vec<MarkovPrediction> {
    if seed_artist_str.is_empty() {
        return Vec::new();
    }

    let mut cooc_with_seed: FastHashMap<&'a str, u64> = fast_map_with_capacity(256);
    let mut artist_top_track: FastHashMap<&'a str, FastHashMap<&'a str, (u64, Option<&'a str>, Option<&'a str>)>> =
        fast_map_with_capacity(512);

    let mut session_artists: FastHashSet<&'a str> = fast_set_with_capacity(32);
    let mut session_has_seed = false;
    let mut prev_end: Option<i64> = None;

    let flush = |sess: &mut FastHashSet<&'a str>,
                 has_seed: &mut bool,
                 cooc: &mut FastHashMap<&'a str, u64>| {
        if *has_seed && sess.len() >= 2 && sess.len() <= 25 {
            for &art in sess.iter() {
                if !art.eq_ignore_ascii_case(seed_artist_str) {
                    *cooc.entry(art).or_insert(0) += 1;
                }
            }
        }
        sess.clear();
        *has_seed = false;
    };

    for play in filtered {
        let art = play.master_metadata_album_artist_name.trim();
        let trk = play.master_metadata_track_name.trim();

        if let Some(pe) = prev_end {
            if play.ts - pe > SESSION_GAP_MS {
                flush(&mut session_artists, &mut session_has_seed, &mut cooc_with_seed);
            }
        }
        if art.eq_ignore_ascii_case(seed_artist_str) {
            session_has_seed = true;
        }
        session_artists.insert(art);
        prev_end = Some(play.ts + play.ms_played);

        let entry = artist_top_track
            .entry(art)
            .or_default()
            .entry(trk)
            .or_insert((0, None, None));
        entry.0 += 1;
        if entry.1.is_none() {
            entry.1 = play.album_image_url.as_deref().filter(|s| !s.is_empty());
        }
        if entry.2.is_none() {
            entry.2 = play.spotify_track_uri.as_deref().filter(|s| !s.is_empty());
        }
    }
    flush(&mut session_artists, &mut session_has_seed, &mut cooc_with_seed);

    let mut ranked: Vec<(&str, u64)> = cooc_with_seed.into_iter().collect();
    ranked.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
    let max_cooc = ranked.first().map(|r| r.1).unwrap_or(1).max(1) as f64;

    let mut predictions: Vec<MarkovPrediction> = Vec::new();
    for (rel_artist, cooc_cnt) in ranked.into_iter().take(6) {
        if let Some(tracks_map) = artist_top_track.get(rel_artist) {
            if let Some((&best_trk, &(_, img, uri))) = tracks_map
                .iter()
                .filter(|(&t, _)| !(t == seed_track_str && rel_artist.eq_ignore_ascii_case(seed_artist_str)))
                .max_by(|a, b| a.1 .0.cmp(&b.1 .0).then_with(|| b.0.cmp(a.0)))
            {
                let score = (((cooc_cnt as f64 / max_cooc) * 75.0).round() as u64).clamp(15, 85);
                predictions.push(MarkovPrediction {
                    track: best_trk.to_string(),
                    artist: rel_artist.to_string(),
                    probability: score,
                    count: cooc_cnt,
                    confidence: if cooc_cnt >= 3 {
                        "Medium".to_string()
                    } else {
                        "Emerging".to_string()
                    },
                    fine_tuned_score: score,
                    album_image_url: img.map(str::to_string),
                    spotify_uri: uri.map(str::to_string),
                });
            }
        }
    }
    predictions.truncate(6);
    predictions
}
