import { NextRequest, NextResponse } from "next/server";
import { RestResponse } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

/**
 * GET /api/vault/artists — LIST / SEARCH Master Catalog Artists
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = searchParams.get("limit") || "50";

    const workerRes = await fetch(`${WORKER_URL}/api/vault/artists?limit=${limit}`);
    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to fetch artists from D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "public, max-age=300" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
