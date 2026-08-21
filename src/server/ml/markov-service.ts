import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface MarkovTransition {
  fromTrack: string;
  toTrack: string;
  count: number;
  probability: number;
}

export interface MarkovRecommendation {
  seedTrack: string;
  predictions: {
    track: string;
    artist: string;
    probability: number;
    count: number;
    confidence: "High" | "Medium" | "Emerging";
  }[];
  totalTransitionsFromSeed: number;
}

export interface MarkovModelSummary {
  totalUniqueTracks: number;
  totalTransitions: number;
  matrixDensity: number;
  topSequences: { sequence: string; count: number }[];
}

export class MarkovService {
  /**
   * Builds high-order Markov Chain Transition Matrix on server from chronological plays.
   */
  static buildTransitionMatrix(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    seedTrackQuery?: string
  ): {
    summary: MarkovModelSummary;
    recommendation?: MarkovRecommendation;
    topTrackList: string[];
  } {
    let plays = allPlays;
    if (dateRange) {
      const { start, end } = dateRange;
      plays = allPlays.filter((p) => {
        const time = new Date(p.ts).getTime();
        return time >= start && time <= end;
      });
    }

    const sortedPlays = [...plays].sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
    const transitions = new Map<string, Map<string, number>>();
    const trackCounts = new Map<string, number>();
    const SESSION_GAP_MS = 25 * 60 * 1000;

    let totalTransitionsCount = 0;

    for (let i = 0; i < sortedPlays.length - 1; i++) {
      const current = sortedPlays[i];
      const next = sortedPlays[i + 1];

      if (current.ms_played < 20000 || next.ms_played < 20000) continue;

      const currentTime = new Date(current.ts).getTime();
      const nextTime = new Date(next.ts).getTime();

      if (nextTime - (currentTime + current.ms_played) > SESSION_GAP_MS) continue;

      const fromKey = `${current.master_metadata_track_name || "Unknown"}:::${current.master_metadata_album_artist_name || ""}`;
      const toKey = `${next.master_metadata_track_name || "Unknown"}:::${next.master_metadata_album_artist_name || ""}`;

      if (fromKey === toKey) continue;

      trackCounts.set(fromKey, (trackCounts.get(fromKey) || 0) + 1);

      if (!transitions.has(fromKey)) {
        transitions.set(fromKey, new Map());
      }
      const fromMap = transitions.get(fromKey)!;
      fromMap.set(toKey, (fromMap.get(toKey) || 0) + 1);
      totalTransitionsCount++;
    }

    const topTrackList = Array.from(trackCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([k]) => k);

    // Compute summary
    const uniqueTracks = transitions.size;
    const maxPossibleTransitions = uniqueTracks * (uniqueTracks - 1);
    const density = maxPossibleTransitions > 0 ? (totalTransitionsCount / maxPossibleTransitions) * 100 : 0;

    const topSeqArray: { sequence: string; count: number }[] = [];
    transitions.forEach((nextMap, from) => {
      nextMap.forEach((count, to) => {
        if (count >= 2) {
          topSeqArray.push({
            sequence: `${from.replace(":::", " - ")} -> ${to.replace(":::", " - ")}`,
            count,
          });
        }
      });
    });
    topSeqArray.sort((a, b) => b.count - a.count);

    // If seed requested or fallback to top track
    let recommendation: MarkovRecommendation | undefined;
    const selectedSeed = seedTrackQuery || (topTrackList.length > 0 ? topTrackList[0] : "");

    if (selectedSeed && transitions.has(selectedSeed)) {
      const nextMap = transitions.get(selectedSeed)!;
      let totalFromSeed = 0;
      nextMap.forEach((cnt) => (totalFromSeed += cnt));

      const predictions = Array.from(nextMap.entries())
        .map(([toKey, count]) => {
          const [track, artist] = toKey.split(":::");
          const prob = totalFromSeed > 0 ? count / totalFromSeed : 0;
          let confidence: "High" | "Medium" | "Emerging" = "Emerging";
          if (count >= 4 || prob >= 0.35) confidence = "High";
          else if (count >= 2 || prob >= 0.15) confidence = "Medium";

          return {
            track,
            artist,
            count,
            probability: Math.round(prob * 100),
            confidence,
          };
        })
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

      recommendation = {
        seedTrack: selectedSeed.replace(":::", " - "),
        predictions,
        totalTransitionsFromSeed: totalFromSeed,
      };
    }

    return {
      summary: {
        totalUniqueTracks: uniqueTracks,
        totalTransitions: totalTransitionsCount,
        matrixDensity: Number(density.toFixed(2)),
        topSequences: topSeqArray.slice(0, 6),
      },
      recommendation,
      topTrackList,
    };
  }
}
