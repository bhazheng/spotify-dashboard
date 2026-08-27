import { NextRequest, NextResponse } from "next/server";
import { RestResponse, auth } from "@/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!artistName) {
      return RestResponse.badRequest("Missing required query parameter: 'artistName'.");
    }

    // 1. Try Direct Cloudflare D1 Native Binding (Production)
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
        const [artistInfoRes, tracksRes, albumsRes, timelineRes, totalsRes] = await d1Database.batch([
          d1Database.prepare(`
            SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
            FROM artists
            WHERE LOWER(name) = LOWER(?)
            LIMIT 1
          `).bind(artistName),
          d1Database.prepare(`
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
          `).bind(userId, artistName),
          d1Database.prepare(`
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
          `).bind(userId, artistName),
          d1Database.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, artistName),
          d1Database.prepare(`
            SELECT 
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          `).bind(userId, artistName),
        ]);

        const artistInfo: any = artistInfoRes.results?.[0] || { name: artistName };
        const totals: any = totalsRes.results?.[0] || {};

        return RestResponse.success({
          name: artistInfo.name || artistName,
          imageUrl: artistInfo.imageUrl,
          genres: artistInfo.genres ? (typeof artistInfo.genres === "string" ? artistInfo.genres.split(",") : artistInfo.genres) : [],
          spotifyUri: artistInfo.spotifyUri,
          totalPlays: totals.totalPlays || 0,
          totalMs: totals.totalMs || 0,
          topTracks: tracksRes.results || [],
          topAlbums: albumsRes.results || [],
          timeline: timelineRes.results || [],
        }, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
      } catch (err: any) {
        console.warn("[artist-dive] Local D1 Binding failed. Falling back to Miniflare proxy...");
      }
    }

    // 2. Local Fallback to Miniflare Worker Proxy
    const workerRes = await fetch(`${WORKER_URL}/api/vault/artist?artistName=${encodeURIComponent(artistName)}&userId=${encodeURIComponent(userId)}`, {
      headers: { "X-User-Id": userId },
    });

    if (!workerRes.ok) {
      const errText = await workerRes.json().catch(() => ({}));
      return RestResponse.serverError(errText.error || "Failed to fetch artist deep dive from D1.");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
