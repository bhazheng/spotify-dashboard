use std::collections::HashMap;
use std::f64::consts::TAU;

use chrono::{Datelike, Timelike};

use crate::time::offset_datetime;
use crate::types::{
    ClusterCharacteristics, ClusteringResult, ContextCluster, DateRangeFilter, DayDistPoint,
    HourlyDistPoint, PlayRecord, SampleArtist,
};

const MAX_SAMPLED_VECTORS: usize = 12_000;
const SESSION_GAP_MS: i64 = 30 * 60 * 1000;

const DAY_NAMES: [&str; 7] = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];

struct FeatureVector<'a> {
    ts: i64,
    hour: usize,
    day_of_week: usize,
    duration_sec: u64,
    is_weekend: bool,
    artist: &'a str,
    platform_category: &'static str,
    image_url: Option<&'a str>,
}

/// 7-dimensional feature point with circular (sin/cos) hour & day encodings so
/// midnight (23:00 ↔ 00:00) and week boundaries (Sat ↔ Sun) remain continuous.
type Point7 = [f64; 7];

#[inline]
fn squared_distance(a: &Point7, b: &Point7) -> f64 {
    let mut sum = 0.0;
    for i in 0..7 {
        let d = a[i] - b[i];
        sum += d * d;
    }
    sum
}

/// Deterministic K-Means++ (farthest-point max-min distance) seeding.
fn init_kmeans_plus_plus(points: &[Point7], k: usize) -> Vec<Point7> {
    let mut centroids = Vec::with_capacity(k);
    if points.is_empty() {
        return centroids;
    }

    // Start from the point closest to the global mean for deterministic stability
    let mut mean = [0.0f64; 7];
    for p in points {
        for d in 0..7 {
            mean[d] += p[d];
        }
    }
    let n = points.len() as f64;
    for m in &mut mean {
        *m /= n;
    }

    let first_idx = points
        .iter()
        .enumerate()
        .min_by(|(_, a), (_, b)| {
            squared_distance(a, &mean)
                .partial_cmp(&squared_distance(b, &mean))
                .unwrap_or(std::cmp::Ordering::Equal)
        })
        .map(|(i, _)| i)
        .unwrap_or(0);
    centroids.push(points[first_idx]);

    let mut min_dists: Vec<f64> = points
        .iter()
        .map(|p| squared_distance(p, &centroids[0]))
        .collect();

    while centroids.len() < k {
        let mut best_idx = 0usize;
        let mut best_dist = -1.0f64;
        for (i, &d) in min_dists.iter().enumerate() {
            if d > best_dist {
                best_dist = d;
                best_idx = i;
            }
        }
        let next_c = points[best_idx];
        centroids.push(next_c);
        for (i, p) in points.iter().enumerate() {
            let d = squared_distance(p, &next_c);
            if d < min_dists[i] {
                min_dists[i] = d;
            }
        }
    }

    centroids
}

struct SemanticClusterLabel {
    name: &'static str,
    description: &'static str,
    icon: &'static str,
    color: &'static str,
}

fn assign_semantic_label(
    night_owl: u64,
    weekend: u64,
    desktop: u64,
    mobile: u64,
    peak_hour: usize,
    used_names: &mut Vec<&'static str>,
) -> SemanticClusterLabel {
    let candidates: [(u64, SemanticClusterLabel); 6] = [
        (
            night_owl * 2 + if peak_hour >= 22 || peak_hour <= 4 { 40 } else { 0 },
            SemanticClusterLabel {
                name: "Nocturnal Odyssey",
                description: "Late-night immersion and atmospheric after-hours listening.",
                icon: "Moon",
                color: "var(--chart-5)",
            },
        ),
        (
            weekend * 2 + if weekend >= 60 { 30 } else { 0 },
            SemanticClusterLabel {
                name: "Weekend Vitality",
                description: "Leisure-driven weekend rotations and extended replay blocks.",
                icon: "Sun",
                color: "var(--chart-4)",
            },
        ),
        (
            desktop * 2 + if (9..=18).contains(&peak_hour) { 35 } else { 0 },
            SemanticClusterLabel {
                name: "Deep Focus & Flow",
                description: "Sustained desktop listening during active daytime work hours.",
                icon: "Laptop",
                color: "var(--chart-2)",
            },
        ),
        (
            mobile * 2 + if (7..=10).contains(&peak_hour) || (17..=20).contains(&peak_hour) { 30 } else { 0 },
            SemanticClusterLabel {
                name: "Daily Commute & Transit",
                description: "On-the-go mobile listening bursts and rhythmic transitions.",
                icon: "Music2",
                color: "var(--chart-1)",
            },
        ),
        (
            if (6..=12).contains(&peak_hour) { 95 } else { 25 },
            SemanticClusterLabel {
                name: "Morning Momentum",
                description: "Early-day soundtrack anchoring your morning routine.",
                icon: "Sun",
                color: "var(--chart-6)",
            },
        ),
        (
            if (17..=22).contains(&peak_hour) { 95 } else { 20 },
            SemanticClusterLabel {
                name: "Evening Unwind",
                description: "Post-work decompression and twilight listening sessions.",
                icon: "Moon",
                color: "var(--chart-3)",
            },
        ),
    ];

    let mut ranked: Vec<(u64, SemanticClusterLabel)> = candidates.into_iter().collect();
    ranked.sort_by(|a, b| b.0.cmp(&a.0));

    for (_, candidate) in ranked {
        if !used_names.contains(&candidate.name) {
            used_names.push(candidate.name);
            return candidate;
        }
    }

    SemanticClusterLabel {
        name: "Everyday Rotation",
        description: "Balanced cross-context listening woven through your week.",
        icon: "Music2",
        color: "var(--chart-1)",
    }
}

