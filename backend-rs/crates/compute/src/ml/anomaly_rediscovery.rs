use std::collections::{BTreeSet, HashSet};

use chrono::Datelike;

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};

use crate::time::{round_1, utc_datetime};
use crate::types::{Artifact, ArtifactStatus, DateRangeFilter, PlayRecord};

struct TrackStat<'a> {
    track_name: &'a str,
    artist_name: &'a str,
    album_name: Option<&'a str>,
    album_image_url: Option<&'a str>,
    uri: &'a str,
    total_plays: u64,
    total_ms: u64,
    /// Compact monthly counts vec avoids 10k+ per-track HashMap allocations.
    monthly_counts: Vec<(i32, u64)>,
}

impl<'a> TrackStat<'a> {
    #[inline]
    fn add_month(&mut self, ym_idx: i32) {
        if let Some(last) = self.monthly_counts.last_mut() {
            if last.0 == ym_idx {
                last.1 += 1;
                return;
            }
        }
        if let Some(existing) = self.monthly_counts.iter_mut().find(|(m, _)| *m == ym_idx) {
            existing.1 += 1;
        } else {
            self.monthly_counts.push((ym_idx, 1));
        }
    }
}

#[inline]
fn ym_index_from_ts(ts_ms: i64) -> i32 {
    let dt = utc_datetime(ts_ms);
    dt.year() * 12 + (dt.month() as i32 - 1)
}

#[inline]
fn format_ym_index(idx: i32) -> String {
    let year = idx.div_euclid(12);
    let month = idx.rem_euclid(12) + 1;
    format!("{year:04}-{month:02}")
}

/// Historical Drop-Off Detector for Forgotten Gems across full multi-year catalogs,
/// ranked by drop-off severity weighted by historical obsession impact.
pub fn run_rediscovery(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> Vec<Artifact> {
    let mut track_stats: FastHashMap<(&str, &str), TrackStat<'_>> = fast_map_with_capacity(4096);
    let mut all_months_set: BTreeSet<i32> = BTreeSet::new();
    let mut has_plays = false;

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        has_plays = true;

        let ym_idx = ym_index_from_ts(p.ts);
        all_months_set.insert(ym_idx);

        if p.ms_played < 20_000 {
            continue;
        }
        let track = p.master_metadata_track_name.as_str();
        let artist = p.master_metadata_album_artist_name.as_str();
        if track.is_empty() || artist.is_empty() {
            continue;
        }

        let stat = track_stats
            .entry((track, artist))
            .or_insert_with(|| TrackStat {
                track_name: track,
                artist_name: artist,
                album_name: p.master_metadata_album_album_name.as_deref(),
                album_image_url: p.album_image_url.as_deref().filter(|s| !s.is_empty()),
                uri: p.spotify_track_uri.as_deref().unwrap_or(""),
                total_plays: 0,
                total_ms: 0,
                monthly_counts: Vec::with_capacity(4),
            });

        stat.total_plays += 1;
        stat.total_ms += p.ms_played as u64;
        stat.add_month(ym_idx);
        if stat.album_image_url.is_none() {
            stat.album_image_url = p.album_image_url.as_deref().filter(|s| !s.is_empty());
        }
        if stat.uri.is_empty() {
            if let Some(u) = p.spotify_track_uri.as_deref().filter(|s| !s.is_empty()) {
                stat.uri = u;
            }
        }
    }

    if !has_plays || all_months_set.is_empty() {
        return Vec::new();
    }

    let all_months: Vec<i32> = all_months_set.into_iter().collect();
    let recent_len = ((all_months.len() as f64 * 0.20).ceil() as usize).clamp(1, 9);
    let recent_cutoff_idx = all_months.len().saturating_sub(recent_len).max(1);
    let past_months: HashSet<i32> = all_months.iter().take(recent_cutoff_idx).copied().collect();
    let recent_months: HashSet<i32> = all_months.iter().skip(recent_cutoff_idx).copied().collect();

    let min_total_plays: u64 = if all_plays.len() >= 10_000 { 12 } else { 6 };

    let mut scored_findings: Vec<(f64, Artifact)> = Vec::new();

    for stat in track_stats.into_values() {
        if stat.total_plays < min_total_plays {
            continue;
        }

        let mut peak_count: u64 = 0;
        let mut peak_idx: i32 = i32::MAX;
        let mut past_plays: u64 = 0;
        let mut recent_plays: u64 = 0;

        for &(m_idx, count) in &stat.monthly_counts {
            if count > peak_count || (count == peak_count && m_idx < peak_idx) {
                peak_count = count;
                peak_idx = m_idx;
            }
            if past_months.contains(&m_idx) {
                past_plays += count;
            } else if recent_months.contains(&m_idx) {
                recent_plays += count;
            }
        }

        let allowed_recent = ((past_plays as f64 * 0.12).floor() as u64).max(1);
        if past_plays >= 5 && recent_plays <= allowed_recent {
            let raw_dropoff = (((past_plays - recent_plays) as f64 / past_plays.max(1) as f64)
                * 100.0)
                .round() as u64;
            let dropoff_pct = raw_dropoff.clamp(50, 100);

            let status = if dropoff_pct >= 98 && past_plays >= 20 {
                ArtifactStatus::ColdTurkey
            } else if dropoff_pct >= 90 {
                ArtifactStatus::BuriedTreasure
            } else if recent_plays == 0 {
                ArtifactStatus::SuddenDrop
            } else {
                ArtifactStatus::FadedAnthem
            };

            let impact_score = (dropoff_pct as f64 / 100.0)
                * (past_plays as f64)
                * (1.0 + (peak_count as f64).ln_1p() * 0.35);

            scored_findings.push((
                impact_score,
                Artifact {
                    track_name: stat.track_name.to_string(),
                    artist_name: stat.artist_name.to_string(),
                    album_name: stat.album_name.map(str::to_string),
                    album_image_url: stat.album_image_url.map(str::to_string),
                    peak_period: if peak_idx == i32::MAX {
                        String::new()
                    } else {
                        format_ym_index(peak_idx)
                    },
                    peak_plays: peak_count,
                    recent_plays,
                    dropoff_pct,
                    total_plays: stat.total_plays,
                    total_hours: round_1(stat.total_ms as f64 / 3_600_000.0),
                    uri: stat.uri.to_string(),
                    status,
                },
            ));
        }
    }

    scored_findings.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.1.total_plays.cmp(&a.1.total_plays))
            .then_with(|| a.1.track_name.cmp(&b.1.track_name))
    });
    scored_findings.into_iter().take(24).map(|(_, a)| a).collect()
}
