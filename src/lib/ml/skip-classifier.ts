import { getVaultDB } from "../vault-db";

export interface SkipModelFeatures {
  hour: number;
  dayOfWeek: number;
  isWeekend: boolean;
  platform: string;
  artist: string;
  msPlayed: number;
  reasonStart: string;
  reasonEnd: string;
  isSkipped: boolean;
}

export interface SkipInsights {
  overallSkipRate: number;
  totalLogsAnalyzed: number;
  timeOfDayRisk: {
    hour: number;
    label: string;
    skipRate: number;
    totalPlays: number;
  }[];
  startReasonRisk: {
    reason: string;
    skipRate: number;
    totalPlays: number;
  }[];
  topSkippedArtists: {
    artist: string;
    skipRate: number;
    totalPlays: number;
    skippedPlays: number;
  }[];
  topCompletedArtists: {
    artist: string;
    completionRate: number;
    totalPlays: number;
    completedPlays: number;
  }[];
  fatigueRecommendations: {
    artist: string;
    advice: string;
    riskLevel: "HIGH" | "MEDIUM" | "LOW";
  }[];
}

/**
 * Predicts the skip probability given artist, hour of day, and starting trigger.
 */
export async function analyzeSkipPatterns(): Promise<SkipInsights> {
  const db = await getVaultDB();
  const tx = db.transaction(["plays", "tracks"], "readonly");
  const playStore = tx.objectStore("plays");
  const trackStore = tx.objectStore("tracks");

  let totalLogs = 0;
  let totalSkips = 0;

  const hourStats: Record<number, { total: number; skipped: number }> = {};
  const startReasonStats: Record<string, { total: number; skipped: number }> = {};
  const artistStats: Record<string, { total: number; skipped: number }> = {};

  const trackCache = new Map<string, string>();
  let cursor = await playStore.openCursor();

  while (cursor) {
    const play = cursor.value;
    totalLogs++;

    const isSkip = play.reasonEnd === "fwdbtn" || (play.msPlayed > 0 && play.msPlayed < 30000);
    if (isSkip) totalSkips++;

    const d = new Date(play.timestamp);
    const hour = d.getHours();
    if (!hourStats[hour]) hourStats[hour] = { total: 0, skipped: 0 };
    hourStats[hour].total++;
    if (isSkip) hourStats[hour].skipped++;

    const reason = play.reasonEnd || "unknown";
    if (!startReasonStats[reason]) startReasonStats[reason] = { total: 0, skipped: 0 };
    startReasonStats[reason].total++;
    if (isSkip) startReasonStats[reason].skipped++;

    let artist = trackCache.get(play.trackUri);
    if (!artist) {
      const t = await trackStore.get(play.trackUri);
      if (t) {
        artist = t.artist;
        trackCache.set(play.trackUri, artist);
      }
    }

    if (artist) {
      if (!artistStats[artist]) artistStats[artist] = { total: 0, skipped: 0 };
      artistStats[artist].total++;
      if (isSkip) artistStats[artist].skipped++;
    }

    cursor = await cursor.continue();
  }

  const overallSkipRate = totalLogs > 0 ? Math.round((totalSkips / totalLogs) * 1000) / 10 : 0;

  const timeOfDayRisk = Object.entries(hourStats)
    .map(([hStr, s]) => {
      const h = parseInt(hStr, 10);
      const ampm = h >= 12 ? "PM" : "AM";
      const displayHour = h % 12 || 12;
      return {
        hour: h,
        label: `${displayHour} ${ampm}`,
        skipRate: Math.round((s.skipped / (s.total || 1)) * 1000) / 10,
        totalPlays: s.total,
      };
    })
    .sort((a, b) => a.hour - b.hour);

  const startReasonRisk = Object.entries(startReasonStats)
    .filter(([_, s]) => s.total > 50)
    .map(([reason, s]) => ({
      reason,
      skipRate: Math.round((s.skipped / (s.total || 1)) * 1000) / 10,
      totalPlays: s.total,
    }))
    .sort((a, b) => b.skipRate - a.skipRate);

  const artistList = Object.entries(artistStats).filter(([_, s]) => s.total >= 30);

  const topSkippedArtists = artistList
    .map(([artist, s]) => ({
      artist,
      skipRate: Math.round((s.skipped / s.total) * 1000) / 10,
      totalPlays: s.total,
      skippedPlays: s.skipped,
    }))
    .sort((a, b) => b.skipRate - a.skipRate)
    .slice(0, 10);

  const topCompletedArtists = artistList
    .map(([artist, s]) => ({
      artist,
      completionRate: Math.round(((s.total - s.skipped) / s.total) * 1000) / 10,
      totalPlays: s.total,
      completedPlays: s.total - s.skipped,
    }))
    .sort((a, b) => b.completionRate - a.completionRate)
    .slice(0, 10);

  // Generate actionable auto-recommendations
  const fatigueRecommendations = topSkippedArtists.slice(0, 5).map((a) => {
    let riskLevel: "HIGH" | "MEDIUM" | "LOW" = "LOW";
    let advice = "";
    if (a.skipRate >= 45) {
      riskLevel = "HIGH";
      advice = `High fatigue detected (${a.skipRate}% skip). Remove from active shuffle or isolate to focused album sessions.`;
    } else if (a.skipRate >= 30) {
      riskLevel = "MEDIUM";
      advice = `Moderate skip rate (${a.skipRate}%). Best played during peak completion hours.`;
    } else {
      riskLevel = "LOW";
      advice = `Healthy engagement pattern.`;
    }
    return {
      artist: a.artist,
      advice,
      riskLevel,
    };
  });

  return {
    overallSkipRate,
    totalLogsAnalyzed: totalLogs,
    timeOfDayRisk,
    startReasonRisk,
    topSkippedArtists,
    topCompletedArtists,
    fatigueRecommendations,
  };
}
