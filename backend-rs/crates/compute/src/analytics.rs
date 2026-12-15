use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{Datelike, NaiveDate};

use crate::time::{format_naive_ymd, offset_datetime, offset_ymdh, round_1};
use crate::types::{
    AlbumSummary, BehaviorAnalytics, BehaviorItem, BehaviorTrackStat, BusiestDay,
    CalendarAnalytics, CalendarDay, ClientTimezoneInfo, DateRangeFilter, DiscoveryAnalytics,
    DiscoveryTimelinePoint, DurationBin, DurationSpectrumAnalytics, GenreItem,
    GoldenHourAnalytics, GoldenHourInfo, GoldenHourRadarPoint, LongestMarathon, PlayRecord,
    SessionCategory, SessionsAnalytics, TopGenresAnalytics, TrackDurationSummary,
    VaultAnalyticsResult, VelocityPoint,
};

const THIRTY_DAYS_MS: i64 = 30 * 86_400_000;
const GAP_THRESHOLD_MS: i64 = 20 * 60 * 1000;
const CROSSFADE_OVERLAP_MS: i64 = -300_000;
const YEAR_2000_MS: i64 = 946_684_800_000;

const DURATION_BINS: [(&str, &str); 6] = [
    ("< 2 min", "#7ad4f0"),
    ("2 - 3 min", "#ffd97d"),
    ("3 - 4 min", "#ffb599"),
    ("4 - 5 min", "#6de09f"),
    ("5 - 7 min", "#f2a2e8"),
    ("> 7 min", "#b7c4ff"),
];

const SESSION_COLORS: [&str; 4] = ["#7ad4f0", "#ffd97d", "#ffb599", "#ffb4ab"];

const PLATFORM_COLORS: [&str; 6] = [
    "#7ad4f0", "#ffd97d", "#f2a2e8", "#ffb599", "#b7c4ff", "#8a938b",
];

const GENRE_DICTIONARY: [(&str, &[&str]); 8] = [
    (
        "Indie & Alternative",
        &[
            "arctic monkeys",
            "the strokes",
            "radiohead",
            "tame impala",
            "phoenix",
            "foals",
            "the 1975",
            "vampire weekend",
            "arcade fire",
            "mac demarco",
            "boy pablo",
            "rex orange county",
            "clairo",
            "men i trust",
            "steve lacy",
            "wallows",
            "cage the elephant",
            "two door cinema club",
            "foster the people",
            "gorillaz",
            "mgmt",
            "glass animals",
        ],
    ),
    (
        "Hip-Hop & Rap",
        &[
            "kendrick lamar",
            "drake",
            "kanye west",
            "travis scott",
            "j. cole",
            "tyler, the creator",
            "a$ap rocky",
            "playboi carti",
            "post malone",
            "metro boomin",
            "future",
            "lil uzi vert",
            "21 savage",
            "mac miller",
            "frank ocean",
            "sza",
            "childish gambino",
            "eminem",
            "kid cudi",
            "don toliver",
            "brockhampton",
        ],
    ),
    (
        "Pop & Synth-Pop",
        &[
            "taylor swift",
            "the weeknd",
            "dua lipa",
            "billie eilish",
            "ariana grande",
            "harry styles",
            "olivia rodrigo",
            "ed sheeran",
            "bruno mars",
            "justin bieber",
            "charlie puth",
            "lorde",
            "katy perry",
            "shawn mendes",
            "lana del rey",
            "troye sivan",
            "maroon 5",
            "coldplay",
            "imagine dragons",
        ],
    ),
    (
        "Rock & Classic Rock",
        &[
            "queen",
            "the beatles",
            "pink floyd",
            "led zeppelin",
            "nirvana",
            "oasis",
            "red hot chili peppers",
            "green day",
            "linkin park",
            "fleetwood mac",
            "david bowie",
            "the rolling stones",
            "ac/dc",
            "guns n' roses",
            "foo fighters",
            "muse",
            "fall out boy",
            "my chemical romance",
            "blink-182",
        ],
    ),
    (
        "R&B & Soul",
        &[
            "daniel caesar",
            "giveon",
            "brent faiyaz",
            "steve lacy",
            "keshi",
            "chloe",
            "h.e.r.",
            "summer walker",
            "jhené aiko",
            "bryson tiller",
            "partynextdoor",
            "dvsn",
            "kali uchis",
            "snoh aalegra",
            "leon bridges",
            "alicia keys",
            "john legend",
            "sade",
        ],
    ),
    (
        "Electronic & Dance",
        &[
            "daft punk",
            "avicii",
            "calvin harris",
            "the chainsmokers",
            "kygo",
            "marshmello",
            "flume",
            "skrillex",
            "disclosure",
            "kaytranada",
            "fred again..",
            "rufüs du sol",
            "odesza",
            "zedd",
            "martin garrix",
            "david guetta",
            "alesso",
            "deadmau5",
            "major lazer",
        ],
    ),
    (
        "K-Pop & Asian Pop",
        &[
            "bts",
            "blackpink",
            "newjeans",
            "twice",
            "seventeen",
            "stray kids",
            "ive",
            "le sserafim",
            "red velvet",
            "exo",
            "txt",
            "enhypen",
            "aespa",
            "itzy",
            "nct",
            "iu",
            "rich brian",
            "niki",
            "joji",
            "yoasobi",
            "fujii kaze",
            "radwimps",
        ],
    ),
    (
        "Jazz & Lo-Fi Beats",
        &[
            "miles davis",
            "john coltrane",
            "bill evans",
            "chet baker",
            "chilledcow",
            "lofi girl",
            "potsu",
            "idealism",
            "kupla",
            "jinsang",
            "norah jones",
            "laufey",
            "tom misch",
            "masego",
            "fkj",
        ],
    ),
];

