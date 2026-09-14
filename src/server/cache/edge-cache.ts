/**
 * Cloudflare Cache Storage API Adapter (https://developers.cloudflare.com/workers/runtime-apis/cache/)
 * 
 * Uses standard Cloudflare Edge CDN `caches.default` for instant sub-millisecond response caching.
 * Provides fallback in-memory Map cache during local Node.js development.
 */

const inMemoryLocalFallback = new Map<string, { expiresAt: number; data: any }>();

export class EdgeCache {
  /**
   * Acquire active Cloudflare Cache instance
   */
  private static getCache(): any {
    if (typeof caches !== "undefined" && (caches as any).default) {
      return (caches as any).default;
    }
    return null;
  }

  /**
   * Match request against Cloudflare Edge CDN Cache
   */
  static async match<T = any>(cacheKeyUrl: string): Promise<T | null> {
    // 1. Check Local In-Memory Isolate Tier (< 0.05ms)
    const localHit = inMemoryLocalFallback.get(cacheKeyUrl);
    if (localHit) {
      if (Date.now() < localHit.expiresAt && localHit.data !== null && localHit.data !== undefined) {
        return localHit.data;
      }
      inMemoryLocalFallback.delete(cacheKeyUrl);
    }

    // 2. Cloudflare Edge CDN Cache Match (< 2ms)
    const cfCache = this.getCache();
    if (cfCache) {
      try {
        const cachedRes = await cfCache.match(cacheKeyUrl);
        if (cachedRes) {
          const data = await cachedRes.json();
          if (data !== null && data !== undefined) {
            inMemoryLocalFallback.set(cacheKeyUrl, {
              expiresAt: Date.now() + 300 * 1000,
              data,
            });
            return data;
          }
        }
      } catch (err) {
        console.warn("[EdgeCache] Cloudflare cache match warning:", err);
      }
    }

    return null;
  }

  /**
   * Store response in Cloudflare Edge CDN Cache with TTL
   */
  static async put(cacheKeyUrl: string, data: any, ttlSeconds: number = 3600): Promise<void> {
    if (data === null || data === undefined) return;
    // 1. Store in Local In-Memory Isolate Tier
    inMemoryLocalFallback.set(cacheKeyUrl, {
      expiresAt: Date.now() + ttlSeconds * 1000,
      data,
    });

    // 2. Store in Cloudflare Edge CDN Cache
    const cfCache = this.getCache();
    if (cfCache) {
      try {
        const responseToCache = new Response(JSON.stringify(data), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`,
            "ETag": `W/"vault-edge-${Date.now()}"`,
          },
        });
        await cfCache.put(cacheKeyUrl, responseToCache);
      } catch (err) {
        console.warn("[EdgeCache] Cloudflare cache put warning:", err);
      }
    }
  }

  /**
   * Invalidate cache for a specific key
   */
  static async delete(cacheKeyUrl: string): Promise<boolean> {
    const cfCache = this.getCache();
    if (cfCache) {
      try {
        return await cfCache.delete(cacheKeyUrl);
      } catch {
        return false;
      }
    }
    return inMemoryLocalFallback.delete(cacheKeyUrl);
  }

  /**
   * Purge local in-memory fallback entries matching a userId
   */
  static purgeUser(userId: string) {
    for (const key of inMemoryLocalFallback.keys()) {
      if (key.includes(userId) || key.includes("default-user") || key.includes("anon")) {
        inMemoryLocalFallback.delete(key);
      }
    }
  }

  static purgeAll() {
    inMemoryLocalFallback.clear();
  }
}
