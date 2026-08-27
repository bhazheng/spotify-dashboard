import { NextRequest } from "next/server";
import { RestResponse } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/vault/albums/[id] — READ single album details from D1
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const album = await D1Client.table("albums").get(id);

    if (!album) {
      return RestResponse.notFound(`Album not found: ${id}`);
    }

    return RestResponse.success(album, { cacheControl: "public, max-age=86400" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}

/**
 * PUT /api/vault/albums/[id] — UPDATE album metadata (image, release_date, etc.)
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const result = await D1Client.query(
      `
      UPDATE albums SET
        image_url = COALESCE(?, image_url),
        release_date = COALESCE(?, release_date)
      WHERE id = ?
      `,
      [body.image_url || body.imageUrl || null, body.release_date || body.releaseDate || null, id]
    );

    return RestResponse.success({ success: true, id, meta: result.meta });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
