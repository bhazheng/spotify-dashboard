use std::collections::{BTreeMap, HashMap};

use crate::time::{format_ym, format_ymd, round_1, utc_datetime, MS_PER_DAY};
use crate::types::{
    DateRangeFilter, LifecycleStatus, MonthlyPlayCount, PlayRecord, TrackLifecycle,
};

struct LifecycleAcc {
    track_name: String,
    artist_name: String,
    uri: Option<String>,
    plays: u64,
    ms: u64,
    first_time: i64,
    last_time: i64,
    monthly_counts: BTreeMap<String, u64>,
}

/// Server-Side Half-Life Exponential Decay & Burnout Prediction.
pub fn run_obsession_lifecycle(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    now_ms: i64,
) -> Vec<TrackLifecycle> {
    let mut track_history: HashMap<(String, String), LifecycleAcc> = HashMap::new();

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        if p.ms_played < 25_000 {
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
        let ym = format_ym(&utc_datetime(p.ts));

        let item = track_history.entry(key).or_insert_with(|| LifecycleAcc {
            track_name: p.master_metadata_track_name.clone(),
            artist_name: p.master_metadata_album_artist_name.clone(),
            uri: p.spotify_track_uri.clone(),
            plays: 0,
            ms: 0,
            first_time: p.ts,
            last_time: p.ts,
            monthly_counts: BTreeMap::new(),
        });

        if item.uri.is_none() {
            if let Some(ref u) = p.spotify_track_uri {
                if !u.is_empty() {
                    item.uri = Some(u.clone());
                }
            }
        }

        item.plays += 1;
        item.ms += p.ms_played as u64;
        if p.ts < item.first_time {
            item.first_time = p.ts;
        }
        if p.ts > item.last_time {
            item.last_time = p.ts;
        }
        *item.monthly_counts.entry(ym).or_insert(0) += 1;
    }

    let mut results: Vec<TrackLifecycle> = Vec::new();

    for item in track_history.into_values() {
        if item.plays < 10 {
            continue;
        }

        let mut peak_month = String::new();
        let mut peak_plays: u64 = 0;
        for (m, &count) in &item.monthly_counts {
            if count > peak_plays {
                peak_plays = count;
                peak_month = m.clone();
            }
        }

        let span_days = ((item.last_time - item.first_time) as f64 / MS_PER_DAY as f64).max(1.0);
        let days_since_last = ((now_ms - item.last_time) as f64 / MS_PER_DAY as f64).max(0.0);

        let recent_plays: u64 = item.monthly_counts.values().rev().take(2).sum();
        let decay_raw =
            ((peak_plays as f64 - (recent_plays as f64 / 2.0)) / peak_plays.max(1) as f64) * 100.0;
        let decay_rate = (decay_raw.round().clamp(0.0, 100.0)) as u64;

        let status = if span_days > 300.0 && decay_rate < 40 {
            LifecycleStatus::Evergreen
        } else if days_since_last > 180.0 && item.plays >= 25 {
            LifecycleStatus::DormantLegend
        } else if decay_rate > 65 {
            LifecycleStatus::Decaying
        } else if decay_rate < 20 && recent_plays >= 5 {
            LifecycleStatus::Surging
        } else {
            LifecycleStatus::Peak
        };

        let monthly_timeline: Vec<MonthlyPlayCount> = item
            .monthly_counts
            .into_iter()
            .map(|(month, plays)| MonthlyPlayCount { month, plays })
            .collect();

        results.push(TrackLifecycle {
            track_name: item.track_name,
            artist_name: item.artist_name,
            uri: item.uri,
            total_plays: item.plays,
            total_hours: round_1(item.ms as f64 / 3_600_000.0),
            first_played: format_ymd(&utc_datetime(item.first_time)),
            last_played: format_ymd(&utc_datetime(item.last_time)),
            peak_month,
            peak_month_plays: peak_plays,
            half_life_days: (span_days / 2.0).round() as u64,
            decay_rate,
            status,
            monthly_timeline,
        });
    }

    results.sort_by(|a, b| {
        b.total_plays
            .cmp(&a.total_plays)
            .then_with(|| a.track_name.cmp(&b.track_name))
    });
    results.truncate(25);
    results
}
