use std::collections::HashMap;

use chrono::Datelike;

use crate::time::{format_ymd, round_1, utc_datetime};
use crate::types::{CapsuleTrack, DateRangeFilter, PlayRecord, SoundCapsule};

struct TrackAcc {
    plays: u64,
    album: Option<String>,
    image_url: Option<String>,
    uri: Option<String>,
}

/// Generates nostalgic Time-Travel Sound Capsules for specific historical periods.
pub fn run_sound_capsule(
    all_plays: &[PlayRecord],
    date_range: Option<DateRangeFilter>,
    target_period: Option<&str>,
) -> SoundCapsule {
    let target_period = target_period.map(str::trim).filter(|s| !s.is_empty());

    let mut artist_counts: HashMap<String, u64> = HashMap::new();
    let mut track_counts: HashMap<(String, String), TrackAcc> = HashMap::new();

    let mut matched_any = false;
    let mut total_streams: u64 = 0;
    let mut total_ms: u64 = 0;

    for p in all_plays {
        if let Some(tp) = target_period {
            let dt = utc_datetime(p.ts);
            let ymd = format_ymd(&dt);
            if !ymd.starts_with(tp) && dt.year().to_string() != tp {
                continue;
            }
        } else if let Some(dr) = date_range {
            if p.ts < dr.start || p.ts > dr.end {
                continue;
            }
        }

        matched_any = true;
        if p.ms_played < 20_000 {
            continue;
        }

        total_streams += 1;
        total_ms += p.ms_played as u64;

        let artist = if p.master_metadata_album_artist_name.is_empty() {
            "Unknown".to_string()
        } else {
            p.master_metadata_album_artist_name.clone()
        };
        let track = if p.master_metadata_track_name.is_empty() {
            "Unknown".to_string()
        } else {
            p.master_metadata_track_name.clone()
        };

        *artist_counts.entry(artist.clone()).or_insert(0) += 1;

        let t = track_counts
            .entry((track, artist))
            .or_insert_with(|| TrackAcc {
                plays: 0,
                album: p.master_metadata_album_album_name.clone(),
                image_url: p.album_image_url.clone(),
                uri: p.spotify_track_uri.clone(),
            });
        t.plays += 1;
        if t.image_url.is_none() {
            if let Some(ref img) = p.album_image_url {
                if !img.is_empty() {
                    t.image_url = Some(img.clone());
                }
            }
        }
    }

    if !matched_any {
        return SoundCapsule {
            period_label: target_period.unwrap_or("Selected Era").to_string(),
            era_description: "No audio history available for this capsule.".to_string(),
            vibe_theme: "Quiet Horizon".to_string(),
            total_streams: 0,
            total_hours: 0.0,
            top_artists: Vec::new(),
            capsule_tracks: Vec::new(),
        };
    }

    let mut sorted_artists: Vec<(String, u64)> = artist_counts.into_iter().collect();
    sorted_artists.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let top_artists: Vec<String> = sorted_artists.into_iter().take(5).map(|(n, _)| n).collect();

    let mut sorted_tracks: Vec<((String, String), TrackAcc)> = track_counts.into_iter().collect();
    sorted_tracks.sort_by(|a, b| {
        b.1.plays
            .cmp(&a.1.plays)
            .then_with(|| a.0 .0.cmp(&b.0 .0))
    });
    let capsule_tracks: Vec<CapsuleTrack> = sorted_tracks
        .into_iter()
        .take(15)
        .map(|((name, artist), stat)| CapsuleTrack {
            name,
            artist,
            album: stat.album,
            image_url: stat.image_url,
            plays: stat.plays,
            uri: stat.uri,
        })
        .collect();

    let determined_period = if let Some(tp) = target_period {
        tp.to_string()
    } else if let Some(dr) = date_range {
        utc_datetime(dr.start).year().to_string()
    } else {
        "All-Time Golden Era".to_string()
    };

    let vibe_theme = if top_artists.is_empty() {
        "Pure Acoustic Resonance".to_string()
    } else {
        let joined = top_artists.iter().take(2).cloned().collect::<Vec<_>>().join(" & ");
        format!("{joined} Resonance")
    };

    SoundCapsule {
        period_label: format!("Sound Capsule: {determined_period}"),
        era_description: format!(
            "Acoustic time-capsule containing your 15 defining anthems and signature rotation of {determined_period}."
        ),
        vibe_theme,
        total_streams,
        total_hours: round_1(total_ms as f64 / 3_600_000.0),
        top_artists,
        capsule_tracks,
    }
}
