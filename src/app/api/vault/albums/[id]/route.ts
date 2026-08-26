import { NextRequest } from "next/server";
import { RestResponse } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

/**
 * GET /api/vault/albums/[id] — READ single album details from D1
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workerRes = await fetch(`${WORKER_URL}/api/vault/albums/${encodeURIComponent(id)}`);

    if (!workerRes.ok) {
      return RestResponse.notFound(`Album not found: ${id}`);
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "public, max-age=86400" });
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

    const workerRes = await fetch(`${WORKER_URL}/api/vault/albums/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to update album in D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data);
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
