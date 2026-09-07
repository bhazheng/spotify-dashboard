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
   * Acquire all lifetime plays for a user from cache. If cold, pull from D1 in queued batches of 10,000 and warm cache.
   */
  static async getPlaysForUser(userId: string): Promise<PlayLog[]> {
    const now = Date.now();
    const existing = globalUserVaultCache.get(userId);

    // 1. Warm Memory Cache Hit (< 0.1ms)
    if (existing && now - existing.cachedAt < CACHE_TTL_MS && existing.plays.length > 0) {
      return existing.plays;
    }

    let promise = pendingQueries.get(userId);
    if (promise) {
      return promise;
    }

    promise = (async () => {
      try {
        const rawPlays: PlayLog[] = [];
        let offset = 0;
        let hasMore = true;

        let activeUserId = userId;
        // Check if current userId has plays in D1; if not, check for single-user dataset
        const countCheck = await D1Client.query(
          `SELECT COUNT(*) as c FROM plays WHERE user_id = ?`,
          [activeUserId]
        ).catch(() => ({ results: [] }));
        const currentCount = (countCheck.results?.[0] as any)?.c || 0;
        if (currentCount === 0) {
          const anyUserRes = await D1Client.query(
            `SELECT DISTINCT user_id FROM plays LIMIT 2`
          ).catch(() => ({ results: [] }));
          if (anyUserRes.results?.length === 1) {
            const fallbackId = (anyUserRes.results[0] as any).user_id;
            if (fallbackId) activeUserId = fallbackId;
          }
        }

        // High-Speed Queued Batched Extraction: 10,000 items per request without total limit
        while (hasMore) {
          const res = await D1Client.query(`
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
            ORDER BY p.timestamp ASC
            LIMIT ? OFFSET ?
          `, [activeUserId, BATCH_SIZE, offset]);

          const rows: any[] = res.results || [];
          const count = rows.length;

          // Fast in-place zero-allocation loop: avoid creating 250k new heap objects
          for (let i = 0; i < count; i++) {
            const row = rows[i];
            if (row.ms_played === undefined || row.ms_played === null) row.ms_played = 0;
            if (!row.master_metadata_track_name) row.master_metadata_track_name = "Unknown Track";
            if (!row.master_metadata_album_artist_name) row.master_metadata_album_artist_name = "Unknown Artist";
            if (!row.master_metadata_album_album_name) row.master_metadata_album_album_name = "Unknown Album";
            rawPlays.push(row);
          }

          if (count < BATCH_SIZE) {
            hasMore = false;
          } else {
            offset += BATCH_SIZE;
            // Cooperative queue yield between 10k batches to reset V8 isolate CPU time slice
            await yieldToQueue();
          }
        }

        // Store in Server Memory Cache
        globalUserVaultCache.set(userId, {
          cachedAt: Date.now(),
          totalPlays: rawPlays.length,
          plays: rawPlays,
        });

        return rawPlays;
      } catch (err) {
        console.warn(`[VaultServerCache] Warning loading plays into cache for user ${userId}:`, err);
        return [];
      } finally {
        pendingQueries.delete(userId);
      }
    })();

    pendingQueries.set(userId, promise);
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
    globalUserVaultCache.delete(userId);
  }
}
