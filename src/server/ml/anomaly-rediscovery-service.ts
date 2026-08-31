import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface Artifact {
  trackName: string;
  artistName: string;
  albumName?: string;
  albumImageUrl?: string;
  peakPeriod: string;
  peakPlays: number;
  recentPlays: number;
  dropoffPct: number; // 0 - 100%
  totalPlays: number;
  totalHours: number;
  uri: string;
  status: "BURIED_TREASURE" | "COLD_TURKEY" | "SUDDEN_DROP" | "FADED_ANTHEM";
}

export class AnomalyRediscoveryService {
  /**
   * High-Performance Server-Side Isolation Anomaly Detector for Abandoned High-Obsession Gems.
   */
  static runRediscovery(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): Artifact[] {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return time >= start && time <= end;
      });
    }

    if (plays.length === 0) return [];

    const dScratch = new Date();

    // Track metadata & chronological monthly bucket mapping
    const trackStats = new Map<
      string,
      {
        trackName: string;
        artistName: string;
        albumName?: string;
        albumImageUrl?: string;
        uri: string;
        totalPlays: number;
        totalMs: number;
        monthlyCounts: Record<string, number>;
      }
    >();

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      if (p.ms_played < 20000) continue;

      const track = p.master_metadata_track_name;
      const artist = p.master_metadata_album_artist_name;
      if (!track || !artist) continue;

      const key = `${track}:::${artist}`;
      let ym = typeof p.ts === "string" && p.ts.length >= 7 ? p.ts.slice(0, 7) : "";
      if (!ym) {
        const t = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        dScratch.setTime(t);
        ym = `${dScratch.getUTCFullYear()}-${String(dScratch.getUTCMonth() + 1).padStart(2, "0")}`;
      }

      let stat = trackStats.get(key);
      if (!stat) {
        stat = {
          trackName: track,
          artistName: artist,
          albumName: p.master_metadata_album_album_name,
          albumImageUrl: p.album_image_url,
          uri: p.spotify_track_uri || "",
          totalPlays: 0,
          totalMs: 0,
          monthlyCounts: {},
        };
        trackStats.set(key, stat);
      }

      stat.totalPlays++;
      stat.totalMs += p.ms_played;
      stat.monthlyCounts[ym] = (stat.monthlyCounts[ym] || 0) + 1;
      if (!stat.albumImageUrl && p.album_image_url) {
        stat.albumImageUrl = p.album_image_url;
      }
    }

    const allMonths = Array.from(
      new Set(
        plays.map((p) => {
          if (typeof p.ts === "string" && p.ts.length >= 7) return p.ts.slice(0, 7);
          const t = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
          dScratch.setTime(t);
          return `${dScratch.getUTCFullYear()}-${String(dScratch.getUTCMonth() + 1).padStart(2, "0")}`;
        })
      )
    ).sort();

    // Determine threshold cutoff for "Past" vs "Recent"
    // Recent is the last 25% of observed months (or at least the last 2 months)
    const recentCutoffIdx = Math.max(1, Math.floor(allMonths.length * 0.75));
    const pastMonths = new Set(allMonths.slice(0, recentCutoffIdx));
    const recentMonths = new Set(allMonths.slice(recentCutoffIdx));

    const findings: Artifact[] = [];

    trackStats.forEach((stat) => {
      // Must have at least 6 total plays to qualify as an obsession artifact
      if (stat.totalPlays < 6) return;

      let peakCount = 0;
      let peakPeriod = "";
      let pastPlays = 0;
      let recentPlays = 0;

      Object.entries(stat.monthlyCounts).forEach(([ym, count]) => {
        if (count > peakCount) {
          peakCount = count;
          peakPeriod = ym;
        }

        if (pastMonths.has(ym)) {
          pastPlays += count;
        } else if (recentMonths.has(ym)) {
          recentPlays += count;
        }
      });

      // Anomaly Condition: Heavy past engagement, but near-zero recent engagement
      if (pastPlays >= 5 && recentPlays <= Math.max(1, Math.floor(pastPlays * 0.15))) {
        const dropoffPct = Math.min(
          100,
          Math.max(
            50,
            Math.round(((pastPlays - recentPlays) / Math.max(1, pastPlays)) * 100)
          )
        );

        let status: "BURIED_TREASURE" | "COLD_TURKEY" | "SUDDEN_DROP" | "FADED_ANTHEM" = "BURIED_TREASURE";
        if (dropoffPct >= 95 && pastPlays >= 15) {
          status = "COLD_TURKEY";
        } else if (dropoffPct >= 85) {
          status = "BURIED_TREASURE";
        } else if (recentPlays === 0) {
          status = "SUDDEN_DROP";
        } else {
          status = "FADED_ANTHEM";
        }

        findings.push({
          trackName: stat.trackName,
          artistName: stat.artistName,
          albumName: stat.albumName,
          albumImageUrl: stat.albumImageUrl,
          peakPeriod,
          peakPlays: peakCount,
          recentPlays,
          dropoffPct,
          totalPlays: stat.totalPlays,
          totalHours: Number((stat.totalMs / 3600000).toFixed(1)),
          uri: stat.uri,
          status,
        });
      }
    });

    // Sort by most extreme dropoff percentage and total plays
    findings.sort((a, b) => b.dropoffPct - a.dropoffPct || b.totalPlays - a.totalPlays);

    return findings.slice(0, 20);
  }
}
