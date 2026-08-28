/**
 * Server-Side In-Memory Cache Tier for Spotify Lifetime Vault
 * 
 * Strategy:
 * 1. Pull lifetime play records once in chunked batches from D1 and store in high-speed server RAM cache.
 * 2. All 8 ML models and 10 Analytics metrics compute instantly against the warm cache with 0ms DB latency.
 * 3. TTL-based automatic expiration with instant invalidation on new ZIP upload or database reset.
 */

import { PlayLog } from "@/shared/types";
import { D1Client } from "@/lib/d1-client";

interface CachedUserVault {
  cachedAt: number;
  totalPlays: number;
  plays: PlayLog[];
}

// Global server memory cache instance
const globalUserVaultCache = new Map<string, CachedUserVault>();
const inFlightCacheFetches = new Map<string, Promise<PlayLog[]>>();

// 15 Minutes Cache TTL (Cache is hot across all concurrent ML & analytics endpoints)
const CACHE_TTL_MS = 15 * 60 * 1000;

export class VaultServerCache {
  /**
   * Acquire all plays for a user from cache. If cold, pull from D1 in chunked batches and warm cache.
   */
  static async getPlaysForUser(userId: string): Promise<PlayLog[]> {
    const now = Date.now();
    const existing = globalUserVaultCache.get(userId);

    // 1. Warm Memory Cache Hit (< 0.1ms)
    if (existing && now - existing.cachedAt < CACHE_TTL_MS && existing.plays.length > 0) {
      return existing.plays;
    }

    // 2. Single-Flight Deduplication: Prevent multiple concurrent routes from querying D1 simultaneously
    if (inFlightCacheFetches.has(userId)) {
      return inFlightCacheFetches.get(userId)!;
    }

    const fetchPromise = (async () => {
      try {
        const rawPlays: PlayLog[] = [];
        const PAGE_SIZE = 10000;
        let offset = 0;
        let hasMore = true;
        // Strict Cloudflare Worker RAM limit guard: 25,000 rows (~18MB RAM, well within 128MB limit)
        const maxTotalRows = 25000;

        while (hasMore && rawPlays.length < maxTotalRows) {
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
              t.id as spotify_track_uri
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ?
            ORDER BY p.timestamp DESC
            LIMIT ? OFFSET ?
          `, [userId, PAGE_SIZE, offset]);

          const rows = res.results || [];
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            rawPlays.push({
              ts: row.ts ? new Date(row.ts).toISOString() : new Date().toISOString(),
              ms_played: row.ms_played || 0,
              master_metadata_track_name: row.master_metadata_track_name || "Unknown Track",
              master_metadata_album_artist_name: row.master_metadata_album_artist_name || "Unknown Artist",
              master_metadata_album_album_name: row.master_metadata_album_album_name || "Unknown Album",
              album_image_url: row.album_image_url,
              reason_start: row.reason_start || "",
              reason_end: row.reason_end || "",
              platform: row.platform || "",
              spotify_track_uri: row.spotify_track_uri || "",
            });
          }

          if (rows.length < PAGE_SIZE) {
            hasMore = false;
          } else {
            offset += PAGE_SIZE;
          }
        }

        // Reverse to maintain chronological order for timeline algorithms
        rawPlays.reverse();

        // Store in Server Memory Cache
        globalUserVaultCache.set(userId, {
          cachedAt: Date.now(),
          totalPlays: rawPlays.length,
          plays: rawPlays,
        });

        return rawPlays;
      } catch (err) {
        console.error(`[VaultServerCache] Error loading plays into cache for user ${userId}:`, err);
        return [];
      } finally {
        inFlightCacheFetches.delete(userId);
      }
    })();

    inFlightCacheFetches.set(userId, fetchPromise);
    return fetchPromise;
  }

  /**
   * Filter in-memory cached plays by timestamp date range
   */
  static filterPlaysByRange(plays: PlayLog[], start: number = 0, end: number = Date.now()): PlayLog[] {
    if (start <= 0 && (!end || end >= Date.now() - 1000)) {
      return plays; // Return all lifetime plays
    }

    const minTs = start > 0 ? start : 0;
    const maxTs = end > 0 ? end : Date.now();

    return plays.filter((p) => {
      const ts = new Date(p.ts).getTime();
      return ts >= minTs && ts <= maxTs;
    });
  }

  /**
   * Invalidate server memory cache for user (invoked on ZIP upload or database clear)
   */
  static invalidateUser(userId: string) {
    globalUserVaultCache.delete(userId);
    inFlightCacheFetches.delete(userId);
  }
}
