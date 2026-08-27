import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "https://spotify-dashboard.bhazheng.workers.dev";

/**
 * GET /api/vault/plays — READ & Filter User Play History
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = parseInt(searchParams.get("start") || "0", 10);
    const end = parseInt(searchParams.get("end") || String(Date.now()), 10);
    const limit = Math.min(25000, parseInt(searchParams.get("limit") || "10000", 10));
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    // 1. Direct Cloudflare D1 Query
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
        const res = await d1Database.prepare(`
          SELECT 
            p.timestamp as ts,
            p.ms_played,
            t.name as master_metadata_track_name,
            t.artist as master_metadata_album_artist_name,
            t.album_name as master_metadata_album_album_name,
            t.album_image_url,
            p.reason_start,
            p.reason_end,
            p.platform,
            t.id as spotify_track_uri
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ?
          ORDER BY p.timestamp ASC
          LIMIT ? OFFSET ?
        `).bind(userId, start, end, limit, offset).all();

        return RestResponse.success(res.results || [], { cacheControl: "private, max-age=30" });
      } catch (d1Err) {
        console.warn("[GET /api/vault/plays] Direct D1 query error:", d1Err);
      }
    }

    // 2. Dev worker fallback
    const workerRes = await fetch(
      `${WORKER_URL}/api/vault/plays?start=${start}&end=${end}&limit=${limit}&offset=${offset}&userId=${encodeURIComponent(userId)}`,
      {
        headers: { "X-User-Id": userId },
      }
    );

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to fetch plays from D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "private, max-age=30" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}

/**
 * DELETE /api/vault/plays — WIPE / CLEAR User Play History from D1
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    const { D1Client } = await import("@/lib/d1-client");
    await D1Client.query("DELETE FROM plays WHERE user_id = ?", [userId]);

    return RestResponse.success({ success: true, message: `Play history cleared for user: ${userId}` });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
