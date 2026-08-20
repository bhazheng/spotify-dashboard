import { getVaultDB } from "./vault-db";

/**
 * Query database dynamically for a specific date range.
 * This function performs aggregation (Top Artists, Top Tracks, Total Stats) 
 * over the specified time window efficiently using IndexedDB cursors.
 */
export async function getStatsByDateRange(startTimestamp: number, endTimestamp: number, sortBy: "plays" | "ms" = "ms") {
  const db = await getVaultDB();
  const tx = db.transaction(['plays', 'tracks'], 'readonly');
  const playStore = tx.objectStore('plays');
  const trackStore = tx.objectStore('tracks');
  
  // Prepare Aggregation Maps
  let totalPlays = 0;
  let totalMsPlayed = 0;
  let minDate = endTimestamp;
  let maxDate = startTimestamp;
  
  const artistMap = new Map<string, { plays: number; ms: number }>();
  const trackMap = new Map<string, { artist: string; plays: number; ms: number; uri?: string }>();

  // Use IDBKeyRange to only fetch plays within our selected timestamps
  const range = IDBKeyRange.bound(startTimestamp, endTimestamp);
  const playIndex = playStore.index('by-timestamp');
  
  let cursor = await playIndex.openCursor(range);
  
  // To avoid hitting the trackStore multiple times for the same track, cache them in RAM for this query
  const trackCache = new Map<string, any>();

  while (cursor) {
    const play = cursor.value;
    
    totalPlays++;
    totalMsPlayed += play.msPlayed;
    
    if (play.timestamp < minDate) minDate = play.timestamp;
    if (play.timestamp > maxDate) maxDate = play.timestamp;

    // Resolve track info
    let track = trackCache.get(play.trackUri);
    if (!track) {
      track = await trackStore.get(play.trackUri);
      trackCache.set(play.trackUri, track);
    }

    if (track) {
      // Aggregate Artist
      const artistName = track.artist;
      let aStats = artistMap.get(artistName);
      if (!aStats) {
        aStats = { plays: 0, ms: 0 };
        artistMap.set(artistName, aStats);
      }
      aStats.plays++;
      aStats.ms += play.msPlayed;

      // Aggregate Track
      const trackKey = track.name + "::" + track.artist;
      let tStats = trackMap.get(trackKey);
      if (!tStats) {
        tStats = { artist: track.artist, plays: 0, ms: 0, uri: track.id };
        trackMap.set(trackKey, tStats);
      }
      tStats.plays++;
      tStats.ms += play.msPlayed;
    }
    
    cursor = await cursor.continue();
  }
  
  // Sort and pick Top 100 Artists
  const topArtists = Array.from(artistMap.entries())
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => sortBy === "plays" ? b.plays - a.plays : b.ms - a.ms)
    .slice(0, 100);

  // Sort and pick Top 100 Tracks
  const topTracks = Array.from(trackMap.entries())
    .map(([key, stats]) => ({ name: key.split("::")[0], ...stats }))
    .sort((a, b) => sortBy === "plays" ? b.plays - a.plays : b.ms - a.ms)
    .slice(0, 100);

  return {
    totalPlays,
    totalMsPlayed,
    firstPlayDate: totalPlays > 0 ? new Date(minDate).toISOString() : "Unknown",
    lastPlayDate: totalPlays > 0 ? new Date(maxDate).toISOString() : "Unknown",
    topArtists,
    topTracks
  };
}
