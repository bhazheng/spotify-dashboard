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

fn ym_to_index(ym: &str) -> i32 {
    let mut parts = ym.split('-');
    let y = parts.next().and_then(|s| s.parse::<i32>().ok()).unwrap_or(2020);
    let m = parts.next().and_then(|s| s.parse::<i32>().ok()).unwrap_or(1);
    y * 12 + (m - 1)
}

/// Estimates true post-peak exponential decay half-life (days) by fitting
/// `ln(N(t) / N_peak) = -lambda * t` via zero-intercept OLS over calendar months after peak.
fn estimate_half_life_days(
    monthly_counts: &BTreeMap<String, u64>,
    peak_month: &str,
    peak_plays: u64,
    dataset_end_ym_idx: i32,
) -> u64 {
    let peak_idx = ym_to_index(peak_month);
    let last_active_idx = monthly_counts
        .keys()
        .next_back()
        .map(|m| ym_to_index(m))
        .unwrap_or(peak_idx);
    let horizon_end = dataset_end_ym_idx.max(last_active_idx);
    let months_after = (horizon_end - peak_idx).max(0);

    if months_after == 0 || peak_plays == 0 {
        return 30;
    }

    let mut sum_t2 = 0.0f64;
    let mut sum_t_y = 0.0f64;
    let peak_f = peak_plays as f64;
    let max_window = months_after.min(36);

    // Map ym index -> plays for O(1) lookup across gap months
    let by_idx: HashMap<i32, u64> = monthly_counts
        .iter()
        .map(|(m, &c)| (ym_to_index(m), c))
        .collect();

    for dt in 1..=max_window {
        let count = by_idx.get(&(peak_idx + dt)).copied().unwrap_or(0) as f64;
        // Laplace-smoothed ratio so zero months contribute finite negative log-decay
        let ratio = ((count + 0.25) / (peak_f + 0.25)).clamp(0.01, 1.0);
        let y = ratio.ln(); // <= 0
        let t = dt as f64;
        sum_t2 += t * t;
        sum_t_y += t * y;
    }

    if sum_t2 <= 0.0 {
        return 30;
    }
    let lambda = (-sum_t_y / sum_t2).max(0.012); // per month
    let half_life_months = std::f64::consts::LN_2 / lambda;
    let days = (half_life_months * 30.4375).round() as u64;
    days.clamp(7, 1825)
}

/// Exponential Decay Half-Life & Burnout Prediction across full calendar timelines.
pub fn run_obsession_lifecycle(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    now_ms: i64,
) -> Vec<TrackLifecycle> {
    let mut track_history: HashMap<(String, String), LifecycleAcc> = HashMap::new();
    let mut latest_ts: i64 = 0;

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        if p.ts > latest_ts {
            latest_ts = p.ts;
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

    if latest_ts == 0 {
        return Vec::new();
    }

    let ref_now_ms = if now_ms > latest_ts { latest_ts } else { now_ms };
    let dataset_end_ym = format_ym(&utc_datetime(latest_ts));
    let dataset_end_idx = ym_to_index(&dataset_end_ym);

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
        let days_since_last = ((ref_now_ms - item.last_time) as f64 / MS_PER_DAY as f64).max(0.0);

        // Actual calendar recency: plays within the last 3 calendar months of the dataset
        let recent_calendar_plays: u64 = item
            .monthly_counts
            .iter()
            .filter(|(m, _)| dataset_end_idx - ym_to_index(m) <= 2)
            .map(|(_, &c)| c)
            .sum();
        let recent_monthly_avg = recent_calendar_plays as f64 / 3.0;

        let decay_raw =
            ((peak_plays as f64 - recent_monthly_avg) / peak_plays.max(1) as f64) * 100.0;
        let decay_rate = (decay_raw.round().clamp(0.0, 100.0)) as u64;
        let half_life_days =
            estimate_half_life_days(&item.monthly_counts, &peak_month, peak_plays, dataset_end_idx);

        let status = if span_days > 300.0 && decay_rate < 55 && days_since_last <= 120.0 {
            LifecycleStatus::Evergreen
        } else if days_since_last > 180.0 && item.plays >= 20 {
            LifecycleStatus::DormantLegend
        } else if decay_rate >= 70 {
            LifecycleStatus::Decaying
        } else if decay_rate < 30 && recent_calendar_plays >= 5 {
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
            half_life_days,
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
