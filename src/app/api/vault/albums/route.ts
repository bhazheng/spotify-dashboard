import { NextRequest } from "next/server";
import { RestResponse } from "@/server";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

/**
 * GET /api/vault/albums — READ / LIST / SEARCH Master Catalog Albums
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "50", 10);
    const query = searchParams.get("q") || "";

    if (query) {
      const results = await D1Client.query(
        "SELECT * FROM albums WHERE name LIKE ? OR artist LIKE ? ORDER BY total_plays DESC LIMIT ?",
        [`%${query}%`, `%${query}%`, limit]
      );
      return RestResponse.success(results.results, { cacheControl: "public, max-age=300" });
    }

    const albums = await D1Client.table("albums").list({
      limit,
      sort_by: "total_plays",
      order: "desc",
    });

    return RestResponse.success(albums, { cacheControl: "public, max-age=300" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}

/**
 * POST /api/vault/albums — CREATE / INSERT Album into Master Catalog
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, artist, imageUrl, releaseDate }: { name: string; artist: string; imageUrl?: string; releaseDate?: string } = body;

    if (!name || !artist) {
      return RestResponse.badRequest("Missing required 'name' and 'artist' properties.");
    }

    const albumId = `${name}:::${artist}`;
    const res = await D1Client.query(
      `
      INSERT INTO albums (id, name, artist, image_url, release_date)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        image_url = COALESCE(excluded.image_url, albums.image_url),
        release_date = COALESCE(excluded.release_date, albums.release_date)
      `,
      [albumId, name, artist, imageUrl || null, releaseDate || null]
    );

    return RestResponse.created({ success: true, id: albumId, meta: res.meta });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
