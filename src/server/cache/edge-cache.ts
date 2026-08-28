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
    const cfCache = this.getCache();

    // 1. Cloudflare Edge CDN Cache Match (< 2ms)
    if (cfCache) {
      try {
        const cachedRes = await cfCache.match(cacheKeyUrl);
        if (cachedRes) {
          return await cachedRes.json();
        }
      } catch (err) {
        console.warn("[EdgeCache] Cloudflare cache match warning:", err);
      }
      return null;
    }

    // 2. Local In-Memory Fallback
    const localHit = inMemoryLocalFallback.get(cacheKeyUrl);
    if (localHit) {
      if (Date.now() < localHit.expiresAt) {
        return localHit.data;
      }
      inMemoryLocalFallback.delete(cacheKeyUrl);
    }
    return null;
  }

  /**
   * Store response in Cloudflare Edge CDN Cache with TTL
   */
  static async put(cacheKeyUrl: string, data: any, ttlSeconds: number = 3600): Promise<void> {
    const cfCache = this.getCache();

    // 1. Store in Cloudflare Edge CDN Cache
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
      return;
    }

    // 2. Local In-Memory Fallback
    inMemoryLocalFallback.set(cacheKeyUrl, {
      expiresAt: Date.now() + ttlSeconds * 1000,
      data,
    });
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
      if (key.includes(userId)) {
        inMemoryLocalFallback.delete(key);
      }
    }
  }
}
