import { Context, MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";
import { EdgeCache } from "@/server/cache/edge-cache";

export const edgeCacheMatch = (ttlSec = 1800): MiddlewareHandler<HonoEnv> => {
  return async (c, next) => {
    if (c.req.method === "GET") {
      try {
        const cached = await EdgeCache.match(c.req.url);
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
  try {
    await EdgeCache.put(c.req.url, data, ttlSec);
  } catch {}
}
