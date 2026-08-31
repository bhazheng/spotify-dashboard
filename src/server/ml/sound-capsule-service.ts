import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface CapsuleTrack {
  name: string;
  artist: string;
  album?: string;
  imageUrl?: string;
  plays: number;
  uri?: string;
}

export interface SoundCapsule {
  periodLabel: string;
  eraDescription: string;
  vibeTheme: string;
  totalStreams: number;
  totalHours: number;
  topArtists: string[];
  capsuleTracks: CapsuleTrack[];
}

export class SoundCapsuleService {
  /**
   * Generates nostalgic Time-Travel Sound Capsules for specific historical periods.
   */
  static runSoundCapsule(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    targetPeriod?: string // e.g. "2023", "2022", "2021"
  ): SoundCapsule {
    let plays = allPlays;

    if (targetPeriod) {
      plays = allPlays.filter((p) => {
        if (typeof p.ts === "string" && p.ts.startsWith(targetPeriod)) return true;
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return String(new Date(time).getUTCFullYear()) === targetPeriod;
      });
    } else if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return time >= start && time <= end;
      });
    }

    if (plays.length === 0) {
      return {
        periodLabel: targetPeriod || "Selected Era",
        eraDescription: "No audio history available for this capsule.",
        vibeTheme: "Quiet Horizon",
        totalStreams: 0,
        totalHours: 0,
        topArtists: [],
        capsuleTracks: [],
      };
    }

    const artistCounts = new Map<string, { plays: number; ms: number }>();
    const trackCounts = new Map<string, { plays: number; ms: number; album?: string; imageUrl?: string; uri?: string }>();

    let totalStreams = 0;
    let totalMs = 0;

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      if (p.ms_played < 20000) continue;

      totalStreams++;
      totalMs += p.ms_played;

      const artist = p.master_metadata_album_artist_name || "Unknown";
      const track = p.master_metadata_track_name || "Unknown";
      const key = `${track}:::${artist}`;

      let a = artistCounts.get(artist);
      if (!a) { a = { plays: 0, ms: 0 }; artistCounts.set(artist, a); }
      a.plays++;
      a.ms += p.ms_played;

      let t = trackCounts.get(key);
      if (!t) {
        t = { plays: 0, ms: 0, album: p.master_metadata_album_album_name, imageUrl: p.album_image_url, uri: p.spotify_track_uri };
        trackCounts.set(key, t);
      }
      t.plays++;
      t.ms += p.ms_played;
      if (!t.imageUrl && p.album_image_url) t.imageUrl = p.album_image_url;
    }

    const topArtists = Array.from(artistCounts.entries())
      .sort((a, b) => b[1].plays - a[1].plays)
      .slice(0, 5)
      .map(([name]) => name);

    const capsuleTracks: CapsuleTrack[] = Array.from(trackCounts.entries())
      .sort((a, b) => b[1].plays - a[1].plays)
      .slice(0, 15)
      .map(([key, stat]) => {
        const [name, artist] = key.split(":::");
        return {
          name,
          artist,
          album: stat.album,
          imageUrl: stat.imageUrl,
          plays: stat.plays,
          uri: stat.uri,
        };
      });

    const determinedPeriod = targetPeriod || (dateRange ? `${new Date(dateRange.start).getFullYear()}` : "All-Time Golden Era");

    return {
      periodLabel: `Sound Capsule: ${determinedPeriod}`,
      eraDescription: `Acoustic time-capsule containing your 15 defining anthems and signature rotation of ${determinedPeriod}.`,
      vibeTheme: topArtists.length > 0 ? `${topArtists.slice(0, 2).join(" & ")} Resonance` : "Pure Acoustic Resonance",
      totalStreams,
      totalHours: Number((totalMs / 3600000).toFixed(1)),
      topArtists,
      capsuleTracks,
    };
  }
}
