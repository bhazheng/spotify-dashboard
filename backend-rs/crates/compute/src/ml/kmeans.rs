use std::collections::HashMap;

use chrono::{Datelike, Timelike};

use crate::time::utc_datetime;
use crate::types::{
    ClusterCharacteristics, ClusteringResult, ContextCluster, DateRangeFilter, DayDistPoint,
    HourlyDistPoint, PlayRecord, SampleArtist,
};

struct ClusterMeta {
    default_name: &'static str,
    default_desc: &'static str,
    icon: &'static str,
    color: &'static str,
}

const CLUSTER_METADATA: [ClusterMeta; 4] = [
    ClusterMeta {
        default_name: "Deep Focus & Flow",
        default_desc: "High continuity, long desktop sessions during peak work hours.",
        icon: "Laptop",
        color: "bg-blue-500/20 text-blue-400 border border-blue-500/30",
    },
    ClusterMeta {
        default_name: "Nocturnal Odyssey",
        default_desc: "Late night exploration, immersive atmospheric listening.",
        icon: "Moon",
        color: "bg-purple-500/20 text-purple-400 border border-purple-500/30",
    },
    ClusterMeta {
        default_name: "Weekend Vitality",
        default_desc: "High energy, celebratory rotation during weekend leisure.",
        icon: "Sun",
        color: "bg-amber-500/20 text-amber-400 border border-amber-500/30",
    },
    ClusterMeta {
        default_name: "Daily Commute & Transit",
        default_desc: "Mobile bursts, dynamic track skipping and rapid pacing.",
        icon: "Music2",
        color: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
    },
];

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
    hour: usize,
    day_of_week: usize,
    duration_sec: u64,
    is_weekend: bool,
    artist: String,
    platform_category: &'static str,
    image_url: Option<&'a str>,
}

#[inline]
fn euclidean_distance(a: &[f64; 5], b: &[f64; 5]) -> f64 {
    let mut sum = 0.0;
    for i in 0..5 {
        let diff = a[i] - b[i];
        sum += diff * diff;
    }
    sum.sqrt()
}

