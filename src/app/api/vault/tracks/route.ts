import { NextRequest } from "next/server";
import { RestResponse } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/vault/tracks — LIST / SEARCH Master Catalog Tracks from D1
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "";
    const limit = parseInt(searchParams.get("limit") || "50", 10);

    if (query) {
      const results = await D1Client.query(
        "SELECT * FROM tracks WHERE name LIKE ? OR artist LIKE ? LIMIT ?",
        [`%${query}%`, `%${query}%`, limit]
      );
      return RestResponse.success(results.results, { cacheControl: "public, max-age=300" });
    }

    const tracks = await D1Client.table("tracks").list({ limit });
    return RestResponse.success(tracks, { cacheControl: "public, max-age=300" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
