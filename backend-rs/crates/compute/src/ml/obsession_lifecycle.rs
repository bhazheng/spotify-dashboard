use std::collections::BTreeMap;

use chrono::Datelike;

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};

use crate::time::{format_ymd, round_1, utc_datetime, MS_PER_DAY};
use crate::types::{
    DateRangeFilter, LifecycleStatus, MonthlyPlayCount, PlayRecord, TrackLifecycle,
};

struct LifecycleAcc<'a> {
    track_name: &'a str,
    artist_name: &'a str,
    uri: Option<&'a str>,
    plays: u64,
    ms: u64,
    first_time: i64,
    last_time: i64,
    /// Compact sorted-on-demand monthly counts (avoids 10k+ heap-allocated BTreeMaps).
    monthly_counts: Vec<(i32, u64)>,
}

impl<'a> LifecycleAcc<'a> {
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

/// Estimates true post-peak exponential decay half-life (days) by fitting
/// `ln(N(t) / N_peak) = -lambda * t` via zero-intercept OLS over calendar months after peak.
fn estimate_half_life_days(
    monthly_counts: &BTreeMap<i32, u64>,
    peak_idx: i32,
    peak_plays: u64,
    dataset_end_ym_idx: i32,
) -> u64 {
    let last_active_idx = monthly_counts.keys().next_back().copied().unwrap_or(peak_idx);
    let horizon_end = dataset_end_ym_idx.max(last_active_idx);
    let months_after = (horizon_end - peak_idx).max(0);

    if months_after == 0 || peak_plays == 0 {
        return 30;
    }

    let mut sum_t2 = 0.0f64;
    let mut sum_t_y = 0.0f64;
    let peak_f = peak_plays as f64;
    let max_window = months_after.min(36);

    for dt in 1..=max_window {
        let count = monthly_counts.get(&(peak_idx + dt)).copied().unwrap_or(0) as f64;
        let ratio = ((count + 0.25) / (peak_f + 0.25)).clamp(0.01, 1.0);
        let y = ratio.ln();
        let t = dt as f64;
        sum_t2 += t * t;
        sum_t_y += t * y;
    }

    if sum_t2 <= 0.0 {
        return 30;
    }
    let lambda = (-sum_t_y / sum_t2).max(0.012);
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
    let mut track_history: FastHashMap<(&str, &str), LifecycleAcc<'_>> = fast_map_with_capacity(4096);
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
        let track = p.master_metadata_track_name.as_str();
        let artist = p.master_metadata_album_artist_name.as_str();
        if track.is_empty() || artist.is_empty() {
            continue;
        }

        let ym_idx = ym_index_from_ts(p.ts);
        let item = track_history
            .entry((track, artist))
            .or_insert_with(|| LifecycleAcc {
                track_name: track,
                artist_name: artist,
                uri: p.spotify_track_uri.as_deref().filter(|s| !s.is_empty()),
                plays: 0,
                ms: 0,
                first_time: p.ts,
                last_time: p.ts,
                monthly_counts: Vec::with_capacity(4),
            });

        if item.uri.is_none() {
            item.uri = p.spotify_track_uri.as_deref().filter(|s| !s.is_empty());
        }

        item.plays += 1;
        item.ms += p.ms_played as u64;
        if p.ts < item.first_time {
            item.first_time = p.ts;
        }
        if p.ts > item.last_time {
            item.last_time = p.ts;
        }
        item.add_month(ym_idx);
    }

    if latest_ts == 0 {
        return Vec::new();
    }

    let ref_now_ms = if now_ms > latest_ts { latest_ts } else { now_ms };
    let dataset_end_idx = ym_index_from_ts(latest_ts);

    let mut candidates: Vec<LifecycleAcc<'_>> = track_history
        .into_values()
        .filter(|item| item.plays >= 10)
        .collect();
    candidates.sort_by(|a, b| {
        b.plays
            .cmp(&a.plays)
            .then_with(|| a.track_name.cmp(b.track_name))
    });
    candidates.truncate(25);

    let mut results: Vec<TrackLifecycle> = Vec::with_capacity(candidates.len());

    for item in candidates {
        // Build ordered BTreeMap only for the final top 25 tracks
        let monthly_map: BTreeMap<i32, u64> = item.monthly_counts.into_iter().collect();

        let mut peak_idx: i32 = 0;
        let mut peak_plays: u64 = 0;
        for (&m_idx, &count) in &monthly_map {
            if count > peak_plays {
                peak_plays = count;
                peak_idx = m_idx;
            }
        }

        let span_days = ((item.last_time - item.first_time) as f64 / MS_PER_DAY as f64).max(1.0);
        let days_since_last = ((ref_now_ms - item.last_time) as f64 / MS_PER_DAY as f64).max(0.0);

        let recent_calendar_plays: u64 = monthly_map
            .range((dataset_end_idx - 2)..)
            .map(|(_, &c)| c)
            .sum();
        let recent_monthly_avg = recent_calendar_plays as f64 / 3.0;

        let decay_raw =
            ((peak_plays as f64 - recent_monthly_avg) / peak_plays.max(1) as f64) * 100.0;
        let decay_rate = (decay_raw.round().clamp(0.0, 100.0)) as u64;
        let half_life_days =
            estimate_half_life_days(&monthly_map, peak_idx, peak_plays, dataset_end_idx);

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

        let monthly_timeline: Vec<MonthlyPlayCount> = monthly_map
            .into_iter()
            .map(|(m_idx, plays)| MonthlyPlayCount {
                month: format_ym_index(m_idx),
                plays,
            })
            .collect();

        results.push(TrackLifecycle {
            track_name: item.track_name.to_string(),
            artist_name: item.artist_name.to_string(),
            uri: item.uri.map(str::to_string),
            total_plays: item.plays,
            total_hours: round_1(item.ms as f64 / 3_600_000.0),
            first_played: format_ymd(&utc_datetime(item.first_time)),
            last_played: format_ymd(&utc_datetime(item.last_time)),
            peak_month: format_ym_index(peak_idx),
            peak_month_plays: peak_plays,
            half_life_days,
            decay_rate,
            status,
            monthly_timeline,
        });
    }

    results
}
