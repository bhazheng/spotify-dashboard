import { NextRequest } from "next/server";
import { RestResponse } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

/**
 * GET /api/vault/albums — READ / LIST / SEARCH Master Catalog Albums
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = searchParams.get("limit") || "50";
    const query = searchParams.get("q") || "";

    const url = query
      ? `${WORKER_URL}/api/vault/albums?q=${encodeURIComponent(query)}&limit=${limit}`
      : `${WORKER_URL}/api/vault/albums?limit=${limit}`;

    const workerRes = await fetch(url);
    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to fetch albums from D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "public, max-age=300" });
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

    const workerRes = await fetch(`${WORKER_URL}/api/vault/albums`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, artist, image_url: imageUrl, release_date: releaseDate }),
    });

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to create album in D1");
    }

    const data = await workerRes.json();
    return RestResponse.created(data);
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
