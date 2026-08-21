import { getVaultDB } from "../vault-db";

export interface NextTrackPrediction {
  artist: string;
  trackName?: string;
  confidence: number;
  transitionCount: number;
  totalFromSource: number;
  evidenceSessionCount: number;
}

export interface TransitionNode {
  target: string;
  count: number;
  tracks: Record<string, number>;
}

export interface MarkovModel {
  artistTransitions: Record<string, Record<string, number>>;
  trackTransitions: Record<string, Record<string, number>>;
  artistTotals: Record<string, number>;
  totalTransitions: number;
  topArtists: string[];
}

/**
 * Builds a Markov Chain transition probability matrix across playback sessions.
 * Songs played within maxSessionGapMinutes of each other are considered in the same session.
 */
export async function buildMarkovTransitionModel(maxSessionGapMinutes: number = 30): Promise<MarkovModel> {
  const db = await getVaultDB();
  const tx = db.transaction(["plays", "tracks"], "readonly");
  const playStore = tx.objectStore("plays");
  const trackStore = tx.objectStore("tracks");

  const artistTransitions: Record<string, Record<string, number>> = {};
  const trackTransitions: Record<string, Record<string, number>> = {};
  const artistTotals: Record<string, number> = {};
  let totalTransitions = 0;

  // Track cache to avoid repeatedly querying IndexedDB
  const trackCache = new Map<string, { artist: string; name: string }>();

  const playIndex = playStore.index("by-timestamp");
  let cursor = await playIndex.openCursor();

  let prevPlay: { artist: string; track: string; timestamp: number } | null = null;
  const maxGapMs = maxSessionGapMinutes * 60 * 1000;

  while (cursor) {
    const play = cursor.value;
    // Skip brief skips (< 30s) when forming session paths
    if (play.msPlayed < 30000) {
      cursor = await cursor.continue();
      continue;
    }

    let trackInfo = trackCache.get(play.trackUri);
    if (!trackInfo) {
      const t = await trackStore.get(play.trackUri);
      if (t) {
        trackInfo = { artist: t.artist, name: t.name };
        trackCache.set(play.trackUri, trackInfo);
      }
    }

    if (trackInfo) {
      const currentPlay = {
        artist: trackInfo.artist,
        track: `${trackInfo.name} — ${trackInfo.artist}`,
        timestamp: play.timestamp,
      };

      if (prevPlay) {
        const gap = currentPlay.timestamp - prevPlay.timestamp;
        // If within the session window and not the exact same play log
        if (gap >= 0 && gap <= maxGapMs) {
          const fromArtist = prevPlay.artist;
          const toArtist = currentPlay.artist;

          if (!artistTransitions[fromArtist]) {
            artistTransitions[fromArtist] = {};
          }
          artistTransitions[fromArtist][toArtist] = (artistTransitions[fromArtist][toArtist] || 0) + 1;
          artistTotals[fromArtist] = (artistTotals[fromArtist] || 0) + 1;

          // Track level transitions
          const fromTrack = prevPlay.track;
          const toTrack = currentPlay.track;
          if (!trackTransitions[fromTrack]) {
            trackTransitions[fromTrack] = {};
          }
          trackTransitions[fromTrack][toTrack] = (trackTransitions[fromTrack][toTrack] || 0) + 1;

          totalTransitions++;
        }
      }

      prevPlay = currentPlay;
    }

    cursor = await cursor.continue();
  }

  // Top 100 most frequent seed artists
  const topArtists = Object.keys(artistTotals)
    .sort((a, b) => (artistTotals[b] || 0) - (artistTotals[a] || 0))
    .slice(0, 100);

  return {
    artistTransitions,
    trackTransitions,
    artistTotals,
    totalTransitions,
    topArtists,
  };
}

/**
 * Predicts the next most likely artists or tracks given a current artist or track.
 */
export function predictNextItem(
  model: MarkovModel,
  currentArtist: string,
  topK: number = 5
): NextTrackPrediction[] {
  const transitions = model.artistTransitions[currentArtist];
  if (!transitions) return [];

  const totalFromSource = model.artistTotals[currentArtist] || 1;

  const results: NextTrackPrediction[] = Object.entries(transitions)
    .map(([targetArtist, count]) => {
      const confidence = count / totalFromSource;
      return {
        artist: targetArtist,
        confidence: Math.round(confidence * 1000) / 10, // e.g. 34.5%
        transitionCount: count,
        totalFromSource,
        evidenceSessionCount: count,
      };
    })
    .sort((a, b) => b.transitionCount - a.transitionCount)
    .slice(0, topK);

  return results;
}
