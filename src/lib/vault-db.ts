import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { spotifyFetch } from './spotify';

interface VaultDBSchema extends DBSchema {
  tracks: {
    key: string;
    value: {
      id: string;
      name: string;
      artist: string;
      albumName?: string;
      albumImageUrl?: string;
      audioPreviewUrl?: string;
      genres?: string[];
      needsEnrichment: number;
      lastEnrichedAt?: number;
    };
    indexes: {
      'by-enrichment': number;
      'by-artist': string;
      'by-album': string;
      'by-genre': string;
    };
  };
  plays: {
    key: number;
    value: {
      id?: number;
      trackUri: string;
      timestamp: number;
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
    key: string;
    value: {
      name: string;
      totalMsPlayed: number;
      totalPlays: number;
      genres?: string[];
      imageUrl?: string;
      followers?: number;
      popularity?: number;
      spotifyUri?: string;
      needsEnrichment: number;
    };
    indexes: {
      'by-plays': number;
      'by-ms': number;
      'by-enrichment': number;
    };
  };
  albums: {
    key: string;
    value: {
      id: string;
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
  };
}

let dbPromise: Promise<IDBPDatabase<VaultDBSchema>> | null = null;

// High-Performance In-Memory Cache Maps for Zero-Latency Reads
let globalTrackCache: Map<string, { artist: string; name: string; albumName?: string; id: string; albumImageUrl?: string; audioPreviewUrl?: string }> | null = null;
let globalArtistCache: Map<string, { name: string; totalPlays: number; totalMsPlayed: number; imageUrl?: string; genres?: string[]; spotifyUri?: string }> | null = null;
let globalPlaysCache: Array<{ ts: string; ms_played: number; master_metadata_album_artist_name: string; master_metadata_track_name: string; master_metadata_album_album_name?: string; album_image_url?: string; reason_end: string; platform: string; spotify_track_uri?: string }> | null = null;
let globalSummaryCache: { availableYears: number[]; defaultStats: any } | null = null;

export async function getVaultDB() {
  if (!dbPromise) {
    dbPromise = openDB<VaultDBSchema>('spotify-vault-db', 2, {
      upgrade(db, oldVersion, newVersion, transaction) {
        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', { keyPath: 'id' });
          trackStore.createIndex('by-enrichment', 'needsEnrichment');
          trackStore.createIndex('by-artist', 'artist');
          trackStore.createIndex('by-album', 'albumName');
          trackStore.createIndex('by-genre', 'genres', { multiEntry: true });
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
 * Loads entire tracks store into a memory map. Highly optimized for O(1) synchronous reads across the dashboard.
 */
export async function getGlobalTrackMap() {
  if (globalTrackCache && globalTrackCache.size > 0) {
    return globalTrackCache;
  }
  const db = await getVaultDB();
  const tracks = await db.getAll('tracks');
  const map = new Map<string, { artist: string; name: string; albumName?: string; id: string; albumImageUrl?: string; audioPreviewUrl?: string }>();
  for (const t of tracks) {
    map.set(t.id, { artist: t.artist, name: t.name, albumName: t.albumName, id: t.id, albumImageUrl: t.albumImageUrl, audioPreviewUrl: t.audioPreviewUrl });
  }
  globalTrackCache = map;
  return map;
}

/**
 * Loads entire artists store into a memory map. Provides O(1) synchronous metadata resolutions.
 */
export async function getGlobalArtistMap() {
  if (globalArtistCache && globalArtistCache.size > 0) {
    return globalArtistCache;
  }
  const db = await getVaultDB();
  const artists = await db.getAll('artists');
  const map = new Map<string, { name: string; totalPlays: number; totalMsPlayed: number; imageUrl?: string; genres?: string[]; spotifyUri?: string }>();
  for (const a of artists) {
    map.set(a.name, { name: a.name, totalPlays: a.totalPlays, totalMsPlayed: a.totalMsPlayed, imageUrl: a.imageUrl, genres: a.genres, spotifyUri: a.spotifyUri });
  }
  globalArtistCache = map;
  return map;
}

export function invalidateTrackCache() {
  globalTrackCache = null;
  globalArtistCache = null;
  globalPlaysCache = null;
  globalSummaryCache = null;
}

/**
 * Searches and fetches full artist profile & image from official Spotify Web API:
 * GET /v1/search?q={artistName}&type=artist&limit=1
 */
export async function getSpotifyArtistDetails(artistName: string, accessToken: string) {
  try {
    const encoded = encodeURIComponent(`artist:${artistName}`);
    const searchRes = await spotifyFetch<any>(`/search?q=${encoded}&type=artist&limit=1`, accessToken);
    const artistItem = searchRes?.artists?.items?.[0];

    if (!artistItem) return null;

    const imageUrl = artistItem.images?.[0]?.url || artistItem.images?.[1]?.url;
    const genres = artistItem.genres || [];
    const followers = artistItem.followers?.total;
    const popularity = artistItem.popularity;
    const spotifyUri = artistItem.uri;

    // Cache into IndexedDB artists store
    const db = await getVaultDB();
    let existing = await db.get('artists', artistName);
    if (!existing) {
      existing = {
        name: artistName,
        totalPlays: 0,
        totalMsPlayed: 0,
        needsEnrichment: 0,
      };
    }
    existing.imageUrl = imageUrl || existing.imageUrl;
    existing.genres = genres.length > 0 ? genres : existing.genres;
    existing.followers = followers;
    existing.popularity = popularity;
    existing.spotifyUri = spotifyUri;
    existing.needsEnrichment = 0;
    await db.put('artists', existing);
    
    // Update memory cache instantly
    if (globalArtistCache) {
      globalArtistCache.set(artistName, {
        ...existing
      });
    }

    return {
      imageUrl,
      genres,
      followers,
      popularity,
      spotifyUri,
    };
  } catch (err) {
    console.error(`Failed to fetch artist ${artistName} from Spotify API`, err);
    return null;
  }
}

export async function ingestHistoryChunk(chunkData: any[]) {
  const db = await getVaultDB();
  const tx = (db as any).transaction(['tracks', 'plays', 'artists', 'albums'], 'readwrite', { durability: 'relaxed' });
  const trackStore = tx.objectStore('tracks');
  const playStore = tx.objectStore('plays');
  const artistStore = tx.objectStore('artists');
  const albumStore = tx.objectStore('albums');

  const processedTracks = new Map<string, any>();
  const processedArtists = new Map<string, any>();
  const processedAlbums = new Map<string, any>();
  const playPuts: Promise<any>[] = [];

  for (const item of chunkData) {
    if (!item.ts || !item.master_metadata_track_name) continue;

    const artistName = item.master_metadata_album_artist_name || 'Unknown Artist';
    const trackName = item.master_metadata_track_name;
    const albumName = item.master_metadata_album_album_name || 'Unknown Album';
    const trackId = item.spotify_track_uri || `local:${artistName}:${trackName}`;
    const albumId = `${albumName}::${artistName}`;
    
    if (!processedTracks.has(trackId)) {
      const newTrack = {
        id: trackId,
        name: trackName,
        artist: artistName,
        albumName: albumName,
        needsEnrichment: trackId.startsWith('spotify:track:') ? 1 : 0,
      };
      playPuts.push(trackStore.put(newTrack));
      processedTracks.set(trackId, newTrack);
    }

    if (!processedArtists.has(artistName)) {
      let existingArtist = await artistStore.get(artistName);
      if (!existingArtist) {
        existingArtist = {
          name: artistName,
          totalMsPlayed: 0,
          totalPlays: 0,
          needsEnrichment: 1,
        };
      }
      processedArtists.set(artistName, existingArtist);
    }
    const aData = processedArtists.get(artistName);
    aData.totalMsPlayed += item.ms_played;
    aData.totalPlays += 1;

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

    playPuts.push(
      playStore.put({
        trackUri: trackId,
        timestamp: new Date(item.ts).getTime(),
        msPlayed: item.ms_played,
        reasonEnd: item.reason_end || 'unknown',
        platform: item.platform || 'unknown'
      })
    );
  }

  for (const artist of processedArtists.values()) {
    playPuts.push(artistStore.put(artist));
  }
  for (const album of processedAlbums.values()) {
    playPuts.push(albumStore.put(album));
  }

  await Promise.all(playPuts);
  await tx.done;

  invalidateTrackCache();
}

export async function getTracksForEnrichment(limit: number = 50) {
  const db = await getVaultDB();
  const tx = db.transaction('tracks', 'readonly');
  const index = tx.store.index('by-enrichment');
  const keys = await index.getAllKeys(IDBKeyRange.only(1), limit);
  
  const tracks = [];
  for (const key of keys) {
    const track = await tx.store.get(key);
    if (track) tracks.push(track);
  }
  return tracks;
}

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
      existing.needsEnrichment = 0;
      existing.lastEnrichedAt = Date.now();
      await tx.store.put(existing);
      
      if (globalTrackCache && globalTrackCache.has(trackId)) {
        const cached = globalTrackCache.get(trackId)!;
        cached.albumName = existing.albumName;
        cached.albumImageUrl = existing.albumImageUrl;
      }
    }
  }
  
  await tx.done;
}

export async function getAllValidPlaysFromDB() {
  if (globalPlaysCache && globalPlaysCache.length > 0) {
    return globalPlaysCache;
  }
  const db = await getVaultDB();
  const trackMap = await getGlobalTrackMap();
  const tx = db.transaction('plays', 'readonly');
  const playStore = tx.objectStore('plays');
  
  const allPlays = [];
  let cursor = await playStore.openCursor();
  
  while (cursor) {
    const play = cursor.value;
    const track = trackMap.get(play.trackUri);
    
    if (track) {
      allPlays.push({
        ts: new Date(play.timestamp).toISOString(),
        ms_played: play.msPlayed,
        master_metadata_album_artist_name: track.artist,
        master_metadata_track_name: track.name,
        master_metadata_album_album_name: track.albumName,
        album_image_url: track.albumImageUrl,
        reason_end: play.reasonEnd,
        platform: play.platform,
        spotify_track_uri: track.id
      });
    }
    cursor = await cursor.continue();
  }
  
  globalPlaysCache = allPlays;
  return allPlays;
}

/**
 * Ultra-fast initial scan for /vault page that skips full-table scans
 * and returns cached summary in < 5ms.
 */
export async function getVaultInitialData() {
  if (globalSummaryCache) {
    return globalSummaryCache;
  }

  const db = await getVaultDB();
  const tx = db.transaction(['meta', 'plays'], 'readonly');
  const playStore = tx.objectStore('plays');
  const count = await playStore.count();

  if (count === 0) {
    return null;
  }

  // Fast index boundary scan for min and max year (2 cursor lookups instead of 100,000 array scans!)
  const tsIndex = playStore.index('by-timestamp');
  const minCursor = await tsIndex.openCursor(null, 'next');
  const maxCursor = await tsIndex.openCursor(null, 'prev');

  const yearsSet = new Set<number>();
  if (minCursor && maxCursor) {
    const minYear = new Date(minCursor.value.timestamp).getFullYear();
    const maxYear = new Date(maxCursor.value.timestamp).getFullYear();
    for (let y = minYear; y <= maxYear; y++) {
      yearsSet.add(y);
    }
  }

  const sortedYears = Array.from(yearsSet).sort((a, b) => b - a);
  const { getStatsByDateRange } = await import("./vault-db-queries");
  const defaultStats = await getStatsByDateRange(0, Date.now(), "ms");

  const result = {
    availableYears: sortedYears,
    defaultStats: {
      ...defaultStats,
      isDataInDatabase: true
    }
  };

  globalSummaryCache = result;
  return result;
}

export * from './vault-db-queries';
export * from './vault-db-artist-dive';
export * from './vault-db-album-dive';
export * from './vault-db-track-dive';

export async function clearVaultDB() {
  const db = await getVaultDB();
  const tx = db.transaction(['tracks', 'plays', 'artists', 'albums', 'meta'], 'readwrite');
  await Promise.all([
    tx.objectStore('tracks').clear(),
    tx.objectStore('plays').clear(),
    tx.objectStore('artists').clear(),
    tx.objectStore('albums').clear(),
    tx.objectStore('meta').clear(),
    tx.done
  ]);
  invalidateTrackCache();
}