/// Fast Multi-Dimensional Contextual Clustering with K-Means (UTC default wrapper).
pub fn run_context_clustering(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    k: usize,
) -> ClusteringResult {
    run_context_clustering_with_tz(all_plays, date_range, k, 0)
}

/// Contextual K-Means++ clustering with circular time encoding, local timezone,
/// stratified full-history sampling (up to 12,000 plays), accurate cluster share
/// percentages (summing to 100%), and centroid-driven dynamic naming.
pub fn run_context_clustering_with_tz(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    k: usize,
    tz_offset_minutes: i32,
) -> ClusteringResult {
    let k = k.clamp(1, 6);
    let offset_ms = -(tz_offset_minutes as i64) * 60_000;

    let mut vectors: Vec<FeatureVector<'_>> = Vec::new();
    let mut hourly_counts: [u64; 24] = [0; 24];
    let mut day_counts: [u64; 7] = [0; 7];

    for play in all_plays {
        if let Some(dr) = date_range {
            if play.ts < dr.start || play.ts > dr.end {
                continue;
            }
        }
        if play.ms_played < 10_000 {
            continue;
        }

        let dt = offset_datetime(play.ts, offset_ms);
        let hour = (dt.hour() as usize).min(23);
        let day_of_week = (dt.weekday().num_days_from_sunday() as usize).min(6);
        let is_weekend = day_of_week == 0 || day_of_week == 6;

        let raw_platform = play.platform.as_deref().unwrap_or("other").to_lowercase();
        let platform_category = if raw_platform.contains("mac")
            || raw_platform.contains("win")
            || raw_platform.contains("desktop")
            || raw_platform.contains("web")
        {
            "desktop"
        } else if raw_platform.contains("ios")
            || raw_platform.contains("android")
            || raw_platform.contains("phone")
        {
            "mobile"
        } else {
            "other"
        };

        hourly_counts[hour] += 1;
        day_counts[day_of_week] += 1;

        let artist = if play.master_metadata_album_artist_name.is_empty() {
            "Unknown Artist"
        } else {
            play.master_metadata_album_artist_name.as_str()
        };

        vectors.push(FeatureVector {
            ts: play.ts,
            hour,
            day_of_week,
            duration_sec: ((play.ms_played as f64) / 1000.0).round() as u64,
            is_weekend,
            artist,
            platform_category,
            image_url: play.album_image_url.as_deref(),
        });
    }

    let hourly_distribution: Vec<HourlyDistPoint> = hourly_counts
        .iter()
        .enumerate()
        .map(|(hour, &count)| HourlyDistPoint {
            hour,
            label: format!("{:02}:00", hour),
            count,
        })
        .collect();

    let day_distribution: Vec<DayDistPoint> = day_counts
        .iter()
        .enumerate()
        .map(|(day, &count)| DayDistPoint {
            day: DAY_NAMES[day].to_string(),
            count,
        })
        .collect();

    let total_analyzed = vectors.len();
    if total_analyzed < k {
        return ClusteringResult {
            total_analyzed,
            clusters: Vec::new(),
            hourly_distribution,
            day_distribution,
        };
    }

    // Uniform stride sampling across the ENTIRE history (never just the tail!)
    let active_indices: Vec<usize> = if total_analyzed > MAX_SAMPLED_VECTORS {
        let stride = total_analyzed as f64 / MAX_SAMPLED_VECTORS as f64;
        (0..MAX_SAMPLED_VECTORS)
            .map(|i| ((i as f64) * stride).floor() as usize)
            .filter(|&idx| idx < total_analyzed)
            .collect()
    } else {
        (0..total_analyzed).collect()
    };

    let sample_len = active_indices.len();
    let numerical_data: Vec<Point7> = active_indices
        .iter()
        .map(|&idx| {
            let v = &vectors[idx];
            let hour_angle = (v.hour as f64 / 24.0) * TAU;
            let dow_angle = (v.day_of_week as f64 / 7.0) * TAU;
            [
                hour_angle.sin() * 1.15,
                hour_angle.cos() * 1.15,
                dow_angle.sin() * 0.45,
                dow_angle.cos() * 0.45,
                (v.duration_sec as f64 / 420.0).min(1.0) * 0.4,
                if v.is_weekend { 1.1 } else { 0.0 },
                if v.platform_category == "desktop" {
                    1.2
                } else if v.platform_category == "mobile" {
                    -1.2
                } else {
                    0.0
                },
            ]
        })
        .collect();

    let mut centroids = init_kmeans_plus_plus(&numerical_data, k);
    let mut assignments = vec![0usize; sample_len];
    let max_iterations = 24;

    for iter in 0..max_iterations {
        let mut changed = false;
        for (i, point) in numerical_data.iter().enumerate() {
            let mut min_dist = f64::INFINITY;
            let mut best_cluster = 0;
            for (c, centroid) in centroids.iter().enumerate() {
                let dist = squared_distance(point, centroid);
                if dist < min_dist {
                    min_dist = dist;
                    best_cluster = c;
                }
            }
            if assignments[i] != best_cluster {
                assignments[i] = best_cluster;
                changed = true;
            }
        }

        if !changed && iter > 0 {
            break;
        }

        let mut cluster_sums = vec![[0.0f64; 7]; k];
        let mut cluster_counts = vec![0usize; k];

        for (i, point) in numerical_data.iter().enumerate() {
            let c = assignments[i];
            cluster_counts[c] += 1;
            for dim in 0..7 {
                cluster_sums[c][dim] += point[dim];
            }
        }

        for c in 0..k {
            if cluster_counts[c] > 0 {
                let cnt = cluster_counts[c] as f64;
                for dim in 0..7 {
                    centroids[c][dim] = cluster_sums[c][dim] / cnt;
                }
            }
        }
    }

    // Collect raw cluster summaries first, then sort by size & assign dynamic semantic labels
    struct RawCluster<'a> {
        vectors: Vec<&'a FeatureVector<'a>>,
    }
    let mut grouped: Vec<RawCluster<'_>> = (0..k).map(|_| RawCluster { vectors: Vec::new() }).collect();
    for (sample_pos, &orig_idx) in active_indices.iter().enumerate() {
        grouped[assignments[sample_pos]].vectors.push(&vectors[orig_idx]);
    }
    grouped.retain(|g| !g.vectors.is_empty());
    grouped.sort_by(|a, b| b.vectors.len().cmp(&a.vectors.len()));

    let mut used_names: Vec<&'static str> = Vec::new();
    let mut clusters: Vec<ContextCluster> = Vec::with_capacity(grouped.len());
    let scale_factor = total_analyzed as f64 / sample_len.max(1) as f64;

    for (idx, group) in grouped.into_iter().enumerate() {
        let cluster_vectors = group.vectors;
        let mut artist_counts: HashMap<&str, (u64, Option<&str>)> = HashMap::new();
        let mut day_hour_counts = [0u64; 24];
        let mut day_cluster_counts = [0u64; 7];
        let mut platform_counts: HashMap<&str, u64> = HashMap::new();
        let mut total_duration: u64 = 0;
        let mut weekend_count: u64 = 0;
        let mut night_count: u64 = 0;
        let mut desktop_count: u64 = 0;
        let mut mobile_count: u64 = 0;
        let mut timestamps: Vec<(i64, u64)> = Vec::with_capacity(cluster_vectors.len());

        for v in &cluster_vectors {
            let entry = artist_counts.entry(v.artist).or_insert((0, v.image_url));
            entry.0 += 1;
            if entry.1.is_none() {
                if let Some(img) = v.image_url {
                    if !img.is_empty() {
                        entry.1 = Some(img);
                    }
                }
            }

            *platform_counts.entry(v.platform_category).or_insert(0) += 1;
            day_hour_counts[v.hour] += 1;
            day_cluster_counts[v.day_of_week] += 1;
            total_duration += v.duration_sec;
            timestamps.push((v.ts, v.duration_sec));
            if v.is_weekend {
                weekend_count += 1;
            }
            if v.hour >= 22 || v.hour < 5 {
                night_count += 1;
            }
            if v.platform_category == "desktop" {
                desktop_count += 1;
            } else if v.platform_category == "mobile" {
                mobile_count += 1;
            }
        }

        // Scale session gap proportionally when stride-sampled so average session length stays realistic
        let effective_gap_ms = (SESSION_GAP_MS as f64 * scale_factor.max(1.0)).round() as i64;
        timestamps.sort_unstable_by_key(|&(ts, _)| ts);
        let mut cluster_sessions: u64 = 0;
        let mut prev_ts: Option<i64> = None;
        for &(ts, _) in &timestamps {
            if let Some(prev) = prev_ts {
                if ts - prev > effective_gap_ms {
                    cluster_sessions += 1;
                }
            } else {
                cluster_sessions = 1;
            }
            prev_ts = Some(ts);
        }
        let avg_session_minutes = if cluster_sessions > 0 {
            (((total_duration as f64 * scale_factor) / 60.0) / cluster_sessions as f64)
                .round()
                .clamp(5.0, 180.0) as u64
        } else {
            15
        };

        let peak_hour = day_hour_counts
            .iter()
            .enumerate()
            .max_by_key(|&(_, &cnt)| cnt)
            .map(|(h, _)| h)
            .unwrap_or(0);

        let top_day_idx = day_cluster_counts
            .iter()
            .enumerate()
            .max_by_key(|&(_, &cnt)| cnt)
            .map(|(d, _)| d)
            .unwrap_or(0);

        let top_platform = platform_counts
            .into_iter()
            .max_by_key(|&(_, cnt)| cnt)
            .map(|(p, _)| p)
            .unwrap_or("desktop");

        let mut sample_artists: Vec<SampleArtist> = artist_counts
            .into_iter()
            .map(|(name, (count, img))| SampleArtist {
                name: name.to_string(),
                count: ((count as f64) * scale_factor).round().max(1.0) as u64,
                image_url: img.map(str::to_string),
            })
            .collect();
        sample_artists.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.name.cmp(&b.name)));
        sample_artists.truncate(5);

        let sample_size = cluster_vectors.len();
        let size_f = sample_size as f64;
        // Scale size back to full-catalog estimate and compute exact share of sampled plays (sums to ~100%)
        let estimated_size = ((size_f * scale_factor).round() as usize).max(sample_size);
        let percentage = ((size_f / sample_len as f64) * 100.0).round() as u64;

        let night_owl_score = ((night_count as f64 / size_f) * 100.0).round() as u64;
        let weekend_affinity = ((weekend_count as f64 / size_f) * 100.0).round() as u64;
        let desktop_ratio = ((desktop_count as f64 / size_f) * 100.0).round() as u64;
        let mobile_ratio = ((mobile_count as f64 / size_f) * 100.0).round() as u64;

        let label = assign_semantic_label(
            night_owl_score,
            weekend_affinity,
            desktop_ratio,
            mobile_ratio,
            peak_hour,
            &mut used_names,
        );

        clusters.push(ContextCluster {
            id: idx + 1,
            name: label.name.to_string(),
            description: label.description.to_string(),
            icon: label.icon.to_string(),
            color: label.color.to_string(),
            size: estimated_size,
            percentage,
            peak_hour,
            top_platform: top_platform.to_string(),
            top_day: DAY_NAMES[top_day_idx].to_string(),
            sample_artists,
            avg_session_minutes,
            avg_duration_sec: (total_duration as f64 / size_f).round() as u64,
            characteristics: ClusterCharacteristics {
                night_owl_score,
                weekend_affinity,
                desktop_ratio,
                mobile_ratio,
            },
        });
    }

    ClusteringResult {
        total_analyzed,
        clusters,
        hourly_distribution,
        day_distribution,
    }
}
