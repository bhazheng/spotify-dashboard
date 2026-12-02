use chrono::Timelike;

use crate::fast_hash::{fast_map_with_capacity, FastHashMap};
use crate::time::offset_datetime;
use crate::types::{
    CompletedArtistStat, DateRangeFilter, FatigueRecommendation, PlayRecord, SkipInsights,
    SkippedArtistStat, TimeOfDayRisk,
};

struct ArtistSkipAcc<'a> {
    plays: u64,
    skips: u64,
    completions: u64,
    image_url: Option<&'a str>,
}

/// Skip & fatigue diagnostics (UTC default wrapper).
pub fn run_skip_classification(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
) -> SkipInsights {
    run_skip_classification_with_tz(all_plays, date_range, 0)
}

/// Empirical-Bayes smoothed skip & fatigue classifier using Beta-Binomial shrinkage
/// (prevents tiny-sample artists from hitting 100% fatigue) and local wall-clock time.
pub fn run_skip_classification_with_tz(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    tz_offset_minutes: i32,
) -> SkipInsights {
    let offset_ms = -(tz_offset_minutes as i64) * 60_000;

    let mut artist_stats: FastHashMap<&str, ArtistSkipAcc<'_>> = fast_map_with_capacity(2048);
    let mut time_slot_stats: FastHashMap<&'static str, (u64, u64)> = fast_map_with_capacity(4);

    let mut total_skips: u64 = 0;
    let mut total_completions: u64 = 0;
    let mut total_plays: usize = 0;

    for p in all_plays {
        if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }
        total_plays += 1;

        let artist = if p.master_metadata_album_artist_name.is_empty() {
            "Unknown Artist"
        } else {
            p.master_metadata_album_artist_name.as_str()
        };

        let reason = p.reason_end.as_deref().unwrap_or("");
        let is_trackdone = reason.eq_ignore_ascii_case("trackdone");
        let is_skip =
            reason.eq_ignore_ascii_case("fwdbtn") || (p.ms_played < 30_000 && !is_trackdone);
        let is_complete = !is_skip && (is_trackdone || p.ms_played >= 30_000);
        if is_skip {
            total_skips += 1;
        }
        if is_complete {
            total_completions += 1;
        }

        let a_stat = artist_stats.entry(artist).or_insert_with(|| ArtistSkipAcc {
            plays: 0,
            skips: 0,
            completions: 0,
            image_url: p.album_image_url.as_deref().filter(|s| !s.is_empty()),
        });
        if a_stat.image_url.is_none() {
            a_stat.image_url = p.album_image_url.as_deref().filter(|s| !s.is_empty());
        }
        a_stat.plays += 1;
        if is_skip {
            a_stat.skips += 1;
        } else if is_complete {
            a_stat.completions += 1;
        }

        let hour = offset_datetime(p.ts, offset_ms).hour();
        let slot = if (12..17).contains(&hour) {
            "Afternoon (12:00 - 17:00)"
        } else if (17..22).contains(&hour) {
            "Evening (17:00 - 22:00)"
        } else if hour >= 22 || hour < 5 {
            "Late Night (22:00 - 05:00)"
        } else {
            "Morning (05:00 - 12:00)"
        };

        let t_stat = time_slot_stats.entry(slot).or_insert((0, 0));
        t_stat.0 += 1;
        if is_skip {
            t_stat.1 += 1;
        }
    }

    let global_skip_p = if total_plays > 0 {
        total_skips as f64 / total_plays as f64
    } else {
        0.15
    };
    let global_comp_p = if total_plays > 0 {
        total_completions as f64 / total_plays as f64
    } else {
        0.85
    };

    let overall_skip_rate = (global_skip_p * 100.0).round() as u64;
    let user_personalized_threshold = ((overall_skip_rate as f64 * 1.35).round() as u64).clamp(25, 80);

    // Minimum plays adapts for small test datasets vs full lifetime vaults
    let min_plays: u64 = if total_plays >= 500 { 12 } else { 4 };
    // Empirical Bayes prior strength (equivalent to 10 virtual plays at user's global rate)
    let prior_m: f64 = if total_plays >= 500 { 10.0 } else { 3.0 };

    let mut skipped_ranked: Vec<(f64, SkippedArtistStat)> = artist_stats
        .iter()
        .filter(|(_, s)| s.plays >= min_plays && s.skips > 0)
        .map(|(artist, s)| {
            let shrunk = (s.skips as f64 + prior_m * global_skip_p) / (s.plays as f64 + prior_m);
            let raw_pct = ((s.skips as f64 / s.plays as f64) * 100.0).round() as u64;
            (
                shrunk,
                SkippedArtistStat {
                    artist: (*artist).to_string(),
                    skip_rate: raw_pct.min(100),
                    total_plays: s.plays,
                    skipped_count: s.skips,
                    image_url: s.image_url.map(str::to_string),
                },
            )
        })
        .collect();
    skipped_ranked.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.1.total_plays.cmp(&a.1.total_plays))
            .then_with(|| a.1.artist.cmp(&b.1.artist))
    });
    let top_skipped_with_eb: Vec<(u64, SkippedArtistStat)> = skipped_ranked
        .into_iter()
        .take(10)
        .map(|(eb, stat)| (((eb * 100.0).round() as u64).clamp(0, 100), stat))
        .collect();

    let fatigue_recommendations: Vec<FatigueRecommendation> = top_skipped_with_eb
        .iter()
        .filter(|(eb_score, art)| {
            *eb_score >= user_personalized_threshold || art.skip_rate >= user_personalized_threshold
        })
        .map(|(eb_score, art)| {
            let severity_diff = eb_score.saturating_sub(user_personalized_threshold);
            let (risk_level, advice) = if severity_diff >= 20 || *eb_score >= 65 {
                (
                    "HIGH",
                    format!(
                        "Sustained skip fatigue across {} plays ({}% raw, {}% Bayes-adjusted). Consider rotating them out temporarily.",
                        art.total_plays, art.skip_rate, eb_score
                    ),
                )
            } else if severity_diff >= 5 || *eb_score >= 45 {
                (
                    "MODERATE",
                    format!(
                        "Elevated skip rate across {} plays ({}% raw, {}% Bayes-adjusted). Space out plays to restore freshness.",
                        art.total_plays, art.skip_rate, eb_score
                    ),
                )
            } else {
                (
                    "LOW",
                    "Mild skip elevation above your baseline. Still healthy in rotation.".to_string(),
                )
            };

            FatigueRecommendation {
                artist: art.artist.clone(),
                risk_level: risk_level.to_string(),
                skip_rate: art.skip_rate,
                advice,
                fine_tuned_score: (*eb_score).min(100),
                image_url: art.image_url.clone(),
            }
        })
        .take(3)
        .collect();

    let top_skipped_artists: Vec<SkippedArtistStat> = top_skipped_with_eb
        .into_iter()
        .map(|(_, stat)| stat)
        .collect();

    let mut completed_ranked: Vec<(f64, CompletedArtistStat)> = artist_stats
        .into_iter()
        .filter(|(_, s)| s.plays >= min_plays)
        .map(|(artist, s)| {
            let shrunk_comp =
                (s.completions as f64 + prior_m * global_comp_p) / (s.plays as f64 + prior_m);
            let raw_pct = ((s.completions as f64 / s.plays as f64) * 100.0).round() as u64;
            (
                shrunk_comp,
                CompletedArtistStat {
                    artist: artist.to_string(),
                    completion_rate: raw_pct.min(100),
                    total_plays: s.plays,
                    image_url: s.image_url.map(str::to_string),
                },
            )
        })
        .collect();
    completed_ranked.sort_by(|a, b| {
        b.0.partial_cmp(&a.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.1.total_plays.cmp(&a.1.total_plays))
            .then_with(|| a.1.artist.cmp(&b.1.artist))
    });
    let top_completed_artists: Vec<CompletedArtistStat> = completed_ranked
        .into_iter()
        .take(10)
        .map(|(_, stat)| stat)
        .collect();

    let mut time_of_day_risk: Vec<TimeOfDayRisk> = time_slot_stats
        .into_iter()
        .map(|(slot, (total, skips))| TimeOfDayRisk {
            time_slot: slot.to_string(),
            skip_rate: if total > 0 {
                ((skips as f64 / total as f64) * 100.0).round() as u64
            } else {
                0
            },
        })
        .collect();
    time_of_day_risk.sort_by(|a, b| {
        b.skip_rate
            .cmp(&a.skip_rate)
            .then_with(|| a.time_slot.cmp(&b.time_slot))
    });

    SkipInsights {
        overall_skip_rate,
        total_analyzed: total_plays,
        personalized_threshold: user_personalized_threshold,
        tuning_model: "EMPIRICAL_BAYES_BETA_BINOMIAL".to_string(),
        fatigue_recommendations,
        top_skipped_artists,
        top_completed_artists,
        time_of_day_risk,
    }
}
