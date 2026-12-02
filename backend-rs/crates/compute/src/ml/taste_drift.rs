use std::collections::{BTreeMap, HashSet};

use chrono::Datelike;

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};
use crate::time::{round_1, utc_datetime};
use crate::types::{
    DateRangeFilter, DriftArtistShift, DriftPeriodPoint, PlayRecord, TasteDriftResult,
    TastePivotPoint,
};

struct PeriodBucket<'a> {
    artist_counts: FastHashMap<&'a str, u64>,
    total_plays: u64,
}

/// Exact Jensen-Shannon Divergence (base 2, bounded in [0.0, 1.0]) between two discrete
/// artist probability distributions.
fn jensen_shannon_divergence(
    prev: &FastHashMap<&str, u64>,
    prev_total: u64,
    curr: &FastHashMap<&str, u64>,
    curr_total: u64,
) -> f64 {
    if prev_total == 0 || curr_total == 0 {
        return 0.0;
    }
    let pt = prev_total as f64;
    let ct = curr_total as f64;
    let mut keys: HashSet<&str> = HashSet::with_capacity(prev.len() + curr.len());
    for &k in prev.keys() {
        keys.insert(k);
    }
    for &k in curr.keys() {
        keys.insert(k);
    }

    let mut jsd = 0.0f64;
    for k in keys {
        let p = prev.get(k).copied().unwrap_or(0) as f64 / pt;
        let q = curr.get(k).copied().unwrap_or(0) as f64 / ct;
        let m = 0.5 * (p + q);
        if p > 0.0 && m > 0.0 {
            jsd += 0.5 * p * (p / m).log2();
        }
        if q > 0.0 && m > 0.0 {
            jsd += 0.5 * q * (q / m).log2();
        }
    }
    jsd.clamp(0.0, 1.0)
}

/// Pielou's Evenness Index (`H / ln(K)`) in `0..=100`: measures how evenly listening
/// is distributed across artists in a quarter without saturating at 100% on high-volume quarters.
fn normalized_entropy(counts: &FastHashMap<&str, u64>, total: u64) -> u64 {
    let k = counts.len();
    if total <= 1 || k <= 1 {
        return 0;
    }
    let tf = total as f64;
    let mut h = 0.0f64;
    for &c in counts.values() {
        if c > 0 {
            let p = c as f64 / tf;
            h -= p * p.ln();
        }
    }
    let max_h = (k as f64).ln().max(1.0);
    ((h / max_h) * 100.0).round().clamp(0.0, 100.0) as u64
}

