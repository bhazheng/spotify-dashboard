import { Context, MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";
import { EdgeCache } from "@/server/cache/edge-cache";

function getCanonicalCacheKey(c: Context<HonoEnv>): string {
  try {
    const url = new URL(c.req.url);
    const userId = c.get("userId") || "anon";
    url.searchParams.sort();
    return `${userId}:${url.pathname}?${url.searchParams.toString()}`;
  } catch {
    return `${c.get("userId") || "anon"}:${c.req.url}`;
  }
}

export const edgeCacheMatch = (ttlSec = 1800): MiddlewareHandler<HonoEnv> => {
  return async (c, next) => {
    if (c.req.method === "GET") {
      try {
        const cacheKey = getCanonicalCacheKey(c);
        const cached = await EdgeCache.match(cacheKey);
        if (cached !== null && cached !== undefined) {
          return c.json(cached, 200, {
            "Cache-Control": `public, s-maxage=${ttlSec}, max-age=${ttlSec}, stale-while-revalidate=86400`,
            "X-Cache": "HIT-EDGE",
          });
        }
      } catch {}
    }
    await next();
  };
};

export async function putEdgeCache(c: Context<HonoEnv>, data: any, ttlSec = 1800): Promise<void> {
  if (data === null || data === undefined) return;
  try {
    const cacheKey = getCanonicalCacheKey(c);
    await EdgeCache.put(cacheKey, data, ttlSec);
  } catch {}
}
