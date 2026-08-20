import { getVaultDB } from "./vault-db";

/**
 * Gets deep dive stats for a specific artist (Top Tracks, Top Albums)
 */
export async function getArtistDeepDive(artistName: string, startTimestamp?: number, endTimestamp?: number) {
  const db = await getVaultDB();
  const tx = db.transaction(['plays', 'tracks', 'albums'], 'readonly');
  const playStore = tx.objectStore('plays');
  const trackStore = tx.objectStore('tracks');
  
  // Aggregate from plays to get accurate numbers for the specific time range
  const trackMap = new Map<string, { plays: number; ms: number; name: string; uri: string }>();
  const albumMap = new Map<string, { plays: number; ms: number; name: string }>();

  let cursor;
  
  if (startTimestamp && endTimestamp) {
    const range = IDBKeyRange.bound(startTimestamp, endTimestamp);
    cursor = await playStore.index('by-timestamp').openCursor(range);
  } else {
    cursor = await playStore.openCursor();
  }
  
  // To avoid hitting trackStore multiple times for same track
  const trackCache = new Map<string, any>();

  while (cursor) {
    const play = cursor.value;
    
    let track = trackCache.get(play.trackUri);
    if (!track) {
      track = await trackStore.get(play.trackUri);
      trackCache.set(play.trackUri, track);
    }

    if (track && track.artist === artistName) {
      // Aggregate Track
      let tStats = trackMap.get(track.name);
      if (!tStats) {
        tStats = { plays: 0, ms: 0, name: track.name, uri: track.id };
        trackMap.set(track.name, tStats);
      }
      tStats.plays++;
      tStats.ms += play.msPlayed;

      // Aggregate Album
      if (track.albumName) {
        let alStats = albumMap.get(track.albumName);
        if (!alStats) {
          alStats = { plays: 0, ms: 0, name: track.albumName };
          albumMap.set(track.albumName, alStats);
        }
        alStats.plays++;
        alStats.ms += play.msPlayed;
      }
    }
    
    cursor = await cursor.continue();
  }

  // Sort Tracks
  const topTracks = Array.from(trackMap.values())
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 10);

  // Sort Albums
  const topAlbums = Array.from(albumMap.values())
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 5);

  return {
    topTracks,
    topAlbums
  };
}