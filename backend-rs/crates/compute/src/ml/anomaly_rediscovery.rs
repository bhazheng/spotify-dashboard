use std::collections::{BTreeSet, HashMap, HashSet};

use crate::time::{format_ym, round_1, utc_datetime};
use crate::types::{Artifact, ArtifactStatus, DateRangeFilter, PlayRecord};

struct TrackStat {
    track_name: String,
    artist_name: String,
    album_name: Option<String>,
    album_image_url: Option<String>,
    uri: String,
    total_plays: u64,
    total_ms: u64,
    monthly_counts: HashMap<String, u64>,
}

/// Historical Drop-Off Detector for Forgotten Gems across full multi-year catalogs,
/// ranked by drop-off severity weighted by historical obsession impact.
pub fn run_rediscovery(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> Vec<Artifact> {
    let mut track_stats: HashMap<(String, String), TrackStat> = HashMap::new();
    let mut all_months_set: BTreeSet<String> = BTreeSet::new();
    let mut has_plays = false;

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        has_plays = true;

        let ym = format_ym(&utc_datetime(p.ts));
        all_months_set.insert(ym.clone());

        if p.ms_played < 20_000 {
            continue;
        }
        if p.master_metadata_track_name.is_empty() || p.master_metadata_album_artist_name.is_empty()
        {
            continue;
        }

        let key = (
            p.master_metadata_track_name.clone(),
            p.master_metadata_album_artist_name.clone(),
        );
        let stat = track_stats.entry(key).or_insert_with(|| TrackStat {
            track_name: p.master_metadata_track_name.clone(),
            artist_name: p.master_metadata_album_artist_name.clone(),
            album_name: p.master_metadata_album_album_name.clone(),
            album_image_url: p.album_image_url.clone(),
            uri: p.spotify_track_uri.clone().unwrap_or_default(),
            total_plays: 0,
            total_ms: 0,
            monthly_counts: HashMap::new(),
        });

        stat.total_plays += 1;
        stat.total_ms += p.ms_played as u64;
        *stat.monthly_counts.entry(ym).or_insert(0) += 1;
        if stat.album_image_url.is_none() {
            if let Some(ref img) = p.album_image_url {
                if !img.is_empty() {
                    stat.album_image_url = Some(img.clone());
                }
            }
        }
    }

    if !has_plays || all_months_set.is_empty() {
        return Vec::new();
    }

    let all_months: Vec<String> = all_months_set.into_iter().collect();
    // Recent window: last 20% of timeline (at least 1 month, capped at 9 months on 10-year vaults)
    let recent_len = ((all_months.len() as f64 * 0.20).ceil() as usize).clamp(1, 9);
    let recent_cutoff_idx = all_months.len().saturating_sub(recent_len).max(1);
    let past_months: HashSet<&str> = all_months
        .iter()
        .take(recent_cutoff_idx)
        .map(String::as_str)
        .collect();
    let recent_months: HashSet<&str> = all_months
        .iter()
        .skip(recent_cutoff_idx)
        .map(String::as_str)
        .collect();

    let min_total_plays: u64 = if all_plays.len() >= 10_000 { 12 } else { 6 };

    let mut scored_findings: Vec<(f64, Artifact)> = Vec::new();

    for stat in track_stats.into_values() {
        if stat.total_plays < min_total_plays {
            continue;
        }

        let mut peak_count: u64 = 0;
        let mut peak_period = String::new();
        let mut past_plays: u64 = 0;
        let mut recent_plays: u64 = 0;

        for (ym, count) in &stat.monthly_counts {
            if *count > peak_count || (*count == peak_count && *ym < peak_period) {
                peak_count = *count;
                peak_period = ym.clone();
            }
            if past_months.contains(ym.as_str()) {
                past_plays += *count;
            } else if recent_months.contains(ym.as_str()) {
                recent_plays += *count;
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

            // Rank by drop-off severity * historical obsession weight (prefers true anthems over 6-play flukes)
            let impact_score = (dropoff_pct as f64 / 100.0)
                * (past_plays as f64)
                * (1.0 + (peak_count as f64).ln_1p() * 0.35);

            scored_findings.push((
                impact_score,
                Artifact {
                    track_name: stat.track_name,
                    artist_name: stat.artist_name,
                    album_name: stat.album_name,
                    album_image_url: stat.album_image_url,
                    peak_period,
                    peak_plays: peak_count,
                    recent_plays,
                    dropoff_pct,
                    total_plays: stat.total_plays,
                    total_hours: round_1(stat.total_ms as f64 / 3_600_000.0),
                    uri: stat.uri,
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