fn reason_color(label: &str) -> &'static str {
    match label {
        "Completed (trackdone)" => "#6de09f",
        "Skipped (fwdbtn)" => "#ffb4ab",
        "Paused / Stopped (endplay)" => "#ffd97d",
        "Back Button (backbtn)" => "#ffb599",
        _ => "#8a938b",
    }
}

struct MonthlyStat {
    plays: u64,
    ms: u64,
    track_counts: HashMap<String, u64>,
}

struct DailyStat {
    plays: u64,
    ms: u64,
}

struct AlbumAcc {
    name: String,
    artist: String,
    plays: u64,
    ms: u64,
    image_url: Option<String>,
    track_counts: HashMap<String, u64>,
}

struct GenreAcc {
    plays: u64,
    ms: u64,
    artist_counts: HashMap<String, u64>,
}

struct SessionState {
    end_time: i64,
    duration_ms: i64,
    track_count: u64,
    date_str: String,
}

struct MaxSession {
    duration_ms: i64,
    date_str: String,
    track_count: u64,
}

#[inline]
fn format_duration_ms(ms: u64) -> String {
    let total_sec = ms / 1000;
    format!("{}m {:02}s", total_sec / 60, total_sec % 60)
}

#[inline]
fn format_h_m(ms: i64) -> String {
    let total_m = ms.max(0) / 60_000;
    format!("{}h {}m", total_m / 60, total_m % 60)
}

fn finalize_session(
    sess: &SessionState,
    total_session_ms: &mut i64,
    total_session_count: &mut u64,
    max_session: &mut MaxSession,
    micro: &mut (u64, f64),
    commute: &mut (u64, f64),
    flow: &mut (u64, f64),
    marathon: &mut (u64, f64),
) {
    if sess.duration_ms < 60_000 {
        return;
    }
    *total_session_ms += sess.duration_ms;
    *total_session_count += 1;
    let mins = sess.duration_ms as f64 / 60_000.0;
    let hours = sess.duration_ms as f64 / 3_600_000.0;
    if sess.duration_ms > max_session.duration_ms {
        max_session.duration_ms = sess.duration_ms;
        max_session.date_str = sess.date_str.clone();
        max_session.track_count = sess.track_count;
    }
    if mins < 15.0 {
        micro.0 += 1;
        micro.1 += hours;
    } else if mins < 45.0 {
        commute.0 += 1;
        commute.1 += hours;
    } else if mins < 120.0 {
        flow.0 += 1;
        flow.1 += hours;
    } else {
        marathon.0 += 1;
        marathon.1 += hours;
    }
}

