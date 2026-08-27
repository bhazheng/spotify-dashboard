import { NextRequest } from "next/server";
import { RestResponse } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/vault/artists — LIST / SEARCH Master Catalog Artists
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "50", 10);
    const sortBy = searchParams.get("sort_by") || "total_plays";
    const order = (searchParams.get("order") || "desc") as "asc" | "desc";

    const artists = await D1Client.table("artists").list({
      limit,
      sort_by: sortBy,
      order,
    });

    return RestResponse.success(artists, { cacheControl: "public, max-age=300" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
