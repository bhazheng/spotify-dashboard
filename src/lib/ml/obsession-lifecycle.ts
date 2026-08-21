import { getVaultDB } from "../vault-db";

export interface ObsessionLifecycleStatus {
  artist: string;
  stage: "RISING" | "PEAK_OBSESSION" | "STABLE_CLASSIC" | "BURNOUT_CHURN" | "EMERGING";
  peakMonth: string;
  peakPlaysInMonth: number;
  recentPlays30d: number;
  totalLifetimePlays: number;
  velocityTrend: number; // Positive = growing, negative = declining
  badgeColor: string;
  description: string;
}

export interface ObsessionReport {
  analyzedArtists: ObsessionLifecycleStatus[];
  currentActiveObsessions: ObsessionLifecycleStatus[];
  churnedLegends: ObsessionLifecycleStatus[];
}

/**
 * Categorizes top artists into lifecycle obsession stages based on monthly time-series distribution.
 */
export async function analyzeObsessionLifecycles(limit: number = 30): Promise<ObsessionReport> {
  const db = await getVaultDB();
  const tx = db.transaction(["plays", "tracks"], "readonly");
  const playStore = tx.objectStore("plays");
  const trackStore = tx.objectStore("tracks");

  const artistMonthlyCounts: Record<string, Record<string, number>> = {};
  const artistTotals: Record<string, number> = {};
  const trackCache = new Map<string, string>();

  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
  const sixtyDaysAgo = now - 60 * 24 * 60 * 60 * 1000;

  const artistRecent30: Record<string, number> = {};
  const artistPrior30: Record<string, number> = {};

  const playIndex = playStore.index("by-timestamp");
  let cursor = await playIndex.openCursor();

  while (cursor) {
    const play = cursor.value;
    if (play.msPlayed >= 30000) {
      let artist = trackCache.get(play.trackUri);
      if (!artist) {
        const t = await trackStore.get(play.trackUri);
        if (t) {
          artist = t.artist;
          trackCache.set(play.trackUri, artist);
        }
      }

      if (artist) {
        const d = new Date(play.timestamp);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

        if (!artistMonthlyCounts[artist]) artistMonthlyCounts[artist] = {};
        artistMonthlyCounts[artist][ym] = (artistMonthlyCounts[artist][ym] || 0) + 1;
        artistTotals[artist] = (artistTotals[artist] || 0) + 1;

        if (play.timestamp >= thirtyDaysAgo) {
          artistRecent30[artist] = (artistRecent30[artist] || 0) + 1;
        } else if (play.timestamp >= sixtyDaysAgo) {
          artistPrior30[artist] = (artistPrior30[artist] || 0) + 1;
        }
      }
    }
    cursor = await cursor.continue();
  }

  // Pick top artists by total volume
  const topArtists = Object.keys(artistTotals)
    .sort((a, b) => (artistTotals[b] || 0) - (artistTotals[a] || 0))
    .slice(0, limit);

  const analyzedArtists: ObsessionLifecycleStatus[] = topArtists.map((artist) => {
    const monthly = artistMonthlyCounts[artist] || {};
    const months = Object.keys(monthly).sort();

    let peakMonth = "";
    let peakPlaysInMonth = 0;
    for (const [m, count] of Object.entries(monthly)) {
      if (count > peakPlaysInMonth) {
        peakPlaysInMonth = count;
        peakMonth = m;
      }
    }

    const total = artistTotals[artist] || 0;
    const recent30 = artistRecent30[artist] || 0;
    const prior30 = artistPrior30[artist] || 0;
    const velocityTrend = recent30 - prior30;

    // Calculate month distribution variance
    const activeMonthsCount = months.length;
    const isSingleMonthSpike = peakPlaysInMonth / Math.max(1, total) > 0.45;

    let stage: ObsessionLifecycleStatus["stage"] = "STABLE_CLASSIC";
    let badgeColor = "bg-primary/10 text-primary border-primary/30";
    let description = "Consistent presence across multiple years.";

    if (recent30 >= 20 && velocityTrend >= 10) {
      stage = "RISING";
      badgeColor = "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
      description = "Rapidly climbing plays in recent days. Peak approaching.";
    } else if (recent30 >= 25 && peakPlaysInMonth > 50 && months[months.length - 1] === peakMonth) {
      stage = "PEAK_OBSESSION";
      badgeColor = "bg-amber-500/10 text-amber-400 border-amber-500/30";
      description = "Currently at the absolute fever pitch of listening frequency.";
    } else if (recent30 === 0 && prior30 === 0 && total >= 300 && isSingleMonthSpike) {
      stage = "BURNOUT_CHURN";
      badgeColor = "bg-rose-500/10 text-rose-400 border-rose-500/30";
      description = `Historic obsession that exhausted in ${peakMonth}. Minimal recent plays.`;
    } else if (activeMonthsCount <= 3 && total < 100) {
      stage = "EMERGING";
      badgeColor = "bg-blue-500/10 text-blue-400 border-blue-500/30";
      description = "New entry to your library with promising upward growth.";
    }

    return {
      artist,
      stage,
      peakMonth,
      peakPlaysInMonth,
      recentPlays30d: recent30,
      totalLifetimePlays: total,
      velocityTrend,
      badgeColor,
      description,
    };
  });

  const currentActiveObsessions = analyzedArtists.filter(
    (a) => a.stage === "PEAK_OBSESSION" || a.stage === "RISING"
  );
  const churnedLegends = analyzedArtists.filter((a) => a.stage === "BURNOUT_CHURN");

  return {
    analyzedArtists,
    currentActiveObsessions,
    churnedLegends,
  };
}
