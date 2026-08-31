import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
    const { searchParams } = new URL(req.url);
    const start = parseInt(searchParams.get("start") || "0", 10);
    const end = parseInt(searchParams.get("end") || String(Date.now()), 10);
    const sortBy = (searchParams.get("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";
    const limit = Math.min(100, parseInt(searchParams.get("limit") || "50", 10));
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const orderCol = sortBy === "plays" ? "plays" : "ms";

    // 1. Check Cloudflare Edge CDN Cache
    const cacheKeyUrl = `https://edge-cache.local/api/vault/top-tracks?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}&sortBy=${sortBy}&limit=${limit}`;
    const cachedResult = await EdgeCache.match(cacheKeyUrl);
    if (cachedResult) {
      return NextResponse.json(cachedResult, {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400" },
      });
    }

    try {
      const res = await D1Client.query(`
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
        WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
        GROUP BY t.id
        ORDER BY ${orderCol} DESC
        LIMIT ?
      `, [userId, start, end, limit]);

      const topTracks = res.results || [];

      // 2. Store in Edge Cache (30 Minutes TTL)
      await EdgeCache.put(cacheKeyUrl, topTracks, 1800);

      return NextResponse.json(topTracks, {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400" },
      });
    } catch (d1Err) {
      console.error("[/api/vault/top-tracks] D1 Client error:", d1Err);
      return NextResponse.json([], { status: 200 });
    }
  } catch (error) {
    console.error("[GET /api/vault/top-tracks] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
