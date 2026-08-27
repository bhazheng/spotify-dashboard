import { NextRequest, NextResponse } from "next/server";
import { VaultService, auth } from "@/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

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

    // 1. Direct Native Cloudflare D1 Query (Production)
    let d1Database: any = null;
    try {
      const { env } = await getCloudflareContext({ async: true });
      if (env && (env as any).DB) d1Database = (env as any).DB;
    } catch {
      const localEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
      if (localEnv && typeof localEnv.prepare === "function") d1Database = localEnv;
    }

    if (d1Database) {
      try {
        const [totalsRes, topArtistsRes, topTracksRes] = await d1Database.batch([
          d1Database.prepare(`
            SELECT 
              COUNT(*) as totalPlays,
              SUM(ms_played) as totalMsPlayed,
              MIN(timestamp) as minDate,
              MAX(timestamp) as maxDate
            FROM plays 
            WHERE user_id = ? AND timestamp BETWEEN ? AND ? AND ms_played >= 10000
          `).bind(userId, start, end),
          d1Database.prepare(`
            SELECT 
              t.artist as name,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms,
              a.image_url as imageUrl
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            LEFT JOIN artists a ON t.artist = a.name
            WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
            GROUP BY t.artist
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `).bind(userId, start, end),
          d1Database.prepare(`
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
            WHERE p.user_id = ? AND p.timestamp BETWEEN ? AND ? AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY ${orderCol} DESC
            LIMIT 50
          `).bind(userId, start, end),
        ]);

        const totals: any = totalsRes?.results?.[0] || {};
        return NextResponse.json(
          {
            totalPlays: totals.totalPlays || 0,
            totalMsPlayed: totals.totalMsPlayed || 0,
            firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : "Unknown",
            lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : "Unknown",
            topArtists: topArtistsRes?.results || [],
            topTracks: topTracksRes?.results || [],
            userId,
            isDataInDatabase: true,
            storageTarget: "cloudflare-d1-r2",
            source: "native-cloudflare-d1",
          },
          {
            status: 200,
            headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" },
          }
        );
      } catch (d1Err) {
        console.warn("[/api/vault/stats] Direct D1 query fallback:", d1Err);
      }
    }

    // 2. Dev worker fallback
    const d1Stats = await VaultService.getD1Stats(start, end, sortBy, userId);
    if (d1Stats) {
      return NextResponse.json({ ...d1Stats, source: "local-cloudflare-d1" }, {
        status: 200,
        headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" }
      });
    }

    return NextResponse.json({ error: "Local D1 not initialized" }, { status: 404 });
  } catch (error) {
    console.error("[GET /api/vault/stats] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
