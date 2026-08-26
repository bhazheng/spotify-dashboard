/**
 * Server-Side Preprocessing & Sanitization Service.
 * Validates, cleans, normalizes, and aggregates raw Spotify streaming logs on the Server Tier.
 * Preserves ALL valid streaming events (including short skips and sub-second plays) for downstream behavioral ML analysis.
 */

export interface CleanedPlayRecord {
  timestamp: number;
  msPlayed: number;
  trackName: string;
  artistName: string;
  albumName: string;
  trackId: string;
  reasonStart: string;
  reasonEnd: string;
  platform: string;
}

export interface ServerPreprocessingResult {
  cleanedPlays: CleanedPlayRecord[];
  tracksMap: Map<string, { id: string; name: string; artist: string; albumName: string }>;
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
    const tracksMap = new Map<string, { id: string; name: string; artist: string; albumName: string }>();
    const artistsMap = new Map<string, { plays: number; ms: number }>();
    const albumsMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();

    let rejected = 0;

    for (let i = 0; i < rawRecords.length; i++) {
      const item = rawRecords[i];
      if (!item || !item.ts) {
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
      const timestamp = new Date(item.ts).getTime();
      if (isNaN(timestamp)) {
        rejected++;
        continue;
      }

      // Normalize URI
      let trackId = item.spotify_track_uri || item.spotifyTrackUri || "";
      if (!trackId || typeof trackId !== "string" || !trackId.startsWith("spotify:track:")) {
        trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
      }

      cleanedPlays.push({
        timestamp,
        msPlayed,
        trackName,
        artistName,
        albumName,
        trackId,
        reasonStart: String(item.reason_start || ""),
        reasonEnd: String(item.reason_end || ""),
        platform: String(item.platform || ""),
      });

      // Track catalog
      if (!tracksMap.has(trackId)) {
        tracksMap.set(trackId, {
          id: trackId,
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
