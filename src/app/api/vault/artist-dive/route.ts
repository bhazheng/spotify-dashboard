import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
    const { searchParams } = new URL(req.url);
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!artistName) {
      return RestResponse.badRequest("Missing required query parameter: 'artistName'.");
    }

    // 1. Check Cloudflare Edge CDN Cache (0 D1 Reads)
    const cacheKeyUrl = `https://edge-cache.local/api/vault/artist-dive?userId=${encodeURIComponent(userId)}&artistName=${encodeURIComponent(artistName.toLowerCase())}`;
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
            SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
            FROM artists
            WHERE LOWER(name) = LOWER(?)
            LIMIT 1
          `,
          params: [artistName],
        },
        {
          sql: `
            SELECT
              t.name,
              t.id as uri,
              t.album_image_url as albumImageUrl,
              t.audio_preview_url as audioPreviewUrl,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY t.id
            ORDER BY plays DESC
            LIMIT 20
          `,
          params: [userId, artistName],
        },
        {
          sql: `
            SELECT
              t.album_name as name,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND t.album_name IS NOT NULL
            GROUP BY t.album_name
            ORDER BY plays DESC
            LIMIT 15
          `,
          params: [userId, artistName],
        },
        {
          sql: `
            SELECT
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY ym
            ORDER BY ym ASC
          `,
          params: [userId, artistName],
        },
        {
          sql: `
            SELECT
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          `,
          params: [userId, artistName],
        },
      ]);
    } catch (err) {
      console.warn("[artist-dive] DB query failed, falling back to empty payload:", err);
    }

    const artistInfo: any = batchRes[0]?.results?.[0] || { name: artistName };
    const totals: any = batchRes[4]?.results?.[0] || {};

    const payload = {
      name: artistInfo.name || artistName,
      imageUrl: artistInfo.imageUrl,
      genres: artistInfo.genres ? (typeof artistInfo.genres === "string" ? artistInfo.genres.split(",") : artistInfo.genres) : [],
      spotifyUri: artistInfo.spotifyUri,
      totalPlays: totals.totalPlays || 0,
      totalMs: totals.totalMs || 0,
      topTracks: batchRes[1]?.results || [],
      topAlbums: batchRes[2]?.results || [],
      timeline: batchRes[3]?.results || [],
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
    console.warn("[GET /api/vault/artist-dive] Recovered error:", error);
    return RestResponse.success(null, { status: 200 });
  }
}
