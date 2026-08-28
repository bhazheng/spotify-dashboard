import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const start = parseInt(searchParams.get("start") || "0", 10);
    const end = parseInt(searchParams.get("end") || String(Date.now()), 10);
    const sortBy = (searchParams.get("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const orderCol = sortBy === "plays" ? "plays" : "ms";

    // 1. Check Cloudflare Edge CDN Cache (0 Row Reads from D1)
    const cacheKeyUrl = `https://edge-cache.local/api/vault/stats?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}&sortBy=${sortBy}`;
    const cachedResult = await EdgeCache.match(cacheKeyUrl);
    if (cachedResult) {
      return NextResponse.json(cachedResult, {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400" },
      });
    }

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
            WHERE user_id = ? AND timestamp >= ? AND timestamp <= ? AND ms_played >= 10000
          `,
          params: [userId, start, end],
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
            WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
            GROUP BY t.artist
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `,
          params: [userId, start, end],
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
            WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `,
          params: [userId, start, end],
        },
      ]);

      const totals: any = batchRes[0]?.results?.[0] || {};
      const payload = {
        totalPlays: totals.totalPlays || 0,
        totalMsPlayed: totals.totalMsPlayed || 0,
        firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : "Unknown",
        lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : "Unknown",
        topArtists: batchRes[1]?.results || [],
        topTracks: batchRes[2]?.results || [],
        userId,
        isDataInDatabase: true,
        storageTarget: "cloudflare-d1-r2",
        source: "d1-secret-rest",
      };

      // 2. Store in Edge Cache (30 Minutes TTL)
      await EdgeCache.put(cacheKeyUrl, payload, 1800);

      return NextResponse.json(payload, {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400" },
      });
    } catch (d1Err) {
      console.error("[/api/vault/stats] D1 Client error:", d1Err);
      return NextResponse.json({ error: "Local D1 not initialized" }, { status: 404 });
    }
  } catch (error) {
    console.error("[GET /api/vault/stats] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
