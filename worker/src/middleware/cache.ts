import { Context, MiddlewareHandler } from "hono";
import { HonoEnv } from "../types";

export const edgeCacheMatch: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (c.req.method === "GET") {
    const cfCache = typeof caches !== "undefined" && (caches as any).default ? (caches as any).default : null;
    if (cfCache) {
      try {
        const cached = await cfCache.match(c.req.raw);
        if (cached) {
          return cached;
        }
      } catch {}
    }
  }
  await next();
};

export async function jsonResponseWithCache(c: Context<HonoEnv>, data: any, ttlSec = 1800): Promise<Response> {
  c.header("Content-Type", "application/json");
  c.header("Cache-Control", `public, max-age=${ttlSec}, s-maxage=${ttlSec}, stale-while-revalidate=86400`);
  c.header("ETag", `W/"d1-vault-${Date.now()}"`);

  const res = c.json(data);
  const cfCache = typeof caches !== "undefined" && (caches as any).default ? (caches as any).default : null;
  if (cfCache && c.req.method === "GET") {
    try {
      await cfCache.put(c.req.raw, res.clone());
    } catch {}
  }
  return res;
}
