import { NextRequest } from "next/server";
import { RestResponse } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/vault/tracks/[id] — GET Track details
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const track = await D1Client.table("tracks").get(id);
    if (!track) {
      return RestResponse.notFound(`Track not found: ${id}`);
    }
    return RestResponse.success(track, { cacheControl: "public, max-age=86400" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}

/**
 * PUT /api/vault/tracks/[id] — UPDATE / ENRICH Track metadata
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const res = await D1Client.query(
      `
      UPDATE tracks SET 
        album_image_url = COALESCE(?, album_image_url),
        audio_preview_url = COALESCE(?, audio_preview_url),
        genres = COALESCE(?, genres),
        needs_enrichment = COALESCE(?, needs_enrichment),
        last_enriched_at = ?
      WHERE id = ?
      `,
      [
        body.album_image_url || body.albumImageUrl || null,
        body.audio_preview_url || body.audioPreviewUrl || null,
        body.genres || null,
        body.needs_enrichment !== undefined ? body.needs_enrichment : null,
        Date.now(),
        id,
      ]
    );

    return RestResponse.success({ success: true, id, meta: res.meta });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
