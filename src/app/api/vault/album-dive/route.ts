import { NextRequest, NextResponse } from "next/server";
import { RestResponse, auth } from "@/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const albumName = searchParams.get("albumName");
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!id && (!albumName || !artistName)) {
      return RestResponse.badRequest("Missing required query parameters: Provide 'id' or 'albumName' + 'artistName'.");
    }

    const canonicalAlbumId = id || `${albumName}:::${artistName}`;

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
        const [albumInfoRes, tracklistRes, timelineRes, totalsRes] = await d1Database.batch([
          d1Database.prepare(`
            SELECT id, name, artist, image_url as imageUrl, release_date as releaseDate
            FROM albums
            WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
            LIMIT 1
          `).bind(canonicalAlbumId, albumName || "", artistName || ""),
          d1Database.prepare(`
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
          `).bind(userId, albumName || canonicalAlbumId.split(":::")[0], albumName || "", artistName || ""),
          d1Database.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.id) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, albumName || canonicalAlbumId.split(":::")[0], albumName || "", artistName || ""),
          d1Database.prepare(`
            SELECT 
              COUNT(p.id) as totalPlays,
              SUM(p.ms_played) as totalMs,
              MIN(p.timestamp) as firstPlayed,
              MAX(p.timestamp) as lastPlayed
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          `).bind(userId, albumName || canonicalAlbumId.split(":::")[0], albumName || "", artistName || ""),
        ]);

        const albumInfo: any = albumInfoRes.results?.[0] || { name: albumName || canonicalAlbumId.split(":::")[0], artist: artistName || "Unknown Artist" };
        const totals: any = totalsRes.results?.[0] || {};

        return RestResponse.success({
          id: canonicalAlbumId,
          name: albumInfo.name || albumName,
          artist: albumInfo.artist || artistName,
          imageUrl: albumInfo.imageUrl,
          releaseDate: albumInfo.releaseDate || "Unknown",
          totalPlays: totals.totalPlays || 0,
          totalMs: totals.totalMs || 0,
          firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
          lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
          tracklist: tracklistRes.results || [],
          monthlyProgression: (timelineRes.results || []).map((row: any) => ({
            month: row.ym,
            plays: row.plays,
            hours: Number((row.ms / 3600000).toFixed(1)),
          })),
        }, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
      } catch (err: any) {
        console.warn("[album-dive] Local D1 Binding failed. Falling back to Miniflare proxy...");
      }
    }

    // 2. Local Fallback to Miniflare Worker Proxy
    const workerUrl = new URL(`${WORKER_URL}/api/vault/album`);
    if (id) workerUrl.searchParams.set("id", id);
    if (albumName) workerUrl.searchParams.set("albumName", albumName);
    if (artistName) workerUrl.searchParams.set("artistName", artistName);
    workerUrl.searchParams.set("userId", userId);

    const workerRes = await fetch(workerUrl.toString(), {
      headers: { "X-User-Id": userId },
    });

    if (!workerRes.ok) {
      const errText = await workerRes.json().catch(() => ({}));
      return RestResponse.serverError(errText.error || "Failed to fetch album deep dive from D1.");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
