import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface VaultDBSchema extends DBSchema {
  tracks: {
    key: string; // trackId (URI or local ID)
    value: {
      id: string; // spotify URI
      name: string;
      artist: string;
      albumName?: string;
      albumImageUrl?: string;
      audioPreviewUrl?: string;
      genres?: string[]; // Array of genres from API
      needsEnrichment: boolean;
      lastEnrichedAt?: number;
    };
    indexes: {
      'by-enrichment': string;
      'by-artist': string;
      'by-album': string;
      'by-genre': string; // Multi-entry index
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
  artists: {
    key: string; // Artist Name
    value: {
      name: string;
      totalMsPlayed: number;
      totalPlays: number;
      genres?: string[];
      imageUrl?: string;
      needsEnrichment: boolean;
    };
    indexes: {
      'by-plays': number;
      'by-ms': number;
      'by-enrichment': string;
    };
  };
  albums: {
    key: string; // Album Name :: Artist Name
    value: {
      id: string; // Composite key
      name: string;
      artist: string;
      totalMsPlayed: number;
      totalPlays: number;
      imageUrl?: string;
      releaseDate?: string;
    };
    indexes: {
      'by-artist': string;
      'by-plays': number;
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
    dbPromise = openDB<VaultDBSchema>('spotify-vault-db', 2, {
      upgrade(db, oldVersion, newVersion, transaction) {
        // v1 -> v2 upgrade path
        
        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
          trackStore.createIndex('by-enrichment', 'needsEnrichment');
          trackStore.createIndex('by-artist', 'artist');
          trackStore.createIndex('by-album', 'albumName');
          trackStore.createIndex('by-genre', 'genres', { multiEntry: true });
        } else if (oldVersion < 2) {
          const trackStore = transaction.objectStore('tracks');
          if (!trackStore.indexNames.contains('by-artist')) trackStore.createIndex('by-artist', 'artist');
          if (!trackStore.indexNames.contains('by-album')) trackStore.createIndex('by-album', 'albumName');
          if (!trackStore.indexNames.contains('by-genre')) trackStore.createIndex('by-genre', 'genres', { multiEntry: true });
        }

        if (!db.objectStoreNames.contains('plays')) {
          const playStore = db.createObjectStore('plays', { keyPath: 'id', autoIncrement: true });
          playStore.createIndex('by-track', 'trackUri');
          playStore.createIndex('by-timestamp', 'timestamp');
        }

        if (!db.objectStoreNames.contains('artists')) {
          const artistStore = db.createObjectStore('artists', { keyPath: 'name' });
          artistStore.createIndex('by-plays', 'totalPlays');
          artistStore.createIndex('by-ms', 'totalMsPlayed');
          artistStore.createIndex('by-enrichment', 'needsEnrichment');
        }

        if (!db.objectStoreNames.contains('albums')) {
          const albumStore = db.createObjectStore('albums', { keyPath: 'id' });
          albumStore.createIndex('by-artist', 'artist');
          albumStore.createIndex('by-plays', 'totalPlays');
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
  const tx = db.transaction(['tracks', 'plays', 'artists', 'albums'], 'readwrite');
  const trackStore = tx.objectStore('tracks');
  const playStore = tx.objectStore('plays');
  const artistStore = tx.objectStore('artists');
  const albumStore = tx.objectStore('albums');

  // Cache IDs we've already checked in this transaction to minimize IDB reads
  const processedTracks = new Map<string, any>();
  const processedArtists = new Map<string, any>();
  const processedAlbums = new Map<string, any>();

  for (const item of chunkData) {
    if (!item.ts || !item.master_metadata_track_name || item.ms_played < 30000) continue;

    const artistName = item.master_metadata_album_artist_name || 'Unknown Artist';
    const trackName = item.master_metadata_track_name;
    const albumName = item.master_metadata_album_album_name || 'Unknown Album';
    const trackId = item.spotify_track_uri || `local:${artistName}:${trackName}`;
    const albumId = `${albumName}::${artistName}`;
    
    // --- 1. Track Indexing ---
    if (!processedTracks.has(trackId)) {
      const existingTrack = await trackStore.get(trackId);
      if (!existingTrack) {
        const newTrack = {
          id: trackId,
          name: trackName,
          artist: artistName,
          albumName: albumName,
          needsEnrichment: trackId.startsWith('spotify:track:'),
        };
        await trackStore.put(newTrack);
        processedTracks.set(trackId, newTrack);
      } else {
        processedTracks.set(trackId, existingTrack);
      }
    }

    // --- 2. Artist Indexing ---
    if (!processedArtists.has(artistName)) {
      let existingArtist = await artistStore.get(artistName);
      if (!existingArtist) {
        existingArtist = {
          name: artistName,
          totalMsPlayed: 0,
          totalPlays: 0,
          needsEnrichment: true,
        };
      }
      processedArtists.set(artistName, existingArtist);
    }
    const aData = processedArtists.get(artistName);
    aData.totalMsPlayed += item.ms_played;
    aData.totalPlays += 1;

    // --- 3. Album Indexing ---
    if (!processedAlbums.has(albumId)) {
      let existingAlbum = await albumStore.get(albumId);
      if (!existingAlbum) {
        existingAlbum = {
          id: albumId,
          name: albumName,
          artist: artistName,
          totalMsPlayed: 0,
          totalPlays: 0,
        };
      }
      processedAlbums.set(albumId, existingAlbum);
    }
    const alData = processedAlbums.get(albumId);
    alData.totalMsPlayed += item.ms_played;
    alData.totalPlays += 1;

    // --- 4. History (Plays) Indexing ---
    await playStore.put({
      trackUri: trackId,
      timestamp: new Date(item.ts).getTime(),
      msPlayed: item.ms_played,
      reasonEnd: item.reason_end || 'unknown',
      platform: item.platform || 'unknown'
    });
  }

  // Write back aggregated states (Artists & Albums)
  for (const artist of processedArtists.values()) {
    await artistStore.put(artist);
  }
  for (const album of processedAlbums.values()) {
    await albumStore.put(album);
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

export * from './vault-db-queries';
export * from './vault-db-artist-dive';

/**
 * Clears the vault databases
 */
export async function clearVaultDB() {
  const db = await getVaultDB();
  const tx = db.transaction(['tracks', 'plays', 'artists', 'albums', 'meta'], 'readwrite');
  await tx.objectStore('tracks').clear();
  await tx.objectStore('plays').clear();
  await tx.objectStore('artists').clear();
  await tx.objectStore('albums').clear();
  await tx.objectStore('meta').clear();
  await tx.done;
}
