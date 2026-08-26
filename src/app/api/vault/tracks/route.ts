import { NextRequest, NextResponse } from "next/server";
import { RestResponse, auth } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

/**
 * GET /api/vault/tracks — LIST / SEARCH Master Catalog Tracks from D1
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "";
    const limit = searchParams.get("limit") || "50";

    const workerRes = await fetch(`${WORKER_URL}/api/vault/tracks?q=${encodeURIComponent(query)}&limit=${limit}`);
    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to fetch tracks from catalog");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "public, max-age=300" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
