import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const albumName = searchParams.get("albumName");
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!id && (!albumName || !artistName)) {
      return RestResponse.badRequest("Missing required query parameters: Provide 'id' or 'albumName' + 'artistName'.");
    }

    const canonicalAlbumId = id || `${albumName}:::${artistName}`;
    const targetAlbumName = albumName || canonicalAlbumId.split(":::")[0];

    // 1. Check Cloudflare Edge CDN Cache
    const cacheKeyUrl = `https://edge-cache.local/api/vault/album-dive?userId=${encodeURIComponent(userId)}&id=${encodeURIComponent(canonicalAlbumId)}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return RestResponse.success(cachedResult, {
          cacheControl: "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
        });
      }
    } catch {
      // ignore cache error
    }

    let batchRes: any[] = [];
    try {
      batchRes = await D1Client.batch([
        {
          sql: `
            SELECT id, name, artist, image_url as imageUrl, release_date as releaseDate
            FROM albums
            WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
            LIMIT 1
          `,
          params: [canonicalAlbumId, albumName || "", artistName || ""],
        },
        {
          sql: `
            SELECT
              t.name,
              t.id as spotifyUri,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY t.id
            ORDER BY plays DESC
          `,
          params: [userId, targetAlbumName, albumName || "", artistName || ""],
        },
        {
          sql: `
            SELECT
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY ym
            ORDER BY ym ASC
          `,
          params: [userId, targetAlbumName, albumName || "", artistName || ""],
        },
        {
          sql: `
            SELECT
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs,
              MIN(p.timestamp) as firstPlayed,
              MAX(p.timestamp) as lastPlayed
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          `,
          params: [userId, targetAlbumName, albumName || "", artistName || ""],
        },
      ]);
    } catch (err) {
      console.warn("[album-dive] DB query failed, falling back to empty payload:", err);
    }

    const albumInfo: any = batchRes[0]?.results?.[0] || { name: targetAlbumName, artist: artistName || "Unknown Artist" };
    const totals: any = batchRes[3]?.results?.[0] || {};

    const payload = {
      id: canonicalAlbumId,
      name: albumInfo.name || targetAlbumName,
      artist: albumInfo.artist || artistName,
      imageUrl: albumInfo.imageUrl,
      releaseDate: albumInfo.releaseDate || "Unknown",
      totalPlays: totals.totalPlays || 0,
      totalMs: totals.totalMs || 0,
      firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
      lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
      tracklist: batchRes[1]?.results || [],
      monthlyProgression: (batchRes[2]?.results || []).map((row: any) => ({
        month: row.ym,
        plays: row.plays,
        hours: Number((row.ms / 3600000).toFixed(1)),
      })),
    };

    // 2. Store in Edge Cache (1 Hour TTL)
    try {
      await EdgeCache.put(cacheKeyUrl, payload, 3600);
    } catch {
      // ignore cache put error
    }

    return RestResponse.success(payload, {
      cacheControl: "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/album-dive] Recovered error:", error);
    return RestResponse.success(null, { status: 200 });
  }
}
