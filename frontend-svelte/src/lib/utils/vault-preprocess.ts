import JSZip from 'jszip';
import type {
  PreprocessedCatalogAlbum,
  PreprocessedCatalogArtist,
  PreprocessedCatalogTrack,
  PreprocessedPlayRecord,
  PreprocessingResult
} from '$lib/types';

export interface RawSpotifyStreamRecord {
  ts?: string;
  endTime?: string;
  ms_played?: number;
  msPlayed?: number;
  master_metadata_track_name?: string | null;
  trackName?: string | null;
  master_metadata_album_artist_name?: string | null;
  artistName?: string | null;
  master_metadata_album_album_name?: string | null;
  spotify_track_uri?: string | null;
  spotifyTrackUri?: string | null;
  reason_start?: string | null;
  reason_end?: string | null;
  shuffle?: boolean | null;
  skipped?: boolean | null;
  platform?: string | null;
}

/**
 * High-Performance Client-Side Preprocessing Engine for Spotify Streaming History.
 * Cleans, sanitizes, normalizes, and aggregates raw JSON dumps before persistence into D1 and R2.
 */
export function preprocessStreamingHistory(
  rawRecords: RawSpotifyStreamRecord[]
): PreprocessingResult {
  const validPlays: PreprocessedPlayRecord[] = [];
  const tracksMap = new Map<string, PreprocessedCatalogTrack>();
  const artistsMap = new Map<string, { plays: number; ms: number }>();
  const albumsMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();
  const seenTimestampMap = new Map<number, number>();

  let totalRawRecords = 0;
  let filteredCount = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const item = rawRecords[i];
    totalRawRecords++;

    const rawTs = item?.ts || item?.endTime;
    if (!item || !rawTs) {
      filteredCount++;
      continue;
    }

    const trackName = (item.master_metadata_track_name || item.trackName || '').trim();
    const artistName = (item.master_metadata_album_artist_name || item.artistName || '').trim();
    const albumName = (item.master_metadata_album_album_name || '').trim() || 'Unknown Album';
    const msPlayed =
      typeof item.ms_played === 'number'
        ? item.ms_played
        : typeof item.msPlayed === 'number'
          ? item.msPlayed
          : 0;

    if (!trackName || !artistName) {
      filteredCount++;
      continue;
    }

    const dateObj = new Date(rawTs);
    const timestamp = dateObj.getTime();
    if (Number.isNaN(timestamp)) {
      filteredCount++;
      continue;
    }

    let trackId = item.spotify_track_uri || item.spotifyTrackUri || '';
    if (!trackId || typeof trackId !== 'string' || !trackId.startsWith('spotify:track:')) {
      trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
    }

    const existingIndex = seenTimestampMap.get(timestamp);
    if (existingIndex !== undefined) {
      const existingPlay = validPlays[existingIndex];
      const isCurrentSpotify = trackId.startsWith('spotify:track:');
      const isExistingSpotify = existingPlay.spotify_track_uri.startsWith('spotify:track:');

      if (isCurrentSpotify && !isExistingSpotify) {
        validPlays[existingIndex] = {
          ...existingPlay,
          spotify_track_uri: trackId
        };
        tracksMap.delete(existingPlay.spotify_track_uri);
        if (!tracksMap.has(trackId)) {
          tracksMap.set(trackId, {
            id: trackId,
            name: trackName,
            artist: artistName,
            album_name: albumName
          });
        }
      }
      filteredCount++;
      continue;
    }
    seenTimestampMap.set(timestamp, validPlays.length);

    validPlays.push({
      ts: dateObj.toISOString(),
      timestamp,
      ms_played: msPlayed,
      master_metadata_track_name: trackName,
      master_metadata_album_artist_name: artistName,
      master_metadata_album_album_name: albumName,
      spotify_track_uri: trackId,
      reason_start: String(item.reason_start || ''),
      reason_end: String(item.reason_end || ''),
      shuffle: Boolean(item.shuffle),
      skipped: Boolean(item.skipped),
      platform: String(item.platform || '')
    });

    if (!tracksMap.has(trackId)) {
      tracksMap.set(trackId, {
        id: trackId,
        name: trackName,
        artist: artistName,
        album_name: albumName
      });
    }

    let art = artistsMap.get(artistName);
    if (!art) {
      art = { plays: 0, ms: 0 };
      artistsMap.set(artistName, art);
    }
    art.plays++;
    art.ms += msPlayed;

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
  const catalogArtists: PreprocessedCatalogArtist[] = Array.from(artistsMap.entries()).map(
    ([name, data]) => ({
      name,
      total_plays: data.plays,
      total_ms_played: data.ms
    })
  );
  const catalogAlbums: PreprocessedCatalogAlbum[] = Array.from(albumsMap.entries()).map(
    ([id, data]) => ({
      id,
      name: data.name,
      artist: data.artist,
      total_plays: data.plays,
      total_ms_played: data.ms
    })
  );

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
      uniqueAlbums: catalogAlbums.length
    }
  };
}

/**
 * Extracts and parses Spotify JSON streaming history records from uploaded .zip or .json files.
 */
export async function parseSpotifyExportFiles(files: File[]): Promise<RawSpotifyStreamRecord[]> {
  const collected: RawSpotifyStreamRecord[] = [];

  for (const file of files) {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.zip')) {
      const zip = await JSZip.loadAsync(file);
      const jsonEntries = Object.values(zip.files).filter(
        (entry) =>
          !entry.dir &&
          entry.name.toLowerCase().endsWith('.json') &&
          (entry.name.toLowerCase().includes('streaming_history') ||
            entry.name.toLowerCase().includes('streaminghistory'))
      );

      for (const entry of jsonEntries) {
        const text = await entry.async('text');
        const parsed = JSON.parse(text) as unknown;
        if (Array.isArray(parsed)) {
          collected.push(...(parsed as RawSpotifyStreamRecord[]));
        }
      }
    } else if (lowerName.endsWith('.json')) {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (Array.isArray(parsed)) {
        collected.push(...(parsed as RawSpotifyStreamRecord[]));
      }
    }
  }

  return collected;
}

export const PreprocessingEngine = {
  processRawBatch: preprocessStreamingHistory,
  parseExportFiles: parseSpotifyExportFiles
};
