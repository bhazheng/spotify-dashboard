use std::collections::BTreeMap;

use chrono::Datelike;

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};
use crate::time::utc_datetime;
use crate::types::{DateRangeFilter, EraArtistShare, EraMigrationNode, PlayRecord};

struct YearAcc<'a> {
    artist_counts: FastHashMap<&'a str, u64>,
    total_plays: u64,
}

/// Pielou's normalized Shannon Evenness (`H / ln(K)`) in `0..=100`, staying informative
/// across both high-volume and low-volume eras without saturating at 100%.
fn shannon_diversity_index(artist_counts: &FastHashMap<&str, u64>, total_plays: u64) -> u64 {
    let k = artist_counts.len();
    if total_plays <= 1 || k <= 1 {
        return 0;
    }
    let total_f = total_plays as f64;
    let mut entropy = 0.0f64;
    for &cnt in artist_counts.values() {
        if cnt > 0 {
            let p = cnt as f64 / total_f;
            entropy -= p * p.ln();
        }
    }
    let max_ref = (k as f64).ln().max(1.0);
    ((entropy / max_ref) * 100.0).round().clamp(0.0, 100.0) as u64
}

/// Multi-Year Era Migration & Shannon Entropy Diversity analysis.
pub fn run_genre_migration(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> Vec<EraMigrationNode> {
    let mut year_map: BTreeMap<i32, YearAcc<'_>> = BTreeMap::new();

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        let artist = p.master_metadata_album_artist_name.as_str();
        if p.ms_played < 20_000 || artist.is_empty() {
            continue;
        }

        let year = utc_datetime(p.ts).year();
        let entry = year_map.entry(year).or_insert_with(|| YearAcc {
            artist_counts: fast_map_with_capacity(512),
            total_plays: 0,
        });
        *entry.artist_counts.entry(artist).or_insert(0) += 1;
        entry.total_plays += 1;
    }

    let mut eras: Vec<EraMigrationNode> = Vec::new();
    for (year, entry) in year_map {
        if entry.total_plays < 15 {
            continue;
        }

        let diversity_index = shannon_diversity_index(&entry.artist_counts, entry.total_plays);
        let mut sorted_artists: Vec<(&str, u64)> = entry.artist_counts.into_iter().collect();
        sorted_artists.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(b.0)));
        sorted_artists.truncate(4);

        let top_artists: Vec<EraArtistShare> = sorted_artists
            .into_iter()
            .map(|(name, count)| EraArtistShare {
                name: name.to_string(),
                share: ((count as f64 / entry.total_plays as f64) * 100.0).round() as u64,
                plays: count,
            })
            .collect();

        let sound_dominance = top_artists
            .first()
            .map(|a| format!("{}-dominant Era", a.name))
            .unwrap_or_else(|| "Eclectic Phase".to_string());

        eras.push(EraMigrationNode {
            year: year.to_string(),
            top_artists,
            sound_dominance,
            diversity_index,
        });
    }

    eras
}
