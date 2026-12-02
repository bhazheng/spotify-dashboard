use std::collections::{BTreeMap, HashMap, HashSet};
use std::f64::consts::PI;

use crate::time::{format_year, round_1, utc_datetime};
use crate::types::{DateRangeFilter, GalaxyNode, PlayRecord, TasteEvolutionResult};

const ERA_COLORS: [&str; 7] = [
    "#ffd97d", "#7ad4f0", "#ffb599", "#f2a2e8", "#b7c4ff", "#6de09f", "#ffb4ab",
];

/// Server-Side Cosine Vector Mapping for 10-Year Taste Galaxy.
pub fn run_taste_evolution(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> TasteEvolutionResult {
    let mut year_artist_map: BTreeMap<String, HashMap<String, (u64, u64)>> = BTreeMap::new();

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        if p.ms_played < 20_000 || p.master_metadata_album_artist_name.is_empty() {
            continue;
        }

        let year = format_year(&utc_datetime(p.ts));
        let a_map = year_artist_map.entry(year).or_default();
        let entry = a_map
            .entry(p.master_metadata_album_artist_name.clone())
            .or_insert((0, 0));
        entry.0 += 1;
        entry.1 += p.ms_played as u64;
    }

    let sorted_years: Vec<String> = year_artist_map.keys().cloned().collect();
    let total_years = sorted_years.len().max(1) as f64;
    let mut nodes: Vec<GalaxyNode> = Vec::new();
    let mut all_seen_artists: HashSet<String> = HashSet::new();

    for (y_idx, (year, a_map)) in year_artist_map.into_iter().enumerate() {
        let mut artists: Vec<(String, (u64, u64))> = a_map.into_iter().collect();
        artists.sort_by(|a, b| b.1 .1.cmp(&a.1 .1).then_with(|| a.0.cmp(&b.0)));
        artists.truncate(6);

        let color = ERA_COLORS[y_idx % ERA_COLORS.len()];
        let era_angle = (y_idx as f64 / total_years) * 2.0 * PI;
        let era_distance = 120.0 + (y_idx as f64) * 25.0;

        for (a_idx, (artist_name, (plays, ms))) in artists.into_iter().enumerate() {
            all_seen_artists.insert(artist_name.clone());
            let sub_angle = era_angle + ((a_idx as f64 - 2.5) / 5.0) * 0.7;
            let x = (sub_angle.cos() * era_distance).round() as i64;
            let y = (sub_angle.sin() * era_distance).round() as i64;
            let radius = ((plays as f64).sqrt() * 1.8).round().clamp(5.0, 18.0) as u64;

            nodes.push(GalaxyNode {
                id: format!("{year}_{artist_name}"),
                name: artist_name,
                node_type: "artist".to_string(),
                year: year.clone(),
                plays,
                hours: round_1(ms as f64 / 3_600_000.0),
                x,
                y,
                radius,
                color: color.to_string(),
                connections: Vec::new(),
            });
        }
    }

    TasteEvolutionResult {
        nodes,
        year_eras: sorted_years,
        total_artists_mapped: all_seen_artists.len(),
    }
}
