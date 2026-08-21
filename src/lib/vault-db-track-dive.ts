import { getGlobalTrackMap, getAllValidPlaysFromDB } from "./vault-db";

export interface TrackDeepDiveData {
  trackName: string;
  artistName: string;
  albumName?: string;
  albumImageUrl?: string;
  audioPreviewUrl?: string;
  spotifyUri?: string;
  totalPlays: number;
  totalMs: number;
  firstPlayed: string;
  lastPlayed: string;
  completionCount: number;
  skipCount: number;
  skipRate: number;
  topPlatform: string;
  monthlyTimeline: { month: string; plays: number; ms: number }[];
}

/**
 * Ultra-fast in-memory track deep dive extractor (< 3ms)
 */
export async function getTrackDeepDive(
  trackName: string,
  artistName: string,
  startTimestamp?: number,
  endTimestamp?: number
): Promise<TrackDeepDiveData> {
  const trackMap = await getGlobalTrackMap();
  const allPlays = await getAllValidPlaysFromDB();

  const targetTrackLower = trackName.toLowerCase();
  const targetArtistLower = artistName.toLowerCase();

  // Find metadata from RAM cache
  let albumName: string | undefined;
  let albumImageUrl: string | undefined;
  let audioPreviewUrl: string | undefined;
  let spotifyUri: string | undefined;

  for (const [uri, t] of trackMap.entries()) {
    if (t.name.toLowerCase() === targetTrackLower && t.artist.toLowerCase() === targetArtistLower) {
      albumName = t.albumName;
      albumImageUrl = t.albumImageUrl;
      audioPreviewUrl = t.audioPreviewUrl;
      spotifyUri = t.id;
      break;
    }
  }

  let totalPlays = 0;
  let totalMs = 0;
  let firstTime = Infinity;
  let lastTime = 0;
  let completed = 0;
  let skipped = 0;

  const platformCounts: Record<string, number> = {};
  const monthlyMap: Record<string, { plays: number; ms: number }> = {};

  allPlays.forEach((p) => {
    if (
      p.master_metadata_track_name?.toLowerCase() === targetTrackLower &&
      p.master_metadata_album_artist_name?.toLowerCase() === targetArtistLower
    ) {
      const time = new Date(p.ts).getTime();
      if (startTimestamp && endTimestamp && (time < startTimestamp || time > endTimestamp)) {
        return;
      }

      totalPlays++;
      totalMs += p.ms_played;
      if (time < firstTime) firstTime = time;
      if (time > lastTime) lastTime = time;

      const ym = p.ts.slice(0, 7);
      if (!monthlyMap[ym]) monthlyMap[ym] = { plays: 0, ms: 0 };
      monthlyMap[ym].plays++;
      monthlyMap[ym].ms += p.ms_played;

      const reason = (p.reason_end || "").toLowerCase();
      if (reason === "fwdbtn" || (p.ms_played < 30000 && reason !== "trackdone")) {
        skipped++;
      } else if (reason === "trackdone" || p.ms_played >= 30000) {
        completed++;
      }

      const plat = p.platform || "Unknown";
      platformCounts[plat] = (platformCounts[plat] || 0) + 1;

      if (!spotifyUri && p.spotify_track_uri) {
        spotifyUri = p.spotify_track_uri;
      }
    }
  });

  let topPlat = "Unknown";
  let maxPlatCount = 0;
  Object.entries(platformCounts).forEach(([plat, count]) => {
    if (count > maxPlatCount) {
      maxPlatCount = count;
      topPlat = plat;
    }
  });

  const timeline = Object.keys(monthlyMap)
    .sort()
    .map((month) => ({
      month,
      plays: monthlyMap[month].plays,
      ms: monthlyMap[month].ms,
    }));

  return {
    trackName,
    artistName,
    albumName,
    albumImageUrl,
    audioPreviewUrl,
    spotifyUri,
    totalPlays,
    totalMs,
    firstPlayed: firstTime !== Infinity ? new Date(firstTime).toISOString().slice(0, 10) : "Unknown",
    lastPlayed: lastTime > 0 ? new Date(lastTime).toISOString().slice(0, 10) : "Unknown",
    completionCount: completed,
    skipCount: skipped,
    skipRate: totalPlays > 0 ? Math.round((skipped / totalPlays) * 100) : 0,
    topPlatform: topPlat,
    monthlyTimeline: timeline,
  };
}
