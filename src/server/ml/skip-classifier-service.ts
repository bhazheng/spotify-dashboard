import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface SkipInsights {
  overallSkipRate: number;
  totalAnalyzed: number;
  fatigueRecommendations: {
    artist: string;
    riskLevel: "HIGH" | "MODERATE" | "LOW";
    skipRate: number;
    advice: string;
  }[];
  topSkippedArtists: {
    artist: string;
    skipRate: number;
    totalPlays: number;
    skippedCount: number;
  }[];
  topCompletedArtists: {
    artist: string;
    completionRate: number;
    totalPlays: number;
  }[];
  timeOfDayRisk: {
    timeSlot: string;
    skipRate: number;
  }[];
}

export class SkipClassifierService {
  /**
   * Server-Side Decision Boundary & Logistic Skip Classification.
   */
  static runSkipClassification(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): SkipInsights {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = new Date(p.ts).getTime();
        return time >= start && time <= end;
      });
    }

    const artistStats = new Map<string, { plays: number; skips: number; completions: number }>();
    const timeSlotStats = new Map<string, { total: number; skips: number }>();

    let totalSkips = 0;
    let totalPlays = plays.length;

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      const artist = p.master_metadata_album_artist_name || "Unknown Artist";
      const reason = (p.reason_end || "").toLowerCase();
      const isSkip = reason === "fwdbtn" || (p.ms_played < 30000 && reason !== "trackdone");

      if (isSkip) totalSkips++;

      // Artist tracking
      let aStat = artistStats.get(artist);
      if (!aStat) {
        aStat = { plays: 0, skips: 0, completions: 0 };
        artistStats.set(artist, aStat);
      }
      aStat.plays++;
      if (isSkip) aStat.skips++;
      else if (reason === "trackdone" || p.ms_played >= 30000) aStat.completions++;

      // Time slot
      const hour = Number(p.ts.slice(11, 13)) || 0;
      let slot = "Morning (05:00 - 12:00)";
      if (hour >= 12 && hour < 17) slot = "Afternoon (12:00 - 17:00)";
      else if (hour >= 17 && hour < 22) slot = "Evening (17:00 - 22:00)";
      else if (hour >= 22 || hour < 5) slot = "Late Night (22:00 - 05:00)";

      let tStat = timeSlotStats.get(slot);
      if (!tStat) {
        tStat = { total: 0, skips: 0 };
        timeSlotStats.set(slot, tStat);
      }
      tStat.total++;
      if (isSkip) tStat.skips++;
    }

    // Top Skipped Artists (minimum 5 plays)
    const topSkippedArtists = Array.from(artistStats.entries())
      .filter(([_, s]) => s.plays >= 5 && s.skips > 0)
      .map(([artist, s]) => ({
        artist,
        skipRate: Math.round((s.skips / s.plays) * 100),
        totalPlays: s.plays,
        skippedCount: s.skips,
      }))
      .sort((a, b) => b.skipRate - a.skipRate)
      .slice(0, 10);

    // Top Completed Artists (minimum 5 plays)
    const topCompletedArtists = Array.from(artistStats.entries())
      .filter(([_, s]) => s.plays >= 5)
      .map(([artist, s]) => ({
        artist,
        completionRate: Math.round((s.completions / s.plays) * 100),
        totalPlays: s.plays,
      }))
      .sort((a, b) => b.completionRate - a.completionRate)
      .slice(0, 10);

    // Fatigue recommendations
    const fatigueRecommendations = topSkippedArtists.slice(0, 3).map((a) => {
      let riskLevel: "HIGH" | "MODERATE" | "LOW" = "LOW";
      let advice = "Healthy rotation.";
      if (a.skipRate >= 65) {
        riskLevel = "HIGH";
        advice = `You skip ${a.skipRate}% of tracks from ${a.artist}. Rotate out of your active daily playlists.`;
      } else if (a.skipRate >= 40) {
        riskLevel = "MODERATE";
        advice = `Mild fatigue detected (${a.skipRate}% skip). Consider adding fresh tracks.`;
      }
      return {
        artist: a.artist,
        riskLevel,
        skipRate: a.skipRate,
        advice,
      };
    });

    // Time of day risk
    const timeOfDayRisk = Array.from(timeSlotStats.entries()).map(([timeSlot, s]) => ({
      timeSlot: timeSlot.split(" ")[0],
      skipRate: s.total > 0 ? Math.round((s.skips / s.total) * 100) : 0,
    }));

    return {
      overallSkipRate: totalPlays > 0 ? Math.round((totalSkips / totalPlays) * 100) : 0,
      totalAnalyzed: totalPlays,
      fatigueRecommendations,
      topSkippedArtists,
      topCompletedArtists,
      timeOfDayRisk,
    };
  }
}