/// Fast Multi-Dimensional Contextual Clustering with K-Means (default k=4).
pub fn run_context_clustering(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    k: usize,
) -> ClusteringResult {
    let k = k.max(1);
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

        let dt = utc_datetime(play.ts);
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

        vectors.push(FeatureVector {
            hour,
            day_of_week,
            duration_sec: ((play.ms_played as f64) / 1000.0).round() as u64,
            is_weekend,
            artist: if play.master_metadata_album_artist_name.is_empty() {
                "Unknown Artist".to_string()
            } else {
                play.master_metadata_album_artist_name.clone()
            },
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

    let active_vectors = if vectors.len() > 2000 {
        &vectors[vectors.len() - 2000..]
    } else {
        &vectors[..]
    };

    let numerical_data: Vec<[f64; 5]> = active_vectors
        .iter()
        .map(|v| {
            [
                v.hour as f64 / 24.0,
                v.day_of_week as f64 / 7.0,
                (v.duration_sec as f64 / 600.0).min(1.0),
                if v.is_weekend { 1.0 } else { 0.0 },
                if v.platform_category == "desktop" {
                    1.0
                } else {
                    0.0
                },
            ]
        })
        .collect();

    let step = numerical_data.len() / k;
    let mut centroids: Vec<[f64; 5]> = (0..k).map(|i| numerical_data[i * step]).collect();
    let mut assignments = vec![0usize; numerical_data.len()];
    let max_iterations = 15;

    for iter in 0..max_iterations {
        let mut changed = false;
        for (i, point) in numerical_data.iter().enumerate() {
            let mut min_dist = f64::INFINITY;
            let mut best_cluster = 0;
            for (c, centroid) in centroids.iter().enumerate() {
                let dist = euclidean_distance(point, centroid);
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

        let mut cluster_sums = vec![[0.0f64; 5]; k];
        let mut cluster_counts = vec![0usize; k];

        for (i, point) in numerical_data.iter().enumerate() {
            let c = assignments[i];
            cluster_counts[c] += 1;
            for dim in 0..5 {
                cluster_sums[c][dim] += point[dim];
            }
        }

        for c in 0..k {
            if cluster_counts[c] > 0 {
                let cnt = cluster_counts[c] as f64;
                for dim in 0..5 {
                    centroids[c][dim] = cluster_sums[c][dim] / cnt;
                }
            }
        }
    }

    let mut clusters: Vec<ContextCluster> = Vec::new();
    for c in 0..k {
        let cluster_vectors: Vec<&FeatureVector<'_>> = active_vectors
            .iter()
            .enumerate()
            .filter_map(|(idx, v)| if assignments[idx] == c { Some(v) } else { None })
            .collect();

        if cluster_vectors.is_empty() {
            continue;
        }

        let mut artist_counts: HashMap<&str, (u64, Option<&str>)> = HashMap::new();
        let mut day_hour_counts = [0u64; 24];
        let mut day_cluster_counts = [0u64; 7];
        let mut platform_counts: HashMap<&str, u64> = HashMap::new();
        let mut total_duration: u64 = 0;
        let mut weekend_count: u64 = 0;
        let mut night_count: u64 = 0;
        let mut desktop_count: u64 = 0;
        let mut mobile_count: u64 = 0;

        for v in &cluster_vectors {
            let entry = artist_counts
                .entry(v.artist.as_str())
                .or_insert((0, v.image_url));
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

        let mut peak_hour = 0;
        let mut max_hour_count = 0;
        for (h, &cnt) in day_hour_counts.iter().enumerate() {
            if cnt > max_hour_count {
                max_hour_count = cnt;
                peak_hour = h;
            }
        }

        let mut top_day_idx = 0;
        let mut max_day_count = 0;
        for (d, &cnt) in day_cluster_counts.iter().enumerate() {
            if cnt > max_day_count {
                max_day_count = cnt;
                top_day_idx = d;
            }
        }

        let mut top_platform = "desktop";
        let mut max_plat_count = 0;
        for (plat, cnt) in platform_counts {
            if cnt > max_plat_count {
                max_plat_count = cnt;
                top_platform = plat;
            }
        }

        let mut sample_artists: Vec<SampleArtist> = artist_counts
            .into_iter()
            .map(|(name, (count, img))| SampleArtist {
                name: name.to_string(),
                count,
                image_url: img.map(str::to_string),
            })
            .collect();
        sample_artists.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.name.cmp(&b.name)));
        sample_artists.truncate(5);

        let size = cluster_vectors.len();
        let size_f = size as f64;
        let percentage = ((size_f / total_analyzed as f64) * 100.0).round() as u64;
        let meta = &CLUSTER_METADATA[c % CLUSTER_METADATA.len()];

        clusters.push(ContextCluster {
            id: c + 1,
            name: meta.default_name.to_string(),
            description: meta.default_desc.to_string(),
            icon: meta.icon.to_string(),
            color: meta.color.to_string(),
            size,
            percentage,
            peak_hour,
            top_platform: top_platform.to_string(),
            top_day: DAY_NAMES[top_day_idx].to_string(),
            sample_artists,
            avg_session_minutes: ((total_duration as f64 / 60.0) / (size_f / 8.0).max(1.0)).round()
                as u64,
            avg_duration_sec: (total_duration as f64 / size_f).round() as u64,
            characteristics: ClusterCharacteristics {
                night_owl_score: ((night_count as f64 / size_f) * 100.0).round() as u64,
                weekend_affinity: ((weekend_count as f64 / size_f) * 100.0).round() as u64,
                desktop_ratio: ((desktop_count as f64 / size_f) * 100.0).round() as u64,
                mobile_ratio: ((mobile_count as f64 / size_f) * 100.0).round() as u64,
            },
        });
    }

    clusters.sort_by(|a, b| b.size.cmp(&a.size).then_with(|| a.id.cmp(&b.id)));

    ClusteringResult {
        total_analyzed,
        clusters,
        hourly_distribution,
        day_distribution,
    }
}
