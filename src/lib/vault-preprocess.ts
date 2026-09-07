/**
 * High-Performance Client-Side Preprocessing Engine for Spotify Streaming History.
 * Cleans, sanitizes, normalizes, and aggregates raw JSON dumps before persistence into D1 and R2.
 */

export interface PreprocessedPlayRecord {
  ts: string;
  timestamp: number;
  ms_played: number;
  master_metadata_track_name: string;
  master_metadata_album_artist_name: string;
  master_metadata_album_album_name: string;
  spotify_track_uri: string;
  reason_start: string;
  reason_end: string;
  shuffle: boolean;
  skipped: boolean;
  platform: string;
}

export interface PreprocessedCatalogTrack {
  id: string;
  name: string;
  artist: string;
  album_name: string;
}

export interface PreprocessedCatalogArtist {
  name: string;
  total_plays: number;
  total_ms_played: number;
}

export interface PreprocessedCatalogAlbum {
  id: string;
  name: string;
  artist: string;
  total_plays: number;
  total_ms_played: number;
}

export interface PreprocessingResult {
  validPlays: PreprocessedPlayRecord[];
  catalogTracks: PreprocessedCatalogTrack[];
  catalogArtists: PreprocessedCatalogArtist[];
  catalogAlbums: PreprocessedCatalogAlbum[];
  stats: {
    totalRawRecords: number;
    validPlayCount: number;
    filteredCount: number;
    uniqueTracks: number;
    uniqueArtists: number;
    uniqueAlbums: number;
  };
}

/**
 * Preprocesses an array of raw JSON objects from Spotify Extended Streaming History.
 */
export function preprocessStreamingHistory(rawRecords: any[]): PreprocessingResult {
  const validPlays: PreprocessedPlayRecord[] = [];
  const tracksMap = new Map<string, PreprocessedCatalogTrack>();
  const artistsMap = new Map<string, { plays: number; ms: number }>();
  const albumsMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();
  // Pre-ingestion unique event map by timestamp to eliminate in-archive duplicates and upgrade local: to spotify:
  const seenTimestampMap = new Map<number, number>();

  let totalRawRecords = 0;
  let filteredCount = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const item = rawRecords[i];
    totalRawRecords++;

    // 1. Sanitize & validate required fields (support both Extended 'ts' and Standard 'endTime')
    const rawTs = item.ts || item.endTime;
    if (!item || !rawTs) {
      filteredCount++;
      continue;
    }

    const trackName = (item.master_metadata_track_name || item.trackName || "").trim();
    const artistName = (item.master_metadata_album_artist_name || item.artistName || "").trim();
    const albumName = (item.master_metadata_album_album_name || "").trim() || "Unknown Album";
    const msPlayed = typeof item.ms_played === "number" ? item.ms_played : (typeof item.msPlayed === "number" ? item.msPlayed : 0);

    // Filter out invalid/empty entries (preserve all valid streams regardless of duration)
    if (!trackName || !artistName) {
      filteredCount++;
      continue;
    }

    // 2. Parse & normalize timestamp
    const dateObj = new Date(rawTs);
    const timestamp = dateObj.getTime();
    if (isNaN(timestamp)) {
      filteredCount++;
      continue;
    }

    // 3. Normalize Track URI
    let trackId = item.spotify_track_uri || item.spotifyTrackUri || "";
    if (!trackId || typeof trackId !== "string" || !trackId.startsWith("spotify:track:")) {
      trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
    }

    // 4. Pre-Ingestion Duplicate Event Check (Check before storing)
    const existingIndex = seenTimestampMap.get(timestamp);
    if (existingIndex !== undefined) {
      const existingPlay = validPlays[existingIndex];
      const isCurrentSpotify = trackId.startsWith("spotify:track:");
      const isExistingSpotify = existingPlay.spotify_track_uri.startsWith("spotify:track:");

      // If current record has canonical Spotify URI and existing was fallback local:, upgrade it!
      if (isCurrentSpotify && !isExistingSpotify) {
        validPlays[existingIndex] = {
          ...existingPlay,
          spotify_track_uri: trackId,
        };
        tracksMap.delete(existingPlay.spotify_track_uri);
        if (!tracksMap.has(trackId)) {
          tracksMap.set(trackId, {
            id: trackId,
            name: trackName,
            artist: artistName,
            album_name: albumName,
          });
        }
      }
      filteredCount++;
      continue; // Skip duplicate playback event in the input stream
    }
    seenTimestampMap.set(timestamp, validPlays.length);

    const playRecord: PreprocessedPlayRecord = {
      ts: dateObj.toISOString(),
      timestamp,
      ms_played: msPlayed,
      master_metadata_track_name: trackName,
      master_metadata_album_artist_name: artistName,
      master_metadata_album_album_name: albumName,
      spotify_track_uri: trackId,
      reason_start: String(item.reason_start || ""),
      reason_end: String(item.reason_end || ""),
      shuffle: Boolean(item.shuffle),
      skipped: Boolean(item.skipped),
      platform: String(item.platform || ""),
    };

    validPlays.push(playRecord);

    // 5. De-duplicate Track Catalog
    if (!tracksMap.has(trackId)) {
      tracksMap.set(trackId, {
        id: trackId,
        name: trackName,
        artist: artistName,
        album_name: albumName,
      });
    }

    // 6. Aggregate Global Artist Catalog
    let art = artistsMap.get(artistName);
    if (!art) {
      art = { plays: 0, ms: 0 };
      artistsMap.set(artistName, art);
    }
    art.plays++;
    art.ms += msPlayed;

    // 7. Aggregate Global Album Catalog
    const albumId = `${albumName}:::${artistName}`;
    let alb = albumsMap.get(albumId);
    if (!alb) {
      alb = { name: albumName, artist: artistName, plays: 0, ms: 0 };
      albumsMap.set(albumId, alb);
    }
    alb.plays++;
    alb.ms += msPlayed;
  }

  const catalogTracks = Array.from(tracksMap.values());
  const catalogArtists = Array.from(artistsMap.entries()).map(([name, data]) => ({
    name,
    total_plays: data.plays,
    total_ms_played: data.ms,
  }));
  const catalogAlbums = Array.from(albumsMap.entries()).map(([id, data]) => ({
    id,
    name: data.name,
    artist: data.artist,
    total_plays: data.plays,
    total_ms_played: data.ms,
  }));

  return {
    validPlays,
    catalogTracks,
    catalogArtists,
    catalogAlbums,
    stats: {
      totalRawRecords,
      validPlayCount: validPlays.length,
      filteredCount,
      uniqueTracks: catalogTracks.length,
      uniqueArtists: catalogArtists.length,
      uniqueAlbums: catalogAlbums.length,
    },
  };
}

export const PreprocessingEngine = {
  processRawBatch: preprocessStreamingHistory,
};
