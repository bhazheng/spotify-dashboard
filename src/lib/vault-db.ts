import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface VaultDBSchema extends DBSchema {
  tracks: {
    key: string; // trackId (URI)
    value: {
      id: string; // spotify URI
      name: string;
      artist: string;
      albumName?: string; // Standardized metadata
      albumImageUrl?: string; // Enriched metadata
      audioPreviewUrl?: string; // Enriched metadata
      needsEnrichment: boolean; // Flag to indicate if we need to call API
      lastEnrichedAt?: number;
    };
    indexes: {
      'by-enrichment': string; // Index to find tracks that need enrichment
    };
  };
  plays: {
    key: number; // Auto-increment ID
    value: {
      id?: number;
      trackUri: string; // Foreign key to tracks
      timestamp: number; // Unix timestamp for easy querying
      msPlayed: number;
      reasonEnd: string;
      platform: string;
    };
    indexes: {
      'by-track': string;
      'by-timestamp': number;
    };
  };
  meta: {
    key: string;
    value: any;
  }
}

let dbPromise: Promise<IDBPDatabase<VaultDBSchema>> | null = null;

export async function getVaultDB() {
  if (!dbPromise) {
    dbPromise = openDB<VaultDBSchema>('spotify-vault-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
          trackStore.createIndex('by-enrichment', 'needsEnrichment');
        }
        if (!db.objectStoreNames.contains('plays')) {
          const playStore = db.createObjectStore('plays', { keyPath: 'id', autoIncrement: true });
          playStore.createIndex('by-track', 'trackUri');
          playStore.createIndex('by-timestamp', 'timestamp');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Normalizes and saves the raw JSON chunks into IndexedDB.
 */
export async function ingestHistoryChunk(chunkData: any[]) {
  const db = await getVaultDB();
  const tx = db.transaction(['tracks', 'plays'], 'readwrite');
  const trackStore = tx.objectStore('tracks');
  const playStore = tx.objectStore('plays');

  // Cache track IDs we've already checked in this transaction to minimize IDB reads
  const processedTracks = new Set<string>();

  for (const item of chunkData) {
    if (!item.ts || !item.master_metadata_track_name || item.ms_played < 30000) continue;

    // Use Spotify URI if available, otherwise generate a composite ID
    const trackId = item.spotify_track_uri || `local:${item.master_metadata_album_artist_name}:${item.master_metadata_track_name}`;
    
    if (!processedTracks.has(trackId)) {
      const existingTrack = await trackStore.get(trackId);
      if (!existingTrack) {
        await trackStore.put({
          id: trackId,
          name: item.master_metadata_track_name,
          artist: item.master_metadata_album_artist_name,
          albumName: item.master_metadata_album_album_name,
          needsEnrichment: trackId.startsWith('spotify:track:'), // Only enrich real Spotify URIs
        });
      }
      processedTracks.add(trackId);
    }

    await playStore.put({
      trackUri: trackId,
      timestamp: new Date(item.ts).getTime(),
      msPlayed: item.ms_played,
      reasonEnd: item.reason_end || 'unknown',
      platform: item.platform || 'unknown'
    });
  }

  await tx.done;
}

/**
 * Retrieves tracks that haven't been enriched yet, up to a limit (for batching).
 */
export async function getTracksForEnrichment(limit: number = 50) {
  const db = await getVaultDB();
  const tx = db.transaction('tracks', 'readonly');
  const index = tx.store.index('by-enrichment');
  
  // Get all tracks where needsEnrichment is true
  // IDB key range for boolean true
  const keys = await index.getAllKeys(IDBKeyRange.only(true), limit);
  
  const tracks = [];
  for (const key of keys) {
    const track = await tx.store.get(key);
    if (track) tracks.push(track);
  }
  
  return tracks;
}

/**
 * Updates tracks with data fetched from Spotify API
 */
export async function updateEnrichedTracks(apiTracks: any[]) {
  const db = await getVaultDB();
  const tx = db.transaction('tracks', 'readwrite');
  
  for (const apiTrack of apiTracks) {
    if (!apiTrack) continue;
    const trackId = `spotify:track:${apiTrack.id}`;
    
    const existing = await tx.store.get(trackId);
    if (existing) {
      existing.albumImageUrl = apiTrack.album?.images?.[0]?.url;
      existing.albumName = apiTrack.album?.name || existing.albumName;
      existing.audioPreviewUrl = apiTrack.preview_url;
      existing.needsEnrichment = false; // Mark as done
      existing.lastEnrichedAt = Date.now();
      await tx.store.put(existing);
    }
  }
  
  await tx.done;
}

/**
 * Retrieves all play history records from the database efficiently.
 * This replaces passing the massive array around in RAM.
 */
export async function getAllValidPlaysFromDB() {
  const db = await getVaultDB();
  const tx = db.transaction(['plays', 'tracks'], 'readonly');
  const playStore = tx.objectStore('plays');
  const trackStore = tx.objectStore('tracks');
  
  const allPlays = [];
  let cursor = await playStore.openCursor();
  
  while (cursor) {
    const play = cursor.value;
    const track = await trackStore.get(play.trackUri);
    
    if (track) {
      allPlays.push({
        ts: new Date(play.timestamp).toISOString(),
        ms_played: play.msPlayed,
        master_metadata_album_artist_name: track.artist,
        master_metadata_track_name: track.name,
        reason_end: play.reasonEnd,
        platform: play.platform
      });
    }
    cursor = await cursor.continue();
  }
  
  return allPlays;
}

/**
 * Clears the vault databases
 */
export async function clearVaultDB() {
  const db = await getVaultDB();
  const tx = db.transaction(['tracks', 'plays', 'meta'], 'readwrite');
  await tx.objectStore('tracks').clear();
  await tx.objectStore('plays').clear();
  await tx.objectStore('meta').clear();
  await tx.done;
}
