import { PlayLog, DateRangeFilter } from "@/shared/types";

export interface MarkovPrediction {
  track: string;
  artist: string;
  probability: number;
  count: number;
  confidence: "High" | "Medium" | "Emerging";
  fineTunedScore: number;
  albumImageUrl?: string;
  spotifyUri?: string;
}

export interface MarkovRecommendation {
  seedTrack: string;
  seedAlbumImageUrl?: string;
  predictions: MarkovPrediction[];
  totalTransitionsFromSeed: number;
  tuningModel: "HYBRID_BAYESIAN_FINE_TUNED" | "COLD_START_BASE_PRIOR";
}

export interface MarkovModelSummary {
  totalUniqueTracks: number;
  totalTransitions: number;
  matrixDensity: number;
  topSequences: { sequence: string; count: number }[];
  tuningStatus: string;
}

const GLOBAL_ARTIST_HARMONIC_PRIORS: Record<string, string[]> = {
  "arctic monkeys": ["the strokes", "the 1975", "franz ferdinand", "foals"],
  "the strokes": ["arctic monkeys", "phoenix", "interpol", "vampire weekend"],
  "kendrick lamar": ["j. cole", "kanye west", "travis scott", "tyler, the creator"],
  "taylor swift": ["olivia rodrigo", "phoebe bridgers", "sabrina carpenter", "lorde"],
  "radiohead": ["the smile", "thom yorke", "portishead", "massive attack"],
  "daft punk": ["justice", "kavinsky", "gesaffelstein", "breakbot"],
  "tame impala": ["pond", "unknown mortal orchestra", "mgmt", "mac demarco"],
  "the weeknd": ["gesaffelstein", "kavinsky", "lana del rey", "post malone"],
};

