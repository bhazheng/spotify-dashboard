import { VaultStats, DateRangeFilter } from "@/shared/types";
import { D1Client } from "@/lib/d1-client";

const CLOUD_API_URL = process.env.NEXT_PUBLIC_WORKER_URL || process.env.NEXT_PUBLIC_CLOUD_API_URL || "https://spotify-dashboard.bhazheng.workers.dev";

export class VaultService {
  /**
   * Health check for Local/Remote Cloudflare D1 + R2 worker service
   */
  static async checkCloudHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${CLOUD_API_URL}/api/health`, {
        method: "GET",
        signal: AbortSignal.timeout(3000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Query aggregated statistics using D1Client (Native Binding or D1-Secret-REST)
   */
  static async getD1Stats(
    startTimestamp: number = 0,
    endTimestamp: number = Date.now(),
    sortBy: "plays" | "ms" = "ms",
    userId: string = "default-user"
  ): Promise<any | null> {
    const orderCol = sortBy === "plays" ? "plays" : "ms";
    try {
      const batchRes = await D1Client.batch([
        {
          sql: `
            SELECT 
              COUNT(*) as totalPlays,
              SUM(ms_played) as totalMsPlayed,
              MIN(timestamp) as minDate,
              MAX(timestamp) as maxDate
            FROM plays 
            WHERE user_id = ? AND timestamp BETWEEN ? AND ? AND ms_played >= 10000
          `,
          params: [userId, startTimestamp, endTimestamp],
        },
        {
          sql: `
            SELECT 
              t.artist as name,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms,
              a.image_url as imageUrl
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            LEFT JOIN artists a ON t.artist = a.name
            WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
            GROUP BY t.artist
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `,
          params: [userId, startTimestamp, endTimestamp],
        },
        {
          sql: `
            SELECT 
              t.name as name,
              t.artist as artist,
              t.id as uri,
              t.album_image_url as albumImageUrl,
              t.audio_preview_url as audioPreviewUrl,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `,
          params: [userId, startTimestamp, endTimestamp],
        },
      ]);

      const totals: any = batchRes[0]?.results?.[0] || {};
      return {
        totalPlays: totals.totalPlays || 0,
        totalMsPlayed: totals.totalMsPlayed || 0,
        firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : "Unknown",
        lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : "Unknown",
        topArtists: batchRes[1]?.results || [],
        topTracks: batchRes[2]?.results || [],
        userId,
        storageTarget: "cloudflare-d1-r2",
      };
    } catch (e) {
      console.error("[VaultService] D1 stats query error:", e);
      return null;
    }
  }

  /**
   * Query artist deep dive details using D1Client
   */
  static async getD1ArtistDetail(
    artistName: string,
    userId: string = "default-user"
  ): Promise<any | null> {
    try {
      const batchRes = await D1Client.batch([
        {
          sql: `
            SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
            FROM artists
            WHERE LOWER(name) = LOWER(?)
            LIMIT 1
          `,
          params: [artistName],
        },
        {
          sql: `
            SELECT 
              t.name,
              t.id as uri,
              t.album_image_url as albumImageUrl,
              t.audio_preview_url as audioPreviewUrl,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY t.id
            ORDER BY plays DESC
            LIMIT 20
          `,
          params: [userId, artistName],
        },
        {
          sql: `
            SELECT 
              t.album_name as name,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND t.album_name IS NOT NULL
            GROUP BY t.album_name
            ORDER BY plays DESC
            LIMIT 15
          `,
          params: [userId, artistName],
        },
        {
          sql: `
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY ym
            ORDER BY ym ASC
          `,
          params: [userId, artistName],
        },
        {
          sql: `
            SELECT 
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          `,
          params: [userId, artistName],
        },
      ]);

      const artistInfo: any = batchRes[0]?.results?.[0] || { name: artistName };
      const totals: any = batchRes[4]?.results?.[0] || {};

      return {
        name: artistInfo.name || artistName,
        imageUrl: artistInfo.imageUrl,
        genres: artistInfo.genres ? (typeof artistInfo.genres === "string" ? artistInfo.genres.split(",") : artistInfo.genres) : [],
        spotifyUri: artistInfo.spotifyUri,
        totalPlays: totals.totalPlays || 0,
        totalMs: totals.totalMs || 0,
        topTracks: batchRes[1]?.results || [],
        topAlbums: batchRes[2]?.results || [],
        timeline: batchRes[3]?.results || [],
      };
    } catch (e) {
      console.error("[VaultService] D1 artist query error:", e);
      return null;
    }
  }

  /**
   * Batch ingest playback records into D1 via D1Client batch
   */
  static async syncChunkToD1(
    records: any[],
    userId: string = "default-user"
  ): Promise<boolean> {
    try {
      const queries: Array<{ sql: string; params: any[] }> = [];
      for (const item of records) {
        const timestamp = item.ts ? new Date(item.ts).getTime() : (item.timestamp || Date.now());
        const trackId = item.spotify_track_uri || item.trackId || `local:${(item.master_metadata_album_artist_name || "").toLowerCase()}:${(item.master_metadata_track_name || "").toLowerCase()}`;
        const msPlayed = item.ms_played || item.msPlayed || 0;

        queries.push({
          sql: `
            INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `,
          params: [userId, trackId, timestamp, msPlayed, String(item.reason_start || ""), String(item.reason_end || ""), String(item.platform || "")],
        });
      }

      await D1Client.batch(queries);
      return true;
    } catch (e) {
      console.error("[VaultService] D1 batch ingest error:", e);
      return false;
    }
  }

  /**
   * Push encrypted zip backup or raw artifact to Local/Remote Cloudflare R2
   */
  static async backupZipToR2(
    zipBlob: Blob | ArrayBuffer,
    userId: string = "default-user"
  ): Promise<{ success: boolean; key?: string }> {
    try {
      const url = `${CLOUD_API_URL}/api/vault/backup-zip?userId=${encodeURIComponent(userId)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/zip",
          "X-User-Id": userId,
        },
        body: zipBlob,
      });
      if (!res.ok) return { success: false };
      return await res.json();
    } catch (e) {
      console.error("[VaultService] R2 zip backup error:", e);
      return { success: false };
    }
  }

  /**
   * Save trained ML model weights to Local/Remote R2
   */
  static async saveModelToR2(
    modelName: string,
    modelBlob: ArrayBuffer,
    userId: string = "default-user"
  ): Promise<boolean> {
    try {
      const encoded = encodeURIComponent(modelName);
      const url = `${CLOUD_API_URL}/api/vault/model/${encoded}?userId=${encodeURIComponent(userId)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-User-Id": userId,
        },
        body: modelBlob,
      });
      return res.ok;
    } catch (e) {
      console.error("[VaultService] R2 model save error:", e);
      return false;
    }
  }

  /**
   * Load trained ML model weights from Local/Remote R2
   */
  static async loadModelFromR2(
    modelName: string,
    userId: string = "default-user"
  ): Promise<ArrayBuffer | null> {
    try {
      const encoded = encodeURIComponent(modelName);
      const url = `${CLOUD_API_URL}/api/vault/model/${encoded}?userId=${encodeURIComponent(userId)}`;
      const res = await fetch(url, {
        method: "GET",
        headers: { "X-User-Id": userId },
      });
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch (e) {
      console.error("[VaultService] R2 model load error:", e);
      return null;
    }
  }
}
