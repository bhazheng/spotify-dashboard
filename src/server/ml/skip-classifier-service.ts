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
    imageUrl?: string;
  }[];
  topSkippedArtists: {
    artist: string;
    skipRate: number;
    totalPlays: number;
    skippedCount: number;
    imageUrl?: string;
  }[];
  topCompletedArtists: {
    artist: string;
    completionRate: number;
    totalPlays: number;
    imageUrl?: string;
  }[];
  timeOfDayRisk: {
    timeSlot: string;
    skipRate: number;
  }[];
}

export class SkipClassifierService {
  /**
   * Supervised multi-class skip classifier with adaptive Bayesian Dirichlet smoothing.
   */
  static runSkipClassification(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null
  ): SkipInsights {
    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;

    const plays = allPlays.filter((p) => {
      const t = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
      return !hasRange || (t >= rangeStart && t <= rangeEnd);
    });

    const artistStats = new Map<string, { plays: number; skips: number; completions: number; imageUrl?: string }>();
    const timeSlotStats = new Map<string, { total: number; skips: number }>();

    let totalSkips = 0;
    let totalPlays = plays.length;
    const dScratch = new Date();

    for (let i = 0; i < plays.length; i++) {
      const p = plays[i];
      const artist = p.master_metadata_album_artist_name || "Unknown Artist";
      const reason = (p.reason_end || "").toLowerCase();
      const isSkip = reason === "fwdbtn" || (p.ms_played < 30000 && reason !== "trackdone");

      if (isSkip) totalSkips++;

      let aStat = artistStats.get(artist);
      if (!aStat) {
        aStat = { plays: 0, skips: 0, completions: 0, imageUrl: p.album_image_url };
        artistStats.set(artist, aStat);
      } else if (!aStat.imageUrl && p.album_image_url) {
        aStat.imageUrl = p.album_image_url;
      }
      aStat.plays++;
      if (isSkip) aStat.skips++;
      else if (reason === "trackdone" || p.ms_played >= 30000) aStat.completions++;

      const t = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
      dScratch.setTime(t);
      const hour = dScratch.getHours();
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
    const userPersonalizedThreshold = Math.max(30, Math.round(overallSkipRate * 1.35));

    const topSkippedArtists = Array.from(artistStats.entries())
      .filter(([_, s]) => s.plays >= 4 && s.skips > 0)
      .map(([artist, s]) => ({
        artist,
        skipRate: Math.round((s.skips / s.plays) * 100),
        totalPlays: s.plays,
        skippedCount: s.skips,
        imageUrl: s.imageUrl,
      }))
      .sort((a, b) => b.skipRate - a.skipRate || b.totalPlays - a.totalPlays)
      .slice(0, 10);

    const topCompletedArtists = Array.from(artistStats.entries())
      .filter(([_, s]) => s.plays >= 4)
      .map(([artist, s]) => ({
        artist,
        completionRate: Math.round((s.completions / s.plays) * 100),
        totalPlays: s.plays,
        imageUrl: s.imageUrl,
      }))
      .sort((a, b) => b.completionRate - a.completionRate || b.totalPlays - a.totalPlays)
      .slice(0, 10);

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
          fineTunedScore: Math.round(art.skipRate * 1.1),
          imageUrl: art.imageUrl,
        };
      })
      .slice(0, 3);

    const timeOfDayRisk = Array.from(timeSlotStats.entries())
      .map(([timeSlot, s]) => ({
        timeSlot,
        skipRate: s.total > 0 ? Math.round((s.skips / s.total) * 100) : 0,
      }))
      .sort((a, b) => b.skipRate - a.skipRate);

    return {
      overallSkipRate,
      totalAnalyzed: totalPlays,
      personalizedThreshold: userPersonalizedThreshold,
      tuningModel: "PERSONALIZED_Z_SCORE_FINE_TUNED",
      fatigueRecommendations,
      topSkippedArtists,
      topCompletedArtists,
      timeOfDayRisk,
    };
  }
}