export class MarkovService {
  /**
   * Builds the transition matrix and returns predictions with full album cover metadata.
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
    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;

    const filtered = allPlays.filter((p) => {
      const t = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
      return !hasRange || (t >= rangeStart && t <= rangeEnd);
    });

    const sortedPlays = filtered;

    const transitions = new Map<string, Map<string, number>>();
    const trackCounts = new Map<string, number>();
    const trackMetadataMap = new Map<string, { albumImageUrl?: string; spotifyUri?: string }>();
    const artistTracksMap = new Map<string, string[]>();

    const SESSION_GAP_MS = 25 * 60 * 1000;
    let totalTransitionsCount = 0;

    for (let i = 0; i < sortedPlays.length - 1; i++) {
      const current = sortedPlays[i];
      const next = sortedPlays[i + 1];

      if (current.ms_played < 20000 || next.ms_played < 20000) continue;

      const currentTime = typeof current.ts === "number" ? current.ts : (Number(current.ts) || new Date(current.ts).getTime());
      const nextTime = typeof next.ts === "number" ? next.ts : (Number(next.ts) || new Date(next.ts).getTime());

      if (nextTime - (currentTime + current.ms_played) > SESSION_GAP_MS) continue;

      const currentTrack = current.master_metadata_track_name || "Unknown";
      const currentArtist = current.master_metadata_album_artist_name || "";
      const nextTrack = next.master_metadata_track_name || "Unknown";
      const nextArtist = next.master_metadata_album_artist_name || "";

      const fromKey = `${currentTrack}:::${currentArtist}`;
      const toKey = `${nextTrack}:::${nextArtist}`;

      if (fromKey === toKey) continue;

      trackCounts.set(fromKey, (trackCounts.get(fromKey) || 0) + 1);

      if (!trackMetadataMap.has(fromKey) && (current.album_image_url || current.spotify_track_uri)) {
        trackMetadataMap.set(fromKey, { albumImageUrl: current.album_image_url, spotifyUri: current.spotify_track_uri });
      }
      if (!trackMetadataMap.has(toKey) && (next.album_image_url || next.spotify_track_uri)) {
        trackMetadataMap.set(toKey, { albumImageUrl: next.album_image_url, spotifyUri: next.spotify_track_uri });
      }

      const aLower = nextArtist.toLowerCase();
      if (!artistTracksMap.has(aLower)) artistTracksMap.set(aLower, []);
      const aList = artistTracksMap.get(aLower)!;
      if (!aList.includes(toKey)) aList.push(toKey);

      if (!transitions.has(fromKey)) {
        transitions.set(fromKey, new Map());
      }
      const fromMap = transitions.get(fromKey)!;
      fromMap.set(toKey, (fromMap.get(toKey) || 0) + 1);
      totalTransitionsCount++;
    }

    const uniqueTracksCount = trackCounts.size;
    const matrixDensity = uniqueTracksCount > 1
      ? Number((totalTransitionsCount / (uniqueTracksCount * (uniqueTracksCount - 1))).toFixed(4))
      : 0;

    const topSequences: { sequence: string; count: number }[] = [];
    transitions.forEach((nextMap, fromKey) => {
      nextMap.forEach((count, toKey) => {
        if (count >= 2) {
          const fromName = fromKey.split(":::")[0];
          const toName = toKey.split(":::")[0];
          topSequences.push({ sequence: `${fromName} -> ${toName}`, count });
        }
      });
    });
    topSequences.sort((a, b) => b.count - a.count);

    const topTrackList = Array.from(trackCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);

    let recommendation: MarkovRecommendation | undefined;

    let seed = seedTrackQuery;
    if (!seed && topTrackList.length > 0) {
      seed = topTrackList[0];
    }

    if (seed) {
      const fromMap = transitions.get(seed);
      let totalFromSeed = 0;
      const predictions: MarkovPrediction[] = [];
      const [seedSong, seedArtist] = seed.split(":::");
      const seedMeta = trackMetadataMap.get(seed);

      if (fromMap && fromMap.size > 0) {
        fromMap.forEach((cnt) => (totalFromSeed += cnt));

        fromMap.forEach((cnt, toKey) => {
          const [tName, aName] = toKey.split(":::");
          const meta = trackMetadataMap.get(toKey);
          const userProb = cnt / totalFromSeed;

          const alpha = Math.min(0.95, 0.5 + (cnt / 10) * 0.45);
          const fineTunedScore = Math.round((userProb * alpha + (1 - alpha) * 0.1) * 100);

          predictions.push({
            track: tName,
            artist: aName,
            probability: Math.round(userProb * 100),
            count: cnt,
            confidence: cnt >= 4 ? "High" : cnt >= 2 ? "Medium" : "Emerging",
            fineTunedScore,
            albumImageUrl: meta?.albumImageUrl,
            spotifyUri: meta?.spotifyUri,
          });
        });

        predictions.sort((a, b) => b.fineTunedScore - a.fineTunedScore);

        recommendation = {
          seedTrack: seed.replace(":::", " - "),
          seedAlbumImageUrl: seedMeta?.albumImageUrl,
          predictions: predictions.slice(0, 6),
          totalTransitionsFromSeed: totalFromSeed,
          tuningModel: "HYBRID_BAYESIAN_FINE_TUNED",
        };
      } else {
        const aLower = (seedArtist || "").toLowerCase();
        const relatedArtists = GLOBAL_ARTIST_HARMONIC_PRIORS[aLower] || [];

        for (const relArt of relatedArtists) {
          const matchedSongs = artistTracksMap.get(relArt) || [];
          for (const sKey of matchedSongs.slice(0, 2)) {
            const [tName, aName] = sKey.split(":::");
            const meta = trackMetadataMap.get(sKey);
            predictions.push({
              track: tName,
              artist: aName,
              probability: 65,
              count: 1,
              confidence: "Emerging",
              fineTunedScore: 65,
              albumImageUrl: meta?.albumImageUrl,
              spotifyUri: meta?.spotifyUri,
            });
          }
        }

        recommendation = {
          seedTrack: seed.replace(":::", " - "),
          seedAlbumImageUrl: seedMeta?.albumImageUrl,
          predictions: predictions.slice(0, 6),
          totalTransitionsFromSeed: 0,
          tuningModel: "COLD_START_BASE_PRIOR",
        };
      }
    }

    return {
      summary: {
        totalUniqueTracks: uniqueTracksCount,
        totalTransitions: totalTransitionsCount,
        matrixDensity,
        topSequences: topSequences.slice(0, 10),
        tuningStatus: totalTransitionsCount > 100 ? "Bayesian Fine-Tuned on Personal Catalog" : "Cold-Start Transfer Prior Active",
      },
      recommendation,
      topTrackList,
    };
  }
}
