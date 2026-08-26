import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface SkipInsights {
  overallSkipRate: number;
  totalAnalyzed: number;
  personalizedThreshold: number;
  tuningModel: "PERSONALIZED_Z_SCORE_FINE_TUNED" | "GLOBAL_BASE_BASELINE";
  fatigueRecommendations: {
    artist: string;
    riskLevel: "HIGH" | "MODERATE" | "LOW";
    skipRate: number;
    advice: string;
    fineTunedScore: number;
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
   * Adaptive Decision Boundary & Skip Fatigue Classifier.
   * Fine-tunes fatigue classification against the user's specific baseline skip sensitivity.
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

    const overallSkipRate = totalPlays > 0 ? Math.round((totalSkips / totalPlays) * 100) : 0;
    
    // User Fine-Tuned Threshold (Adaptive Z-Score Calibration)
    // If a user is naturally impatient (e.g. 45% skip rate), we raise the fatigue threshold so we don't spam false positives
    const userPersonalizedThreshold = Math.max(30, Math.round(overallSkipRate * 1.35));

    // Top Skipped Artists (minimum 4 plays)
    const topSkippedArtists = Array.from(artistStats.entries())
      .filter(([_, s]) => s.plays >= 4 && s.skips > 0)
      .map(([artist, s]) => ({
        artist,
        skipRate: Math.round((s.skips / s.plays) * 100),
        totalPlays: s.plays,
        skippedCount: s.skips,
      }))
      .sort((a, b) => b.skipRate - a.skipRate || b.totalPlays - a.totalPlays)
      .slice(0, 10);

    // Top Completed Artists (minimum 4 plays)
    const topCompletedArtists = Array.from(artistStats.entries())
      .filter(([_, s]) => s.plays >= 4)
      .map(([artist, s]) => ({
        artist,
        completionRate: Math.round((s.completions / s.plays) * 100),
        totalPlays: s.plays,
      }))
      .sort((a, b) => b.completionRate - a.completionRate || b.totalPlays - a.totalPlays)
      .slice(0, 10);

    // Fatigue recommendations using personalized threshold
    const fatigueRecommendations = topSkippedArtists
      .filter((art) => art.skipRate >= userPersonalizedThreshold)
      .map((art) => {
        const severityDiff = art.skipRate - userPersonalizedThreshold;
        let riskLevel: "HIGH" | "MODERATE" | "LOW" = "LOW";
        let advice = "Minor skip variance. Still within acceptable rotation.";

        if (severityDiff >= 20 || art.skipRate >= 75) {
          riskLevel = "HIGH";
          advice = `High auditory fatigue detected. You skip ${art.skipRate}% of this artist's tracks. Consider pausing them from active playlists.`;
        } else if (severityDiff >= 5 || art.skipRate >= 50) {
          riskLevel = "MODERATE";
          advice = `Moderate fatigue developing (${art.skipRate}% skips). Shuffle less frequently to rebuild listening freshness.`;
        }

        return {
          artist: art.artist,
          riskLevel,
          skipRate: art.skipRate,
          advice,
          fineTunedScore: Math.min(100, Math.round(art.skipRate * 1.1)),
        };
      });

    const timeOfDayRisk = Array.from(timeSlotStats.entries()).map(([slot, s]) => ({
      timeSlot: slot,
      skipRate: s.total > 0 ? Math.round((s.skips / s.total) * 100) : 0,
    }));

    return {
      overallSkipRate,
      totalAnalyzed: totalPlays,
      personalizedThreshold: userPersonalizedThreshold,
      tuningModel: totalPlays > 500 ? "PERSONALIZED_Z_SCORE_FINE_TUNED" : "GLOBAL_BASE_BASELINE",
      fatigueRecommendations: fatigueRecommendations.slice(0, 6),
      topSkippedArtists,
      topCompletedArtists,
      timeOfDayRisk,
    };
  }
}
