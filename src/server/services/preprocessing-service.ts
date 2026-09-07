/**
 * Server-Side Preprocessing & Sanitization Service.
 * Standardizes every Spotify event on the 22-character Spotify ID standard.
 */

export interface CleanedPlayRecord {
  timestamp: number;
  msPlayed: number;
  trackName: string;
  artistName: string;
  albumName: string;
  trackId: string;
  spotifyId: string | null;
  spotifyUri: string | null;
  reasonStart: string;
  reasonEnd: string;
  platform: string;
}

export interface ServerPreprocessingResult {
  cleanedPlays: CleanedPlayRecord[];
  tracksMap: Map<string, { id: string; spotify_id: string | null; spotify_uri: string | null; name: string; artist: string; albumName: string }>;
  artistsMap: Map<string, { plays: number; ms: number }>;
  albumsMap: Map<string, { name: string; artist: string; plays: number; ms: number }>;
  metrics: {
    received: number;
    cleaned: number;
    rejected: number;
  };
}

export class PreprocessingService {
  /**
   * Sanitizes and cleans raw batch records on the server while preserving complete historical streams.
   */
  static processRawBatch(rawRecords: any[]): ServerPreprocessingResult {
    const cleanedPlays: CleanedPlayRecord[] = [];
    const tracksMap = new Map<string, { id: string; spotify_id: string | null; spotify_uri: string | null; name: string; artist: string; albumName: string }>();
    const artistsMap = new Map<string, { plays: number; ms: number }>();
    const albumsMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();
    const seenTimestampMap = new Map<number, number>();

    let rejected = 0;

    for (let i = 0; i < rawRecords.length; i++) {
      const item = rawRecords[i];
      const rawTs = item.ts || item.endTime;
      if (!item || !rawTs) {
        rejected++;
        continue;
      }

      const trackName = (item.master_metadata_track_name || item.trackName || "").trim();
      const artistName = (item.master_metadata_album_artist_name || item.artistName || "").trim();
      const albumName = (item.master_metadata_album_album_name || "").trim() || "Unknown Album";
      const msPlayed = typeof item.ms_played === "number" ? Math.max(0, item.ms_played) : (typeof item.msPlayed === "number" ? Math.max(0, item.msPlayed) : 0);

      // Validate required metadata existence (keep all plays regardless of duration)
      if (!trackName || !artistName) {
        rejected++;
        continue;
      }

      // Convert timestamp safely
      const timestamp = new Date(rawTs).getTime();
      if (isNaN(timestamp)) {
        rejected++;
        continue;
      }

      // Canonical 22-Character Spotify Track ID Extraction (e.g. 0JBq4P9Jpp37F1PteCgGL1)
      const rawUri = (item.spotify_track_uri || item.spotifyTrackUri || "").trim();
      let spotifyId: string | null = null;
      let spotifyUri: string | null = null;
      let canonicalId = "";

      if (rawUri && rawUri.startsWith("spotify:track:")) {
        spotifyId = rawUri.replace("spotify:track:", "").trim();
        spotifyUri = rawUri;
        canonicalId = spotifyId || `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
      } else if (rawUri && rawUri.length === 22 && !rawUri.includes(":")) {
        spotifyId = rawUri;
        spotifyUri = `spotify:track:${rawUri}`;
        canonicalId = rawUri;
      } else {
        canonicalId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
      }

      // Pre-ingestion duplicate event check by timestamp
      const existingIdx = seenTimestampMap.get(timestamp);
      if (existingIdx !== undefined) {
        const existing = cleanedPlays[existingIdx];
        const isCurrentSpotify = Boolean(spotifyId);
        const isExistingSpotify = Boolean(existing.spotifyId);

        if (isCurrentSpotify && !isExistingSpotify) {
          cleanedPlays[existingIdx] = {
            ...existing,
            trackId: canonicalId,
            spotifyId,
            spotifyUri,
          };
          tracksMap.delete(existing.trackId);
          if (!tracksMap.has(canonicalId)) {
            tracksMap.set(canonicalId, {
              id: canonicalId,
              spotify_id: spotifyId,
              spotify_uri: spotifyUri,
              name: trackName,
              artist: artistName,
              albumName,
            });
          }
        }
        rejected++;
        continue;
      }
      seenTimestampMap.set(timestamp, cleanedPlays.length);

      cleanedPlays.push({
        timestamp,
        msPlayed,
        trackName,
        artistName,
        albumName,
        trackId: canonicalId,
        spotifyId,
        spotifyUri,
        reasonStart: String(item.reason_start || ""),
        reasonEnd: String(item.reason_end || ""),
        platform: String(item.platform || ""),
      });

      // Track catalog
      if (!tracksMap.has(canonicalId)) {
        tracksMap.set(canonicalId, {
          id: canonicalId,
          spotify_id: spotifyId,
          spotify_uri: spotifyUri,
          name: trackName,
          artist: artistName,
          albumName,
        });
      }

      // Artist catalog
      let art = artistsMap.get(artistName);
      if (!art) {
        art = { plays: 0, ms: 0 };
        artistsMap.set(artistName, art);
      }
      art.plays++;
      art.ms += msPlayed;

      // Album catalog
      const albumKey = `${albumName}:::${artistName}`;
      let alb = albumsMap.get(albumKey);
      if (!alb) {
        alb = { name: albumName, artist: artistName, plays: 0, ms: 0 };
        albumsMap.set(albumKey, alb);
      }
      alb.plays++;
      alb.ms += msPlayed;
    }

    return {
      cleanedPlays,
      tracksMap,
      artistsMap,
      albumsMap,
      metrics: {
        received: rawRecords.length,
        cleaned: cleanedPlays.length,
        rejected,
      },
    };
  }
}
