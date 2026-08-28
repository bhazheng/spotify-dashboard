import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/vault/plays — READ & Filter User Play History (Default: All Lifetime Data)
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = parseInt(searchParams.get("start") || "0", 10);
    const end = parseInt(searchParams.get("end") || String(Date.now()), 10);
    const limit = Math.min(50000, parseInt(searchParams.get("limit") || "20000", 10));
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    const queryStart = start > 0 ? start : 0;
    const queryEnd = end > 0 ? end : Date.now();

    const res = await D1Client.query(`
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
    `, [userId, queryStart, queryEnd, limit, offset]);

    return RestResponse.success(res.results || [], { cacheControl: "private, max-age=30" });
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
    const { VaultServerCache } = await import("@/server/cache/vault-cache");
    const { EdgeCache } = await import("@/server/cache/edge-cache");

    await D1Client.query("DELETE FROM plays WHERE user_id = ?", [userId]);
    VaultServerCache.invalidateUser(userId);
    EdgeCache.purgeUser(userId);

    return RestResponse.success({ success: true, message: `Play history cleared for user: ${userId}` });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
