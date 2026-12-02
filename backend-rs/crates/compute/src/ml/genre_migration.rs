use std::collections::{BTreeMap, HashMap};

use crate::time::{format_year, utc_datetime};
use crate::types::{DateRangeFilter, EraArtistShare, EraMigrationNode, PlayRecord};

struct YearAcc {
    artist_counts: HashMap<String, u64>,
    total_plays: u64,
}

/// Pielou's normalized Shannon Evenness (`H / ln(K)`) in `0..=100`, staying informative
/// across both high-volume and low-volume eras without saturating at 100%.
fn shannon_diversity_index(artist_counts: &HashMap<String, u64>, total_plays: u64) -> u64 {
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
    let mut year_map: BTreeMap<String, YearAcc> = BTreeMap::new();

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
        let entry = year_map.entry(year).or_insert_with(|| YearAcc {
            artist_counts: HashMap::new(),
            total_plays: 0,
        });
        *entry
            .artist_counts
            .entry(p.master_metadata_album_artist_name.clone())
            .or_insert(0) += 1;
        entry.total_plays += 1;
    }

    let mut eras: Vec<EraMigrationNode> = Vec::new();
    for (year, entry) in year_map {
        if entry.total_plays < 15 {
            continue;
        }

        let diversity_index = shannon_diversity_index(&entry.artist_counts, entry.total_plays);
        let mut sorted_artists: Vec<EraArtistShare> = entry
            .artist_counts
            .into_iter()
            .map(|(name, count)| EraArtistShare {
                name,
                share: ((count as f64 / entry.total_plays as f64) * 100.0).round() as u64,
                plays: count,
            })
            .collect();
        sorted_artists.sort_by(|a, b| b.plays.cmp(&a.plays).then_with(|| a.name.cmp(&b.name)));
        sorted_artists.truncate(4);

        let sound_dominance = sorted_artists
            .first()
            .map(|a| format!("{}-dominant Era", a.name))
            .unwrap_or_else(|| "Eclectic Phase".to_string());

        eras.push(EraMigrationNode {
            year,
            top_artists: sorted_artists,
            sound_dominance,
            diversity_index,
        });
    }

    eras
}
