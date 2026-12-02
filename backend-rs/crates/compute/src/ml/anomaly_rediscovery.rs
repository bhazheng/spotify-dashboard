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

/// High-Performance Server-Side Isolation Anomaly Detector for Abandoned High-Obsession Gems.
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
    let recent_cutoff_idx = ((all_months.len() as f64 * 0.75).floor() as usize).max(1);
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

    let mut findings: Vec<Artifact> = Vec::new();

    for stat in track_stats.into_values() {
        if stat.total_plays < 6 {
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

        let allowed_recent = ((past_plays as f64 * 0.15).floor() as u64).max(1);
        if past_plays >= 5 && recent_plays <= allowed_recent {
            let raw_dropoff = (((past_plays - recent_plays) as f64 / past_plays.max(1) as f64)
                * 100.0)
                .round() as u64;
            let dropoff_pct = raw_dropoff.clamp(50, 100);

            let status = if dropoff_pct >= 95 && past_plays >= 15 {
                ArtifactStatus::ColdTurkey
            } else if dropoff_pct >= 85 {
                ArtifactStatus::BuriedTreasure
            } else if recent_plays == 0 {
                ArtifactStatus::SuddenDrop
            } else {
                ArtifactStatus::FadedAnthem
            };

            findings.push(Artifact {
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
            });
        }
    }

    findings.sort_by(|a, b| {
        b.dropoff_pct
            .cmp(&a.dropoff_pct)
            .then_with(|| b.total_plays.cmp(&a.total_plays))
            .then_with(|| a.track_name.cmp(&b.track_name))
    });
    findings.truncate(20);
    findings
}