/// Computes all 9 statistical analytics engines in a single pass, matching
/// `AnalyticsService.computeVaultAnalytics` in `src/server/services/analytics-service.ts`.
pub fn compute_vault_analytics(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    timezone: Option<&ClientTimezoneInfo>,
    now_ms: i64,
) -> VaultAnalyticsResult {
    let tz_key = timezone.map(|t| t.offset_minutes).unwrap_or(0);
    let offset_ms = -(tz_key as i64) * 60_000;

    let has_range = date_range.is_some();
    let range_start = date_range.map(|r| r.start).unwrap_or(i64::MIN);
    let range_end = date_range.map(|r| r.end).unwrap_or(i64::MAX);

    // Ensure chronological ordering for discovery first-seen and session reconstruction.
    let is_sorted = all_plays.windows(2).all(|w| w[0].ts <= w[1].ts);
    let sorted_indices: Vec<usize> = if is_sorted {
        Vec::new()
    } else {
        let mut idx: Vec<usize> = (0..all_plays.len()).collect();
        idx.sort_by_key(|&i| all_plays[i].ts);
        idx
    };

    let mut monthly_map: BTreeMap<String, MonthlyStat> = BTreeMap::new();
    let mut daily_map: BTreeMap<String, DailyStat> = BTreeMap::new();
    let mut bin_counts: [(u64, u64); 6] = [(0, 0); 6];

    let mut duration_total_ms: u64 = 0;
    let mut duration_valid_count: u64 = 0;
    let mut min_play: Option<(u64, String, String)> = None;
    let mut max_play: Option<(u64, String, String)> = None;

    let mut hour_buckets: [(u64, u64); 24] = [(0, 0); 24];
    let mut total_clock_plays: u64 = 0;

    let mut reason_counts: HashMap<&'static str, u64> = HashMap::new();
    let mut start_reason_counts: HashMap<&'static str, u64> = HashMap::new();
    let mut skip_depth_counts: [u64; 4] = [0; 4]; // 0:<10s, 1:10-30s, 2:30s-2m, 3:>=2m/trackdone
    let mut platform_counts: Vec<(&'static str, u64)> = Vec::new();
    let mut platform_index: HashMap<&'static str, usize> = HashMap::new();
    let mut completed_count: u64 = 0;

    struct BehaviorTrackAcc {
        name: String,
        artist: String,
        uri: String,
        album_image_url: Option<String>,
        total_plays: u64,
        skips: u64,
        instant_skips: u64,
        completions: u64,
        total_ms: u64,
    }
    let mut behavior_track_map: HashMap<String, BehaviorTrackAcc> = HashMap::new();

    let mut track_first_seen: HashMap<String, i64> = HashMap::new();
    let mut artist_first_seen: HashMap<String, i64> = HashMap::new();
    let mut t_monthly: BTreeMap<String, (u64, u64)> = BTreeMap::new();
    let mut a_monthly: BTreeMap<String, (u64, u64)> = BTreeMap::new();
    let mut t_new_count: u64 = 0;
    let mut a_new_count: u64 = 0;
    let mut period_new_tracks: HashSet<String> = HashSet::new();
    let mut period_new_artists: HashSet<String> = HashSet::new();

    let mut album_map: HashMap<String, AlbumAcc> = HashMap::new();
    let mut genre_map: HashMap<String, GenreAcc> = HashMap::new();
    let mut total_genre_ms: u64 = 0;
    let mut total_genre_plays: u64 = 0;

    let mut current_session: Option<SessionState> = None;
    let mut total_session_ms: i64 = 0;
    let mut total_session_count: u64 = 0;
    let mut max_session = MaxSession {
        duration_ms: 0,
        date_str: String::new(),
        track_count: 0,
    };
    let mut micro = (0u64, 0.0f64);
    let mut commute = (0u64, 0.0f64);
    let mut flow = (0u64, 0.0f64);
    let mut marathon = (0u64, 0.0f64);

    let mut filtered_count: u64 = 0;

    let total_len = all_plays.len();
    for pos in 0..total_len {
        let p = if is_sorted {
            &all_plays[pos]
        } else {
            &all_plays[sorted_indices[pos]]
        };

        let time = p.ts;
        let ms_i64 = p.ms_played.max(0);
        let ms = ms_i64 as u64;
        let artist = p.master_metadata_album_artist_name.as_str();
        let track_name = p.master_metadata_track_name.as_str();
        let album_name = match p.master_metadata_album_album_name.as_deref() {
            Some(s) if !s.is_empty() => s,
            _ => {
                if !artist.is_empty() {
                    artist
                } else {
                    "Unknown Album"
                }
            }
        };

        let track_key = if !track_name.is_empty() {
            format!("{track_name}:::{artist}")
        } else {
            String::new()
        };

        // 1. Discovery First-Encounter Map (over whole history)
        if !track_key.is_empty() && !track_first_seen.contains_key(&track_key) {
            track_first_seen.insert(track_key.clone(), time);
        }
        if !artist.is_empty() && !artist_first_seen.contains_key(artist) {
            artist_first_seen.insert(artist.to_string(), time);
        }

        // Check active Date Range
        if has_range && (time < range_start || time > range_end) {
            continue;
        }
        filtered_count += 1;

        let (yr, mo, dy, hour) = offset_ymdh(time, offset_ms);
        let ym = format!("{:04}-{:02}", yr, mo);
        let date_str = format!("{}-{:02}", ym, dy);

        // A. Monthly Velocity & Peak, B. Calendar Heatmap, C. Golden Hour (includes instant skips)
        {
            let m_entry = monthly_map.entry(ym.clone()).or_insert_with(|| MonthlyStat {
                plays: 0,
                ms: 0,
                track_counts: HashMap::new(),
            });
            m_entry.plays += 1;
            m_entry.ms += ms;
            if !track_key.is_empty() {
                *m_entry.track_counts.entry(track_key.clone()).or_insert(0) += 1;
            }

            let d_entry = daily_map
                .entry(date_str.clone())
                .or_insert(DailyStat { plays: 0, ms: 0 });
            d_entry.plays += 1;
            d_entry.ms += ms;

            let h_idx = (hour as usize).min(23);
            hour_buckets[h_idx].0 += 1;
            hour_buckets[h_idx].1 += ms;
            total_clock_plays += 1;
        }

        // D. Top Albums
        if !album_name.is_empty() && !artist.is_empty() && ms >= 20_000 {
            let album_key = format!("{album_name}:::{artist}");
            let alb = album_map.entry(album_key).or_insert_with(|| AlbumAcc {
                name: album_name.to_string(),
                artist: artist.to_string(),
                plays: 0,
                ms: 0,
                image_url: p.album_image_url.clone(),
                track_counts: HashMap::new(),
            });
            alb.plays += 1;
            alb.ms += ms;
            if alb.image_url.is_none() {
                if let Some(ref img) = p.album_image_url {
                    if !img.is_empty() {
                        alb.image_url = Some(img.clone());
                    }
                }
            }
            if !track_key.is_empty() {
                *alb.track_counts.entry(track_name.to_string()).or_insert(0) += 1;
            }
        }

        // E. Duration Spectrum
        if ms >= 30_000 {
            duration_valid_count += 1;
            duration_total_ms += ms;
            let disp_name = if track_name.is_empty() {
                "Unknown"
            } else {
                track_name
            };
            if min_play.as_ref().map_or(true, |(m, _, _)| ms < *m) {
                min_play = Some((ms, disp_name.to_string(), artist.to_string()));
            }
            if max_play.as_ref().map_or(true, |(m, _, _)| ms > *m) {
                max_play = Some((ms, disp_name.to_string(), artist.to_string()));
            }

            let bin_idx = if ms < 120_000 {
                0
            } else if ms < 180_000 {
                1
            } else if ms < 240_000 {
                2
            } else if ms < 300_000 {
                3
            } else if ms < 420_000 {
                4
            } else {
                5
            };
            bin_counts[bin_idx].0 += 1;
            bin_counts[bin_idx].1 += ms;
        }

        // F. Behavior Breakdown
        let raw_reason = p.reason_end.as_deref().unwrap_or("unknown").to_lowercase();
        let is_trackdone = raw_reason == "trackdone";
        let is_skip = raw_reason == "fwdbtn" || (ms < 30_000 && !is_trackdone);
        let is_instant_skip = ms < 10_000 && !is_trackdone;
        let is_complete = is_trackdone || ms >= 30_000;
        if is_complete {
            completed_count += 1;
        }
        let r_label = match raw_reason.as_str() {
            "trackdone" => "Completed (trackdone)",
            "fwdbtn" => "Skipped (fwdbtn)",
            "endplay" => "Paused / Stopped (endplay)",
            "backbtn" => "Back Button (backbtn)",
            _ => "Other / Unexpected",
        };
        *reason_counts.entry(r_label).or_insert(0) += 1;

        let depth_idx = if is_instant_skip {
            0
        } else if ms < 30_000 && !is_trackdone {
            1
        } else if ms < 120_000 && !is_trackdone {
            2
        } else {
            3
        };
        skip_depth_counts[depth_idx] += 1;

        let raw_start = p.reason_start.as_deref().unwrap_or("unknown").to_lowercase();
        let start_label = match raw_start.as_str() {
            "trackdone" => "Auto-Advance (trackdone)",
            "clickrow" => "Track Click (clickrow)",
            "fwdbtn" => "Forward Skip (fwdbtn)",
            "playbtn" => "Play Button (playbtn)",
            "backbtn" => "Back Button (backbtn)",
            _ => "Other Trigger",
        };
        *start_reason_counts.entry(start_label).or_insert(0) += 1;

        if !track_name.is_empty() {
            let bkey = format!("{track_name}:::{artist}");
            let b_entry = behavior_track_map.entry(bkey).or_insert_with(|| BehaviorTrackAcc {
                name: track_name.to_string(),
                artist: if artist.is_empty() {
                    "Unknown Artist".to_string()
                } else {
                    artist.to_string()
                },
                uri: p.spotify_track_uri.clone().unwrap_or_default(),
                album_image_url: p.album_image_url.clone().filter(|s| !s.is_empty()),
                total_plays: 0,
                skips: 0,
                instant_skips: 0,
                completions: 0,
                total_ms: 0,
            });
            b_entry.total_plays += 1;
            b_entry.total_ms += ms;
            if is_skip {
                b_entry.skips += 1;
            }
            if is_instant_skip {
                b_entry.instant_skips += 1;
            }
            if is_complete {
                b_entry.completions += 1;
            }
            if b_entry.album_image_url.is_none() {
                if let Some(ref img) = p.album_image_url {
                    if !img.is_empty() {
                        b_entry.album_image_url = Some(img.clone());
                    }
                }
            }
        }

        let raw_plat = p.platform.as_deref().unwrap_or("Unknown").to_lowercase();
        let plat_label = if raw_plat.contains("android") {
            "Android"
        } else if raw_plat.contains("ios")
            || raw_plat.contains("iphone")
            || raw_plat.contains("ipad")
        {
            "iOS / Apple"
        } else if raw_plat.contains("windows") || raw_plat.contains("win32") {
            "Windows Desktop"
        } else if raw_plat.contains("mac") || raw_plat.contains("darwin") {
            "macOS Desktop"
        } else if raw_plat.contains("web")
            || raw_plat.contains("chrome")
            || raw_plat.contains("firefox")
        {
            "Web Player"
        } else if raw_plat.contains("cast")
            || raw_plat.contains("tv")
            || raw_plat.contains("speaker")
        {
            "Smart TV / Cast"
        } else {
            "Other Devices"
        };
        if let Some(&idx) = platform_index.get(plat_label) {
            platform_counts[idx].1 += 1;
        } else {
            let idx = platform_counts.len();
            platform_index.insert(plat_label, idx);
            platform_counts.push((plat_label, 1));
        }

        // G. Discovery vs Comfort (includes instant skips)
        {
            let tm = t_monthly.entry(ym.clone()).or_insert((0, 0));
            let am = a_monthly.entry(ym).or_insert((0, 0));

            if !track_key.is_empty() {
                let first_t = *track_first_seen.get(&track_key).unwrap_or(&time);
                if time - first_t <= THIRTY_DAYS_MS {
                    tm.0 += 1;
                    period_new_tracks.insert(track_key);
                    t_new_count += 1;
                } else {
                    tm.1 += 1;
                }
            }

            if !artist.is_empty() {
                let first_a = *artist_first_seen.get(artist).unwrap_or(&time);
                if time - first_a <= THIRTY_DAYS_MS {
                    am.0 += 1;
                    period_new_artists.insert(artist.to_string());
                    a_new_count += 1;
                } else {
                    am.1 += 1;
                }
            }
        }

        // H. In-Line Session Reconstructor (includes instant skips)
        {
            let track_start_time = time - ms_i64;
            let track_end_time = time;

            match current_session.as_mut() {
                None => {
                    current_session = Some(SessionState {
                        end_time: track_end_time,
                        duration_ms: ms_i64,
                        track_count: 1,
                        date_str,
                    });
                }
                Some(sess) => {
                    let idle_gap = track_start_time - sess.end_time;
                    if idle_gap <= GAP_THRESHOLD_MS && idle_gap >= CROSSFADE_OVERLAP_MS {
                        if track_end_time > sess.end_time {
                            sess.end_time = track_end_time;
                        }
                        sess.duration_ms += ms_i64;
                        sess.track_count += 1;
                    } else {
                        finalize_session(
                            sess,
                            &mut total_session_ms,
                            &mut total_session_count,
                            &mut max_session,
                            &mut micro,
                            &mut commute,
                            &mut flow,
                            &mut marathon,
                        );
                        current_session = Some(SessionState {
                            end_time: track_end_time,
                            duration_ms: ms_i64,
                            track_count: 1,
                            date_str,
                        });
                    }
                }
            }
        }

        // I. Genre Mapping
        if !artist.is_empty() && ms >= 15_000 {
            let artist_lower = artist.to_lowercase();
            let mut matched_genre = "Eclectic & Discoveries";
            for (genre_name, keywords) in GENRE_DICTIONARY {
                if keywords.iter().any(|k| artist_lower.contains(k)) {
                    matched_genre = genre_name;
                    break;
                }
            }
            let g_entry = genre_map
                .entry(matched_genre.to_string())
                .or_insert_with(|| GenreAcc {
                    plays: 0,
                    ms: 0,
                    artist_counts: HashMap::new(),
                });
            g_entry.plays += 1;
            g_entry.ms += ms;
            *g_entry
                .artist_counts
                .entry(artist.to_string())
                .or_insert(0) += 1;
            total_genre_ms += ms;
            total_genre_plays += 1;
        }
    }

    if let Some(ref sess) = current_session {
        finalize_session(
            sess,
            &mut total_session_ms,
            &mut total_session_count,
            &mut max_session,
            &mut micro,
            &mut commute,
            &mut flow,
            &mut marathon,
        );
    }

    // Format Velocity
    let velocity: Vec<VelocityPoint> = monthly_map
        .into_iter()
        .map(|(month, item)| {
            let mut top_track = String::new();
            let mut top_count = 0u64;
            for (t, c) in item.track_counts {
                if c > top_count || (c == top_count && t < top_track) {
                    top_count = c;
                    top_track = t;
                }
            }
            let top_track_label = if top_track.is_empty() {
                "N/A".to_string()
            } else {
                format!("{top_track} ({top_count}x)")
            };
            VelocityPoint {
                month,
                value: round_1(item.ms as f64 / 3_600_000.0),
                plays: item.plays,
                ms: item.ms,
                top_track: top_track_label,
            }
        })
        .collect();

    // Format Calendar
    let mut target_year = offset_datetime(now_ms, offset_ms).year();
    if let Some(dr) = date_range {
        if dr.start > YEAR_2000_MS {
            target_year = offset_datetime(dr.start, 0).year();
        } else if let Some(last_date) = daily_map.keys().next_back() {
            if let Ok(parsed) = last_date[..4].parse::<i32>() {
                target_year = parsed;
            }
        }
    } else if let Some(last_date) = daily_map.keys().next_back() {
        if let Ok(parsed) = last_date[..4].parse::<i32>() {
            target_year = parsed;
        }
    }

    let start_date = NaiveDate::from_ymd_opt(target_year, 1, 1)
        .unwrap_or_else(|| NaiveDate::from_ymd_opt(2026, 1, 1).expect("valid fallback date"));
    let end_date = NaiveDate::from_ymd_opt(target_year, 12, 31)
        .unwrap_or_else(|| NaiveDate::from_ymd_opt(2026, 12, 31).expect("valid fallback date"));
    let first_day_of_week = start_date.weekday().num_days_from_sunday() as usize;

    let mut days_array: Vec<CalendarDay> = Vec::with_capacity(372);
    for p in 0..first_day_of_week {
        days_array.push(CalendarDay {
            date_str: format!("pad-start-{p}"),
            plays: 0,
            ms: 0,
        });
    }

    let mut curr = start_date;
    let mut max_play_ms: u64 = 0;
    let mut busiest_day: Option<BusiestDay> = None;
    let mut active_days: usize = 0;

    while curr <= end_date {
        let d_str = format_naive_ymd(curr);
        let (plays, ms) = daily_map
            .get(&d_str)
            .map(|s| (s.plays, s.ms))
            .unwrap_or((0, 0));
        if plays > 0 {
            active_days += 1;
            if ms > max_play_ms {
                max_play_ms = ms;
                busiest_day = Some(BusiestDay {
                    date_str: d_str.clone(),
                    plays,
                    hours: round_1(ms as f64 / 3_600_000.0),
                });
            }
        }
        days_array.push(CalendarDay {
            date_str: d_str,
            plays,
            ms,
        });
        match curr.succ_opt() {
            Some(next) => curr = next,
            None => break,
        }
    }

    let mut max_streak: u64 = 0;
    let mut current_streak: u64 = 0;
    for day in days_array.iter().skip(first_day_of_week) {
        if day.plays > 0 {
            current_streak += 1;
            if current_streak > max_streak {
                max_streak = current_streak;
            }
        } else {
            current_streak = 0;
        }
    }

    let total_days_count = days_array.len();
    let calendar = CalendarAnalytics {
        days_array,
        longest_streak: max_streak,
        busiest_day,
        active_days_count: active_days,
        total_days_count,
        max_ms: if max_play_ms > 0 { max_play_ms } else { 1 },
    };

    // Format Duration Spectrum
    let duration_spectrum = DurationSpectrumAnalytics {
        chart_data: DURATION_BINS
            .iter()
            .enumerate()
            .map(|(idx, (label, color))| DurationBin {
                name: (*label).to_string(),
                count: bin_counts[idx].0,
                hours: round_1(bin_counts[idx].1 as f64 / 3_600_000.0),
                color: (*color).to_string(),
            })
            .collect(),
        avg_duration_sec: if duration_valid_count > 0 {
            duration_total_ms / duration_valid_count / 1000
        } else {
            0
        },
        shortest_track: min_play.map(|(ms, name, artist)| TrackDurationSummary {
            name,
            artist,
            duration: format_duration_ms(ms),
        }),
        longest_track: max_play.map(|(ms, name, artist)| TrackDurationSummary {
            name,
            artist,
            duration: format_duration_ms(ms),
        }),
    };

    // Format Sessions
    let sessions = SessionsAnalytics {
        session_categories: vec![
            SessionCategory {
                name: "Quick Bursts (<15m)".to_string(),
                count: micro.0,
                hours: round_1(micro.1),
                color: SESSION_COLORS[0].to_string(),
            },
            SessionCategory {
                name: "Commute / Short (15-45m)".to_string(),
                count: commute.0,
                hours: round_1(commute.1),
                color: SESSION_COLORS[1].to_string(),
            },
            SessionCategory {
                name: "Deep Flow (45m-2h)".to_string(),
                count: flow.0,
                hours: round_1(flow.1),
                color: SESSION_COLORS[2].to_string(),
            },
            SessionCategory {
                name: "Marathon Binge (>2h)".to_string(),
                count: marathon.0,
                hours: round_1(marathon.1),
                color: SESSION_COLORS[3].to_string(),
            },
        ],
        total_sessions: total_session_count,
        avg_session_mins: if total_session_count > 0 {
            ((total_session_ms as f64) / (total_session_count as f64) / 60_000.0).round() as u64
        } else {
            0
        },
        longest_marathon: if max_session.duration_ms > 0 {
            Some(LongestMarathon {
                duration: format_h_m(max_session.duration_ms),
                date: max_session.date_str,
                track_count: max_session.track_count,
            })
        } else {
            None
        },
    };

    // Format Discovery
    let tracks_timeline = t_monthly
        .into_iter()
        .map(|(month, (new_plays, repeat_plays))| {
            let tot = new_plays + repeat_plays;
            DiscoveryTimelinePoint {
                month,
                new_plays,
                repeat_plays,
                discovery_rate: if tot > 0 {
                    ((new_plays as f64 / tot as f64) * 100.0).round() as u64
                } else {
                    0
                },
            }
        })
        .collect();

    let artists_timeline = a_monthly
        .into_iter()
        .map(|(month, (new_plays, repeat_plays))| {
            let tot = new_plays + repeat_plays;
            DiscoveryTimelinePoint {
                month,
                new_plays,
                repeat_plays,
                discovery_rate: if tot > 0 {
                    ((new_plays as f64 / tot as f64) * 100.0).round() as u64
                } else {
                    0
                },
            }
        })
        .collect();

    let discovery = DiscoveryAnalytics {
        tracks_timeline,
        artists_timeline,
        overall_track_discovery_pct: if filtered_count > 0 {
            ((t_new_count as f64 / filtered_count as f64) * 100.0).round() as u64
        } else {
            0
        },
        overall_artist_discovery_pct: if filtered_count > 0 {
            ((a_new_count as f64 / filtered_count as f64) * 100.0).round() as u64
        } else {
            0
        },
        total_new_tracks: period_new_tracks.len(),
        total_new_artists: period_new_artists.len(),
    };

    // Format Golden Hour
    let mut max_hour_idx: usize = 0;
    let mut max_clock_plays: u64 = 0;
    let radar_data: Vec<GoldenHourRadarPoint> = hour_buckets
        .iter()
        .enumerate()
        .map(|(h, &(plays, ms))| {
            if plays > max_clock_plays {
                max_clock_plays = plays;
                max_hour_idx = h;
            }
            GoldenHourRadarPoint {
                hour: format!("{:02}:00", h),
                full_hour: h,
                plays,
                ms: round_1(ms as f64 / 3_600_000.0),
            }
        })
        .collect();

    let golden_hour = GoldenHourAnalytics {
        radar_data,
        golden_hour_info: if total_clock_plays > 0 {
            let (plays, ms) = hour_buckets[max_hour_idx];
            Some(GoldenHourInfo {
                hour_label: format!("{:02}:00 – {:02}:00", max_hour_idx, (max_hour_idx + 1) % 24),
                plays,
                hours: round_1(ms as f64 / 3_600_000.0),
                pct: ((plays as f64 / total_clock_plays as f64) * 100.0).round() as u64,
            })
        } else {
            None
        },
    };

    // Format Behavior
    let mut reason_data: Vec<BehaviorItem> = reason_counts
        .into_iter()
        .map(|(name, value)| BehaviorItem {
            name: name.to_string(),
            value,
            color: reason_color(name).to_string(),
        })
        .collect();
    reason_data.sort_by(|a, b| b.value.cmp(&a.value).then_with(|| a.name.cmp(&b.name)));

    let mut platform_data: Vec<BehaviorItem> = platform_counts
        .into_iter()
        .enumerate()
        .map(|(idx, (name, value))| BehaviorItem {
            name: name.to_string(),
            value,
            color: PLATFORM_COLORS[idx % PLATFORM_COLORS.len()].to_string(),
        })
        .collect();
    platform_data.sort_by(|a, b| b.value.cmp(&a.value).then_with(|| a.name.cmp(&b.name)));

    let skip_depth_data = vec![
        BehaviorItem {
            name: "Instant Skip (< 10s)".to_string(),
            value: skip_depth_counts[0],
            color: "#ffb4ab".to_string(),
        },
        BehaviorItem {
            name: "Early Skip (10–30s)".to_string(),
            value: skip_depth_counts[1],
            color: "#ffb599".to_string(),
        },
        BehaviorItem {
            name: "Partial Listen (30s–2m)".to_string(),
            value: skip_depth_counts[2],
            color: "#ffd97d".to_string(),
        },
        BehaviorItem {
            name: "Full / Deep Listen".to_string(),
            value: skip_depth_counts[3],
            color: "#6de09f".to_string(),
        },
    ];

    let start_colors = [
        "#6de09f", "#b7c4ff", "#ffb599", "#7ad4f0", "#ffd97d", "#8a938b",
    ];
    let mut start_reason_vec: Vec<(&'static str, u64)> = start_reason_counts.into_iter().collect();
    start_reason_vec.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let start_reason_data: Vec<BehaviorItem> = start_reason_vec
        .into_iter()
        .enumerate()
        .map(|(idx, (name, value))| BehaviorItem {
            name: name.to_string(),
            value,
            color: start_colors[idx % start_colors.len()].to_string(),
        })
        .collect();

    let all_behavior_tracks: Vec<BehaviorTrackStat> = behavior_track_map
        .into_values()
        .map(|t| {
            let skip_rate = if t.total_plays > 0 {
                ((t.skips as f64 / t.total_plays as f64) * 100.0).round() as u64
            } else {
                0
            };
            let completion_rate = if t.total_plays > 0 {
                ((t.completions as f64 / t.total_plays as f64) * 100.0).round() as u64
            } else {
                0
            };
            let avg_ms_played = if t.total_plays > 0 {
                t.total_ms / t.total_plays
            } else {
                0
            };
            BehaviorTrackStat {
                name: t.name,
                artist: t.artist,
                uri: t.uri,
                album_image_url: t.album_image_url,
                total_plays: t.total_plays,
                skips: t.skips,
                instant_skips: t.instant_skips,
                completions: t.completions,
                skip_rate,
                completion_rate,
                avg_ms_played,
            }
        })
        .collect();

    let mut top_skipped_tracks: Vec<BehaviorTrackStat> = all_behavior_tracks
        .iter()
        .filter(|t| t.skips > 0)
        .cloned()
        .collect();
    top_skipped_tracks.sort_by(|a, b| {
        b.skips
            .cmp(&a.skips)
            .then_with(|| b.instant_skips.cmp(&a.instant_skips))
            .then_with(|| b.total_plays.cmp(&a.total_plays))
            .then_with(|| a.name.cmp(&b.name))
    });
    top_skipped_tracks.truncate(10);

    let mut top_completed_tracks: Vec<BehaviorTrackStat> = all_behavior_tracks
        .into_iter()
        .filter(|t| t.completions > 0)
        .collect();
    top_completed_tracks.sort_by(|a, b| {
        b.completions
            .cmp(&a.completions)
            .then_with(|| b.total_plays.cmp(&a.total_plays))
            .then_with(|| a.name.cmp(&b.name))
    });
    top_completed_tracks.truncate(10);

    let behavior = BehaviorAnalytics {
        reason_data,
        platform_data,
        completion_rate: if filtered_count > 0 {
            (completed_count as f64 / filtered_count as f64) * 100.0
        } else {
            0.0
        },
        skip_depth_data,
        start_reason_data,
        top_skipped_tracks,
        top_completed_tracks,
    };

    // Format Top Albums
    let mut top_albums: Vec<AlbumSummary> = album_map
        .into_values()
        .map(|a| {
            let mut top_song = String::new();
            let mut top_count = 0u64;
            for (t, c) in a.track_counts {
                if c > top_count || (c == top_count && t < top_song) {
                    top_count = c;
                    top_song = t;
                }
            }
            AlbumSummary {
                name: a.name,
                artist: a.artist,
                plays: a.plays,
                ms: a.ms,
                image_url: a.image_url,
                top_track: Some(top_song),
                top_track_plays: Some(top_count),
            }
        })
        .collect();
    top_albums.sort_by(|a, b| b.ms.cmp(&a.ms).then_with(|| a.name.cmp(&b.name)));
    top_albums.truncate(50);

    // Format Top Genres
    let mut genres_list: Vec<GenreItem> = genre_map
        .into_iter()
        .map(|(name, stat)| {
            let mut artists: Vec<(String, u64)> = stat.artist_counts.into_iter().collect();
            artists.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
            let top_artists: Vec<String> = artists.into_iter().take(3).map(|(n, _)| n).collect();
            GenreItem {
                name,
                plays: stat.plays,
                hours: round_1(stat.ms as f64 / 3_600_000.0),
                percentage: if total_genre_plays > 0 {
                    ((stat.plays as f64 / total_genre_plays as f64) * 100.0).round() as u64
                } else {
                    0
                },
                top_artists,
            }
        })
        .collect();
    genres_list.sort_by(|a, b| {
        b.hours
            .partial_cmp(&a.hours)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.plays.cmp(&a.plays))
            .then_with(|| a.name.cmp(&b.name))
    });

    let dominant_genre = genres_list.first().cloned();
    let total_genres_mapped = genres_list.len();
    let top_genres = TopGenresAnalytics {
        genres_list,
        total_genres_mapped,
        dominant_genre,
        total_plays: total_genre_plays,
        total_hours: round_1(total_genre_ms as f64 / 3_600_000.0),
    };

    VaultAnalyticsResult {
        velocity,
        calendar,
        duration_spectrum,
        sessions,
        discovery,
        golden_hour,
        behavior,
        top_albums,
        top_genres,
    }
}

/// Extracts a specific chart slice from `VaultAnalyticsResult`, matching `extractChartMetric` in `vault.ts`.
pub fn extract_chart_metric(analytics: &VaultAnalyticsResult, chart: Option<&str>) -> serde_json::Value {
    let key = chart.map(|s| s.trim().to_ascii_lowercase());
    match key.as_deref() {
        Some("velocity") => serde_json::to_value(&analytics.velocity).unwrap_or(serde_json::Value::Null),
        Some("calendar") => serde_json::to_value(&analytics.calendar).unwrap_or(serde_json::Value::Null),
        Some("duration") | Some("duration-spectrum") => {
            serde_json::to_value(&analytics.duration_spectrum).unwrap_or(serde_json::Value::Null)
        }
        Some("sessions") => serde_json::to_value(&analytics.sessions).unwrap_or(serde_json::Value::Null),
        Some("discovery") => serde_json::to_value(&analytics.discovery).unwrap_or(serde_json::Value::Null),
        Some("golden-hour") | Some("goldenhour") => {
            serde_json::to_value(&analytics.golden_hour).unwrap_or(serde_json::Value::Null)
        }
        Some("behavior") => serde_json::to_value(&analytics.behavior).unwrap_or(serde_json::Value::Null),
        Some("albums") | Some("top-albums") => {
            serde_json::to_value(&analytics.top_albums).unwrap_or(serde_json::Value::Null)
        }
        Some("genres") | Some("top-genres") => {
            serde_json::to_value(&analytics.top_genres).unwrap_or(serde_json::Value::Null)
        }
        _ => serde_json::to_value(analytics).unwrap_or(serde_json::Value::Null),
    }
}
