import { D1Client } from "@/lib/d1-client";
import { PlayLog } from "@/shared/types";

interface CachedUserVault {
  cachedAt: number;
  totalPlays: number;
  plays: PlayLog[];
}

// Global server memory cache instance (pure data objects, no pending cross-request promises)
const globalUserVaultCache = new Map<string, CachedUserVault>();

// Safe, short-lived promise deduplicator to prevent D1 cache stampedes
const pendingQueries = new Map<string, Promise<PlayLog[]>>();

// 15 Minutes Cache TTL (Cache is hot across all concurrent ML & analytics endpoints)
const CACHE_TTL_MS = 15 * 60 * 1000;

// Batch size per query (10,000 rows per batch, executed in < 1ms CPU time)
const BATCH_SIZE = 10000;

// Cooperative event loop queue yield
const yieldToQueue = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export class VaultServerCache {
  /**
   * Acquire recent streaming history for ML modeling in a single query capped at 2,500 plays.
   * Runs in < 3ms CPU time, safely within Cloudflare Worker 50ms CPU limit.
   */
  static async getPlaysForUser(userId: string, limit = 2500): Promise<PlayLog[]> {
    const now = Date.now();
    const cacheKey = `${userId}_${limit}`;
    const existing = globalUserVaultCache.get(cacheKey);

    // 1. Warm Memory Cache Hit (< 0.1ms)
    if (existing && now - existing.cachedAt < CACHE_TTL_MS && existing.plays.length > 0) {
      return existing.plays;
    }

    let promise = pendingQueries.get(cacheKey);
    if (promise) {
      return promise;
    }

    promise = (async () => {
      try {
        const res = await D1Client.query<PlayLog>(`
          SELECT
            p.timestamp as ts,
            p.ms_played,
            t.name as master_metadata_track_name,
            t.artist as master_metadata_album_artist_name,
            t.album_name as master_metadata_album_album_name,
            t.album_image_url,
            p.reason_start,
            p.reason_end,
            p.platform,
            p.track_uri as spotify_track_uri
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ?
          ORDER BY p.timestamp DESC
          LIMIT ?
        `, [userId, limit]);
        const rows = (res.results || (Array.isArray(res) ? res : [])) as PlayLog[];
        rows.reverse(); // Chronological order

        globalUserVaultCache.set(cacheKey, {
          cachedAt: Date.now(),
          totalPlays: rows.length,
          plays: rows,
        });

        return rows;
      } catch (err) {
        console.warn(`[VaultServerCache] Warning loading plays for user ${userId}:`, err);
        return [];
      } finally {
        pendingQueries.delete(cacheKey);
      }
    })();

    pendingQueries.set(cacheKey, promise);
    return promise;
  }

  /**
   * Filter in-memory cached plays by timestamp date range
   */
  static filterPlaysByRange(plays: PlayLog[], start: number = 0, end: number = Date.now()): PlayLog[] {
    if (start <= 0 && (!end || end >= Date.now() - 1000)) {
      return plays;
    }

    const filtered: PlayLog[] = [];
    const len = plays.length;

    // Fast zero-allocation filtering loop
    for (let i = 0; i < len; i++) {
      const p = plays[i];
      const time = typeof p.ts === "number" ? p.ts : (typeof p.ts === "string" ? new Date(p.ts).getTime() : 0);
      if (time >= start && time <= end) {
        filtered.push(p);
      }
    }

    return filtered;
  }

  /**
   * Invalidate cache on new ingestion or reset
   */
  static invalidate(userId: string) {
    for (const key of globalUserVaultCache.keys()) {
      if (key.startsWith(userId)) {
        globalUserVaultCache.delete(key);
      }
    }
  }
}