/// Rolling Quarterly Taste Drift & Change-Point Detection using Jensen-Shannon Divergence
/// and Z-score pivot thresholding across the user's full history.
pub fn run_taste_drift(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> TasteDriftResult {
    let mut buckets: BTreeMap<(i32, u32), PeriodBucket<'_>> = BTreeMap::new();

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        let artist = p.master_metadata_album_artist_name.trim();
        if p.ms_played < 20_000 || artist.is_empty() {
            continue;
        }

        let dt = utc_datetime(p.ts);
        let quarter = ((dt.month() - 1) / 3) + 1;
        let period_key = (dt.year(), quarter);

        let bucket = buckets.entry(period_key).or_insert_with(|| PeriodBucket {
            artist_counts: fast_map_with_capacity(256),
            total_plays: 0,
        });
        *bucket.artist_counts.entry(artist).or_insert(0) += 1;
        bucket.total_plays += 1;
    }

    let min_bucket_plays: u64 = if all_plays.len() >= 1_000 { 25 } else { 4 };
    let valid_periods: Vec<(String, PeriodBucket<'_>)> = buckets
        .into_iter()
        .filter(|(_, b)| b.total_plays >= min_bucket_plays)
        .map(|((year, quarter), b)| (format!("{year:04}-Q{quarter}"), b))
        .collect();

    if valid_periods.is_empty() {
        return TasteDriftResult {
            periods: Vec::new(),
            pivots: Vec::new(),
            average_drift: 0,
            stability_score: 100,
            most_volatile_period: None,
            algorithm: "JENSEN_SHANNON_DIVERGENCE_V1".to_string(),
        };
    }

    let mut raw_drifts: Vec<f64> = Vec::with_capacity(valid_periods.len());
    raw_drifts.push(0.0);
    for idx in 1..valid_periods.len() {
        let (_, prev) = &valid_periods[idx - 1];
        let (_, curr) = &valid_periods[idx];
        let jsd = jensen_shannon_divergence(
            &prev.artist_counts,
            prev.total_plays,
            &curr.artist_counts,
            curr.total_plays,
        );
        raw_drifts.push(jsd * 100.0);
    }

    // Compute mean & std across transition quarters (idx >= 1)
    let transition_drifts = if raw_drifts.len() > 1 {
        &raw_drifts[1..]
    } else {
        &raw_drifts[..]
    };
    let mean = if transition_drifts.is_empty() {
        0.0
    } else {
        transition_drifts.iter().sum::<f64>() / transition_drifts.len() as f64
    };
    let variance = if transition_drifts.len() > 1 {
        transition_drifts
            .iter()
            .map(|&x| (x - mean).powi(2))
            .sum::<f64>()
            / transition_drifts.len() as f64
    } else {
        0.0
    };
    let std_dev = variance.sqrt().max(1.0);

    // Build candidate pivots (Z-score >= 0.75, falling back to top 3 drift spikes)
    let mut pivot_candidates: Vec<(usize, f64)> = (1..valid_periods.len())
        .map(|idx| (idx, (raw_drifts[idx] - mean) / std_dev))
        .collect();
    pivot_candidates.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    let mut pivot_indices: HashSet<usize> = pivot_candidates
        .iter()
        .filter(|&&(_, z)| z >= 0.75)
        .take(5)
        .map(|&(idx, _)| idx)
        .collect();
    if pivot_indices.is_empty() {
        for &(idx, _) in pivot_candidates.iter().take(2) {
            if raw_drifts[idx] > 15.0 {
                pivot_indices.insert(idx);
            }
        }
    }

    let mut periods: Vec<DriftPeriodPoint> = Vec::with_capacity(valid_periods.len());
    let mut pivots: Vec<TastePivotPoint> = Vec::new();
    let mut most_volatile: Option<(String, u64)> = None;

    for (idx, (period, bucket)) in valid_periods.iter().enumerate() {
        let drift_score = raw_drifts[idx].round().clamp(0.0, 100.0) as u64;
        let entropy_score = normalized_entropy(&bucket.artist_counts, bucket.total_plays);
        let top_artist = bucket
            .artist_counts
            .iter()
            .max_by(|a, b| a.1.cmp(b.1).then_with(|| b.0.cmp(a.0)))
            .map(|(&k, _)| k.to_string())
            .unwrap_or_else(|| "Unknown".to_string());
        let is_pivot = pivot_indices.contains(&idx);

        if idx > 0 && most_volatile.as_ref().map(|m| drift_score > m.1).unwrap_or(true) {
            most_volatile = Some((period.clone(), drift_score));
        }

        periods.push(DriftPeriodPoint {
            period: period.clone(),
            plays: bucket.total_plays,
            drift_score,
            entropy_score,
            top_artist,
            is_pivot,
        });

        if is_pivot && idx > 0 {
            let (prev_period, prev_bucket) = &valid_periods[idx - 1];
            let mut all_artists: HashSet<&str> = HashSet::new();
            for &k in prev_bucket.artist_counts.keys() {
                all_artists.insert(k);
            }
            for &k in bucket.artist_counts.keys() {
                all_artists.insert(k);
            }

            let mut shifts: Vec<DriftArtistShift> = all_artists
                .into_iter()
                .map(|art| {
                    let prev_s = ((prev_bucket.artist_counts.get(art).copied().unwrap_or(0) as f64
                        / prev_bucket.total_plays.max(1) as f64)
                        * 1000.0)
                        .round() as i64;
                    let curr_s = ((bucket.artist_counts.get(art).copied().unwrap_or(0) as f64
                        / bucket.total_plays.max(1) as f64)
                        * 1000.0)
                        .round() as i64;
                    // Store share as integer tenths-of-percent or whole percent (0..100)
                    let prev_pct = ((prev_s as f64) / 10.0).round() as u64;
                    let curr_pct = ((curr_s as f64) / 10.0).round() as u64;
                    DriftArtistShift {
                        name: art.to_string(),
                        prev_share: prev_pct,
                        curr_share: curr_pct,
                        delta: curr_pct as i64 - prev_pct as i64,
                    }
                })
                .filter(|s| s.delta != 0)
                .collect();

            shifts.sort_by(|a, b| b.delta.cmp(&a.delta).then_with(|| b.curr_share.cmp(&a.curr_share)));
            let rising_artists: Vec<DriftArtistShift> = shifts
                .iter()
                .filter(|s| s.delta > 0)
                .take(3)
                .cloned()
                .collect();

            let mut exiting_artists: Vec<DriftArtistShift> = shifts
                .iter()
                .filter(|s| s.delta < 0)
                .cloned()
                .collect();
            exiting_artists.sort_by(|a, b| a.delta.cmp(&b.delta).then_with(|| b.prev_share.cmp(&a.prev_share)));
            exiting_artists.truncate(3);

            let summary = {
                let from_name = exiting_artists
                    .first()
                    .map(|a| a.name.as_str())
                    .unwrap_or("previous rotation");
                let to_name = rising_artists
                    .first()
                    .map(|a| a.name.as_str())
                    .unwrap_or("new favorites");
                format!(
                    "Major taste pivot ({drift_score}% JSD shift): rotated away from {from_name} toward {to_name}."
                )
            };
            let z_score = round_1((raw_drifts[idx] - mean) / std_dev);

            pivots.push(TastePivotPoint {
                period: period.clone(),
                previous_period: prev_period.clone(),
                drift_score,
                z_score,
                exiting_artists,
                rising_artists,
                summary,
            });
        }
    }

    pivots.sort_by(|a, b| b.drift_score.cmp(&a.drift_score));

    let average_drift = mean.round().clamp(0.0, 100.0) as u64;
    let stability_score = 100u64.saturating_sub(average_drift);

    TasteDriftResult {
        periods,
        pivots,
        average_drift,
        stability_score,
        most_volatile_period: most_volatile.map(|m| m.0),
        algorithm: "JENSEN_SHANNON_DIVERGENCE_V1".to_string(),
    }
}
