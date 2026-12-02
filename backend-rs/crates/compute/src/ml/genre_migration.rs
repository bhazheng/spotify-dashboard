use std::collections::{BTreeMap, HashMap};

use crate::time::{format_year, utc_datetime};
use crate::types::{DateRangeFilter, EraArtistShare, EraMigrationNode, PlayRecord};

struct YearAcc {
    artist_counts: HashMap<String, u64>,
    total_plays: u64,
}

/// Server-Side Tectonic Shift & Music Identity Migration analysis.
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

        let unique_artists = entry.artist_counts.len();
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

        let diversity_index =
            (((unique_artists as f64 / entry.total_plays as f64) * 100.0 * 2.5).round() as u64)
                .min(100);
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
