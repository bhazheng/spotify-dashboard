import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface TrackLifecycle {
  trackName: string;
  artistName: string;
  uri?: string;
  totalPlays: number;
  totalHours: number;
  firstPlayed: string;
  lastPlayed: string;
  peakMonth: string;
  peakMonthPlays: number;
  halfLifeDays: number;
  decayRate: number; // 0 - 100%
  status: "SURGING" | "PEAK" | "DECAYING" | "DORMANT_LEGEND" | "EVERGREEN";
  monthlyTimeline: { month: string; plays: number }[];
}

export class ObsessionLifecycleService {
  /**
   * Server-Side Half-Life Exponential Decay & Burnout Prediction.
   */
  static runObsessionLifecycle(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): TrackLifecycle[] {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
        return time >= start && time <= end;
      });
    }

    const dScratch = new Date();

    const trackHistory = new Map<
      string,
      {
        trackName: string;
        artistName: string;
        uri?: string;
        plays: number;
        ms: number;
        firstTime: number;
        lastTime: number;
        monthlyCounts: Record<string, number>;
      }
    >();

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      if (p.ms_played < 25000) continue;
      const track = p.master_metadata_track_name;
      const artist = p.master_metadata_album_artist_name;
      if (!track || !artist) continue;

      const key = `${track}:::${artist}`;
      const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
      let ym = typeof p.ts === "string" && p.ts.length >= 7 ? p.ts.slice(0, 7) : "";
      if (!ym) {
        dScratch.setTime(time);
        ym = `${dScratch.getUTCFullYear()}-${String(dScratch.getUTCMonth() + 1).padStart(2, "0")}`;
      }

      let item = trackHistory.get(key);
      if (!item) {
        item = {
          trackName: track,
          artistName: artist,
          uri: p.spotify_track_uri,
          plays: 0,
          ms: 0,
          firstTime: time,
          lastTime: time,
          monthlyCounts: {},
        };
        trackHistory.set(key, item);
      } else if (!item.uri && p.spotify_track_uri) {
        item.uri = p.spotify_track_uri;
      }

      item.plays++;
      item.ms += p.ms_played;
      if (time < item.firstTime) item.firstTime = time;
      if (time > item.lastTime) item.lastTime = time;
      item.monthlyCounts[ym] = (item.monthlyCounts[ym] || 0) + 1;
    }

    const results: TrackLifecycle[] = [];
    const now = Date.now();

    trackHistory.forEach((item) => {
      if (item.plays < 10) return; // Only tracks with notable fixation

      let peakM = "";
      let peakPlays = 0;
      Object.entries(item.monthlyCounts).forEach(([m, count]) => {
        if (count > peakPlays) {
          peakPlays = count;
          peakM = m;
        }
      });

      const spanDays = Math.max(1, (item.lastTime - item.firstTime) / 86400000);
      const daysSinceLast = Math.max(0, (now - item.lastTime) / 86400000);

      // Decay Rate calculation
      const recentMonths = Object.keys(item.monthlyCounts).sort().slice(-2);
      const recentPlays = recentMonths.reduce((acc, m) => acc + item.monthlyCounts[m], 0);
      const decayRate = Math.min(100, Math.max(0, Math.round(((peakPlays - (recentPlays / 2)) / Math.max(1, peakPlays)) * 100)));

      let status: "SURGING" | "PEAK" | "DECAYING" | "DORMANT_LEGEND" | "EVERGREEN" = "EVERGREEN";
      if (spanDays > 300 && decayRate < 40) {
        status = "EVERGREEN";
      } else if (daysSinceLast > 180 && item.plays >= 25) {
        status = "DORMANT_LEGEND";
      } else if (decayRate > 65) {
        status = "DECAYING";
      } else if (decayRate < 20 && recentPlays >= 5) {
        status = "SURGING";
      } else {
        status = "PEAK";
      }

      const timeline = Object.entries(item.monthlyCounts)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, count]) => ({ month, plays: count }));

      results.push({
        trackName: item.trackName,
        artistName: item.artistName,
        uri: item.uri,
        totalPlays: item.plays,
        totalHours: Number((item.ms / 3600000).toFixed(1)),
        firstPlayed: new Date(item.firstTime).toISOString().slice(0, 10),
        lastPlayed: new Date(item.lastTime).toISOString().slice(0, 10),
        peakMonth: peakM,
        peakMonthPlays: peakPlays,
        halfLifeDays: Math.round(spanDays / 2),
        decayRate,
        status,
        monthlyTimeline: timeline,
      });
    });

    results.sort((a, b) => b.totalPlays - a.totalPlays);
    return results.slice(0, 25);
  }
}
