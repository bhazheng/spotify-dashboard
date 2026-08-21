import { getVaultDB, getGlobalTrackMap, getGlobalArtistMap } from "./vault-db";

/**
 * Query database dynamically for a specific date range.
 * This function performs aggregation (Top Artists, Top Tracks, Total Stats) 
 * over the specified time window efficiently using IndexedDB cursors and
 * the in-memory Global Track Map to achieve Zero-Latency metadata resolution.
 */
export async function getStatsByDateRange(startTimestamp: number, endTimestamp: number, sortBy: "plays" | "ms" = "ms") {
  const db = await getVaultDB();
  
  // AWAIT ANY PROMISES *BEFORE* STARTING THE TRANSACTION!
  // Browsers automatically close an IDB transaction if the event loop ticks without IDB activity (like awaiting another async call).
  const trackMapCache = await getGlobalTrackMap();
  const artistMapCache = await getGlobalArtistMap();
  
  const tx = db.transaction('plays', 'readonly');
  const playStore = tx.objectStore('plays');
  
  // Prepare Aggregation Maps
  let totalPlays = 0;
  let totalMsPlayed = 0;
  let minDate = endTimestamp;
  let maxDate = startTimestamp;
  
  const artistMap = new Map<string, { plays: number; ms: number }>();
  const trackMap = new Map<string, { artist: string; plays: number; ms: number; uri?: string; albumImageUrl?: string; audioPreviewUrl?: string }>();

  // Use IDBKeyRange to only fetch plays within our selected timestamps
  const range = IDBKeyRange.bound(startTimestamp, endTimestamp);
  const playIndex = playStore.index('by-timestamp');
  
  let cursor = await playIndex.openCursor(range);
  
  while (cursor) {
    const play = cursor.value;
    
    // Crucial fix: strictly adhere to the time window to prevent data leak,
    // although IDBKeyRange.bound should handle it, we ensure safety and accuracy.
    if (play.timestamp >= startTimestamp && play.timestamp <= endTimestamp) {
      totalPlays++;
      totalMsPlayed += play.msPlayed;
      
      if (play.timestamp < minDate) minDate = play.timestamp;
      if (play.timestamp > maxDate) maxDate = play.timestamp;

      // Resolve track info instantly from O(1) Memory Cache
      const track = trackMapCache.get(play.trackUri);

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
          tStats = { artist: track.artist, plays: 0, ms: 0, uri: track.id, albumImageUrl: track.albumImageUrl };
          trackMap.set(trackKey, tStats);
        }
        tStats.plays++;
        tStats.ms += play.msPlayed;
      }
    }
    
    cursor = await cursor.continue();
  }
  
  // Sort all Artists
  const topArtists = Array.from(artistMap.entries())
    .map(([name, stats]) => {
      const cachedArtist = artistMapCache.get(name);
      return {
        name,
        ...stats,
        imageUrl: cachedArtist?.imageUrl,
      };
    })
    .sort((a, b) => sortBy === "plays" ? b.plays - a.plays : b.ms - a.ms);

  // Sort all Tracks
  const topTracks = Array.from(trackMap.entries())
    .map(([key, stats]) => ({ name: key.split("::")[0], ...stats }))
    .sort((a, b) => sortBy === "plays" ? b.plays - a.plays : b.ms - a.ms);

  return {
    totalPlays,
    totalMsPlayed,
    firstPlayDate: totalPlays > 0 ? new Date(minDate).toISOString() : "Unknown",
    lastPlayDate: totalPlays > 0 ? new Date(maxDate).toISOString() : "Unknown",
    topArtists,
    topTracks,
    isDataInDatabase: true
  };
}

