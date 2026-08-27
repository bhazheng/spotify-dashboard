import { NextRequest, NextResponse } from "next/server";
import { RestResponse, auth } from "@/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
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
        // High-Speed Primary Key Lookup with Index-Only Covering Scans
        const [trackInfoRes, timelineRes, totalsRes] = await d1Database.batch([
          d1Database.prepare(`
            SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
            FROM tracks
            WHERE id = ? OR (name = ? AND artist = ?)
            LIMIT 1
          `).bind(canonicalTrackId, trackName || "", artistName || ""),
          d1Database.prepare(`
            SELECT 
              strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (p.track_uri = ? OR (t.name = ? AND t.artist = ?))
            GROUP BY ym
            ORDER BY ym ASC
          `).bind(userId, canonicalTrackId, trackName || "", artistName || ""),
          d1Database.prepare(`
            SELECT 
              COUNT(p.track_uri) as totalPlays,
              SUM(p.ms_played) as totalMs,
              MIN(p.timestamp) as firstPlayed,
              MAX(p.timestamp) as lastPlayed,
              SUM(CASE WHEN LOWER(p.reason_end) = 'fwdbtn' OR (p.ms_played < 30000 AND LOWER(p.reason_end) != 'trackdone') THEN 1 ELSE 0 END) as skips,
              SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND (p.track_uri = ? OR (t.name = ? AND t.artist = ?))
          `).bind(userId, canonicalTrackId, trackName || "", artistName || ""),
        ]);

        const trackInfo: any = trackInfoRes.results?.[0] || { name: trackName || "Unknown Track", artist: artistName || "Unknown Artist" };
        const totals: any = totalsRes.results?.[0] || {};
        const totalP = totals.totalPlays || 0;
        const skipP = totals.skips || 0;
        const compP = totals.completions || 0;

        return RestResponse.success({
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
          progressionTimeline: (timelineRes.results || []).map((row: any) => ({
            month: row.ym,
            plays: row.plays,
            hours: Number((row.ms / 3600000).toFixed(1)),
          })),
        }, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
      } catch (err: any) {
        console.warn("[track-dive] Local D1 Binding failed. Falling back to Miniflare proxy...");
      }
    }

    // 2. Local Fallback to Miniflare Worker Proxy
    const workerUrl = new URL(`${WORKER_URL}/api/vault/track`);
    if (id) workerUrl.searchParams.set("id", id);
    if (trackName) workerUrl.searchParams.set("trackName", trackName);
    if (artistName) workerUrl.searchParams.set("artistName", artistName);
    workerUrl.searchParams.set("userId", userId);

    const workerRes = await fetch(workerUrl.toString(), {
      headers: { "X-User-Id": userId },
    });

    if (!workerRes.ok) {
      const errText = await workerRes.json().catch(() => ({}));
      return RestResponse.serverError(errText.error || "Failed to fetch track deep dive from D1.");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "private, max-age=300, stale-while-revalidate=86400" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
