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
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    // 1. Check Cloudflare Edge CDN Cache (0 Row Reads from D1)
    const cacheKeyUrl = `https://edge-cache.local/api/vault/stats?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}`;
    const cachedResult = await EdgeCache.match(cacheKeyUrl);
    if (cachedResult) {
      return NextResponse.json(cachedResult, {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400" },
      });
    }

    try {
      // Lightweight single aggregate query (< 1ms CPU)
      const res = await D1Client.query(`
        SELECT
          COUNT(*) as totalPlays,
          SUM(ms_played) as totalMsPlayed,
          MIN(timestamp) as minDate,
          MAX(timestamp) as maxDate
        FROM plays
        WHERE user_id = ? AND timestamp >= ? AND timestamp <= ? AND ms_played >= 10000
      `, [userId, start, end]);

      const totals: any = res.results?.[0] || {};
      const payload = {
        totalPlays: totals.totalPlays || 0,
        totalMsPlayed: totals.totalMsPlayed || 0,
        firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : "Unknown",
        lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : "Unknown",
        userId,
        isDataInDatabase: (totals.totalPlays || 0) > 0,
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
