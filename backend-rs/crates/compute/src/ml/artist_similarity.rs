use std::collections::{HashMap, HashSet};

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};
use crate::time::{round_1, round_4};
use crate::types::{
    ArtistSimilarityResult, DateRangeFilter, PlayRecord, SimilarityCommunity, SimilarityEdge,
    SimilarityNode,
};

const SESSION_GAP_MS: i64 = 30 * 60 * 1000;
const VOCAB_LIMIT: usize = 120;
const GRAPH_NODE_LIMIT: usize = 24;

/// Session-based Artist Similarity Graph using Positive Pointwise Mutual Information (PPMI)
/// + Cosine Similarity + Weighted Label Propagation community detection.
pub fn run_artist_similarity(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> ArtistSimilarityResult {
    let mut filtered: Vec<&PlayRecord> = all_plays
        .iter()
        .filter(|p| {
            if let Some(dr) = date_range {
                if p.ts < dr.start || p.ts > dr.end {
                    return false;
                }
            }
            p.ms_played >= 20_000 && !p.master_metadata_album_artist_name.trim().is_empty()
        })
        .collect();

    if filtered.is_empty() {
        return ArtistSimilarityResult {
            nodes: Vec::new(),
            edges: Vec::new(),
            communities: Vec::new(),
            total_sessions_analyzed: 0,
            total_artists_evaluated: 0,
            algorithm: "SESSION_PPMI_COSINE_V1".to_string(),
        };
    }

    if !filtered.windows(2).all(|w| w[0].ts <= w[1].ts) {
        filtered.sort_by_key(|p| p.ts);
    }

    // 1. Aggregate artist play totals without per-play String allocations
    let mut artist_totals: FastHashMap<&str, (u64, u64)> = fast_map_with_capacity(2048);
    for p in &filtered {
        let name = p.master_metadata_album_artist_name.trim();
        let entry = artist_totals.entry(name).or_insert((0, 0));
        entry.0 += 1;
        entry.1 += p.ms_played as u64;
    }

    let mut ranked_artists: Vec<(&str, u64, u64)> = artist_totals
        .into_iter()
        .map(|(n, (plays, ms))| (n, plays, ms))
        .collect();
    ranked_artists.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));

    let vocab_artists: Vec<(String, u64, u64)> = ranked_artists
        .into_iter()
        .take(VOCAB_LIMIT)
        .map(|(n, plays, ms)| (n.to_string(), plays, ms))
        .collect();
    let vocab_size = vocab_artists.len();
    let artist_to_idx: HashMap<&str, usize> = vocab_artists
        .iter()
        .enumerate()
        .map(|(i, (name, _, _))| (name.as_str(), i))
        .collect();

    // 2. Segment into 30-minute listening sessions and count artist & pair occurrences
    let mut session_artist_counts = vec![0u64; vocab_size];
    let mut cooccurrence: HashMap<(usize, usize), u64> = HashMap::new();
    let mut total_sessions: usize = 0;

    let mut current_session: HashSet<usize> = HashSet::new();
    let mut prev_end_ts: Option<i64> = None;

    let mut flush_session = |sess: &mut HashSet<usize>| {
        if sess.is_empty() {
            return;
        }
        total_sessions += 1;
        // Skip mega-shuffle dumps (>35 unique artists in one burst) to keep signal clean
        if sess.len() <= 35 {
            let items: Vec<usize> = sess.iter().copied().collect();
            for &a in &items {
                session_artist_counts[a] += 1;
            }
            if items.len() >= 2 {
                for i in 0..items.len() {
                    for j in (i + 1)..items.len() {
                        let (lo, hi) = if items[i] < items[j] {
                            (items[i], items[j])
                        } else {
                            (items[j], items[i])
                        };
                        *cooccurrence.entry((lo, hi)).or_insert(0) += 1;
                    }
                }
            }
        }
        sess.clear();
    };

    for p in &filtered {
        if let Some(prev_end) = prev_end_ts {
            if p.ts - prev_end > SESSION_GAP_MS {
                flush_session(&mut current_session);
            }
        }
        if let Some(&idx) = artist_to_idx.get(p.master_metadata_album_artist_name.trim()) {
            current_session.insert(idx);
        }
        prev_end_ts = Some(p.ts + p.ms_played);
    }
    flush_session(&mut current_session);

    if total_sessions == 0 || vocab_size < 2 {
        return ArtistSimilarityResult {
            nodes: Vec::new(),
            edges: Vec::new(),
            communities: Vec::new(),
            total_sessions_analyzed: total_sessions,
            total_artists_evaluated: vocab_size,
            algorithm: "SESSION_PPMI_COSINE_V1".to_string(),
        };
    }

    // 3. Build Positive Pointwise Mutual Information (PPMI) vectors across vocab
    let total_sess_f = total_sessions as f64;
    let mut ppmi_rows: Vec<HashMap<usize, f64>> = vec![HashMap::new(); vocab_size];

    for (&(i, j), &co_cnt) in &cooccurrence {
        if co_cnt < 2 {
            continue;
        }
        let pi = session_artist_counts[i] as f64 / total_sess_f;
        let pj = session_artist_counts[j] as f64 / total_sess_f;
        let pij = co_cnt as f64 / total_sess_f;
        if pi > 0.0 && pj > 0.0 && pij > 0.0 {
            let pmi = (pij / (pi * pj)).ln();
            if pmi > 0.0 {
                ppmi_rows[i].insert(j, pmi);
                ppmi_rows[j].insert(i, pmi);
            }
        }
    }

    let row_norms: Vec<f64> = ppmi_rows
        .iter()
        .map(|row| row.values().map(|v| v * v).sum::<f64>().sqrt())
        .collect();

    let node_count = vocab_size.min(GRAPH_NODE_LIMIT);

    // 4. Compute Cosine Similarity on PPMI vectors among the top GRAPH_NODE_LIMIT artists
    let mut pair_scores: Vec<(usize, usize, f64, u64, f64)> = Vec::new();
    for i in 0..node_count {
        for j in (i + 1)..node_count {
            let norm_prod = row_norms[i] * row_norms[j];
            let co_cnt = cooccurrence.get(&(i, j)).copied().unwrap_or(0);
            let direct_ppmi = ppmi_rows[i].get(&j).copied().unwrap_or(0.0);
            if norm_prod <= 0.0 && direct_ppmi <= 0.0 {
                continue;
            }
            let mut dot = 0.0f64;
            if norm_prod > 0.0 {
                let (smaller, larger) = if ppmi_rows[i].len() <= ppmi_rows[j].len() {
                    (&ppmi_rows[i], &ppmi_rows[j])
                } else {
                    (&ppmi_rows[j], &ppmi_rows[i])
                };
                for (&k, &v) in smaller {
                    if let Some(&v2) = larger.get(&k) {
                        dot += v * v2;
                    }
                }
            }
            let cosine = if norm_prod > 0.0 {
                (dot / norm_prod).clamp(0.0, 1.0)
            } else {
                0.0
            };
            // Blend cosine similarity with direct session affinity so strong direct pairs shine
            let direct_signal = (direct_ppmi / 3.0).clamp(0.0, 1.0);
            let combined = (cosine * 0.65 + direct_signal * 0.35).clamp(0.0, 1.0);
            if combined >= 0.14 && (co_cnt >= 2 || cosine >= 0.25) {
                pair_scores.push((i, j, combined, co_cnt, direct_ppmi));
            }
        }
    }

    // Keep top 3 strongest edges per node (deduplicated) so graph stays visually readable
    let mut adj_candidates: Vec<Vec<(usize, f64, u64, f64)>> = vec![Vec::new(); node_count];
    for &(i, j, sim, co, ppmi) in &pair_scores {
        adj_candidates[i].push((j, sim, co, ppmi));
        adj_candidates[j].push((i, sim, co, ppmi));
    }

    let mut kept_pairs: HashMap<(usize, usize), (f64, u64, f64)> = HashMap::new();
    for (u, list) in adj_candidates.iter_mut().enumerate() {
        list.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        for &(v, sim, co, ppmi) in list.iter().take(3) {
            let key = if u < v { (u, v) } else { (v, u) };
            kept_pairs.entry(key).or_insert((sim, co, ppmi));
        }
    }

    // 5. Weighted Label Propagation (deterministic, 10 rounds) for listening communities
    let mut labels: Vec<usize> = (0..node_count).collect();
    let mut weighted_adj: Vec<Vec<(usize, f64)>> = vec![Vec::new(); node_count];
    for (&(u, v), &(sim, _, _)) in &kept_pairs {
        weighted_adj[u].push((v, sim));
        weighted_adj[v].push((u, sim));
    }

    for _ in 0..10 {
        let mut changed = false;
        for u in 0..node_count {
            if weighted_adj[u].is_empty() {
                continue;
            }
            let mut score_by_label: HashMap<usize, f64> = HashMap::new();
            for &(v, w) in &weighted_adj[u] {
                *score_by_label.entry(labels[v]).or_insert(0.0) += w;
            }
            if let Some((best_label, _)) = score_by_label.into_iter().max_by(|a, b| {
                a.1.partial_cmp(&b.1)
                    .unwrap_or(std::cmp::Ordering::Equal)
                    .then_with(|| b.0.cmp(&a.0))
            }) {
                if labels[u] != best_label {
                    labels[u] = best_label;
                    changed = true;
                }
            }
        }
        if !changed {
            break;
        }
    }

    // Compact community IDs ordered by total member plays
    let mut comm_members: HashMap<usize, Vec<usize>> = HashMap::new();
    for (idx, &lbl) in labels.iter().enumerate() {
        comm_members.entry(lbl).or_default().push(idx);
    }
    let mut sorted_comms: Vec<Vec<usize>> = comm_members.into_values().collect();
    sorted_comms.sort_by(|a, b| {
        let plays_a: u64 = a.iter().map(|&i| vocab_artists[i].1).sum();
        let plays_b: u64 = b.iter().map(|&i| vocab_artists[i].1).sum();
        plays_b.cmp(&plays_a)
    });

    let mut node_cluster_id = vec![0usize; node_count];
    let mut communities: Vec<SimilarityCommunity> = Vec::new();
    for (c_idx, mut members) in sorted_comms.into_iter().enumerate() {
        members.sort_by(|&a, &b| vocab_artists[b].1.cmp(&vocab_artists[a].1));
        for &m in &members {
            node_cluster_id[m] = c_idx;
        }
        if members.len() >= 2 {
            let member_set: HashSet<usize> = members.iter().copied().collect();
            let mut internal_sim_sum = 0.0f64;
            let mut internal_edges = 0u64;
            for (&(u, v), &(sim, _, _)) in &kept_pairs {
                if member_set.contains(&u) && member_set.contains(&v) {
                    internal_sim_sum += sim;
                    internal_edges += 1;
                }
            }
            let cohesion = if internal_edges > 0 {
                ((internal_sim_sum / internal_edges as f64) * 100.0).round() as u64
            } else {
                0
            };
            let anchor = vocab_artists[members[0]].0.clone();
            let artist_names: Vec<String> = members
                .iter()
                .map(|&i| vocab_artists[i].0.clone())
                .collect();
            communities.push(SimilarityCommunity {
                id: c_idx,
                label: format!("{anchor} Orbit"),
                anchor_artist: anchor,
                artists: artist_names,
                cohesion_score: cohesion.min(100),
            });
        }
    }
    communities.truncate(5);

    let mut nodes: Vec<SimilarityNode> = Vec::with_capacity(node_count);
    for i in 0..node_count {
        let (ref name, plays, ms) = vocab_artists[i];
        let mut best_neighbor: Option<(String, f64)> = None;
        for &(v, w) in &weighted_adj[i] {
            if best_neighbor.as_ref().map(|b| w > b.1).unwrap_or(true) {
                best_neighbor = Some((vocab_artists[v].0.clone(), w));
            }
        }
        nodes.push(SimilarityNode {
            id: name.clone(),
            name: name.clone(),
            plays,
            hours: round_1(ms as f64 / 3_600_000.0),
            cluster_id: node_cluster_id[i],
            degree: weighted_adj[i].len(),
            top_neighbor: best_neighbor.as_ref().map(|b| b.0.clone()),
            top_score: best_neighbor.map(|b| round_4(b.1)).unwrap_or(0.0),
        });
    }

    let mut edges: Vec<SimilarityEdge> = kept_pairs
        .into_iter()
        .map(|((u, v), (sim, co, ppmi))| SimilarityEdge {
            source: vocab_artists[u].0.clone(),
            target: vocab_artists[v].0.clone(),
            similarity: round_4(sim),
            co_occurrences: co,
            ppmi: round_1(ppmi),
        })
        .collect();
    edges.sort_by(|a, b| {
        b.similarity
            .partial_cmp(&a.similarity)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    ArtistSimilarityResult {
        nodes,
        edges,
        communities,
        total_sessions_analyzed: total_sessions,
        total_artists_evaluated: vocab_size,
        algorithm: "SESSION_PPMI_COSINE_V1".to_string(),
    }
}
