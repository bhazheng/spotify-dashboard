import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || searchParams.get("uri");
    const trackName = searchParams.get("trackName");
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!id && (!trackName || !artistName)) {
      return RestResponse.badRequest("Missing required query parameters: Provide 'id' (or 'uri') or 'trackName' + 'artistName'.");
    }

    // Determine canonical track ID (Primary Key)
    const canonicalTrackId = id || `local:${(artistName || "").toLowerCase()}:${(trackName || "").toLowerCase()}`;

    // 1. Check Cloudflare Edge CDN Cache
    const cacheKeyUrl = `https://edge-cache.local/api/vault/track-dive?userId=${encodeURIComponent(userId)}&id=${encodeURIComponent(canonicalTrackId)}`;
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
            SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
            FROM tracks
            WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
            LIMIT 1
          `,
          params: [canonicalTrackId, trackName || "", artistName || ""],
        },
        {
          sql: `
            SELECT
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (p.track_uri = ? OR (LOWER(t.name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY ym
            ORDER BY ym ASC
          `,
          params: [userId, canonicalTrackId, trackName || "", artistName || ""],
        },
        {
          sql: `
            SELECT
              COUNT(p.track_uri) as totalPlays,
              SUM(p.ms_played) as totalMs,
              MIN(p.timestamp) as firstPlayed,
              MAX(p.timestamp) as lastPlayed,
              SUM(CASE WHEN LOWER(p.reason_end) = 'fwdbtn' OR (p.ms_played < 30000 AND LOWER(p.reason_end) != 'trackdone') THEN 1 ELSE 0 END) as skips,
              SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (p.track_uri = ? OR (LOWER(t.name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          `,
          params: [userId, canonicalTrackId, trackName || "", artistName || ""],
        },
      ]);
    } catch (err) {
      console.warn("[track-dive] DB query failed, falling back to empty payload:", err);
    }

    const trackInfo: any = batchRes[0]?.results?.[0] || { name: trackName || "Unknown Track", artist: artistName || "Unknown Artist" };
    const totals: any = batchRes[2]?.results?.[0] || {};
    const totalP = totals.totalPlays || 0;
    const skipP = totals.skips || 0;
    const compP = totals.completions || 0;

    const payload = {
      name: trackInfo.name || trackName,
      artist: trackInfo.artist || artistName,
      albumName: trackInfo.albumName || "Unknown Album",
      albumImageUrl: trackInfo.albumImageUrl,
      audioPreviewUrl: trackInfo.audioPreviewUrl,
      spotifyUri: trackInfo.spotifyUri || canonicalTrackId,
      totalPlays: totalP,
      totalMs: totals.totalMs || 0,
      firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
      lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
      skips: skipP,
      completions: compP,
      skipRate: totalP > 0 ? Math.round((skipP / totalP) * 100) : 0,
      completionRate: totalP > 0 ? Math.round((compP / totalP) * 100) : 0,
      progressionTimeline: (batchRes[1]?.results || []).map((row: any) => ({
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
    console.warn("[GET /api/vault/track-dive] Recovered error:", error);
    return RestResponse.success(null, { status: 200 });
  }
}
