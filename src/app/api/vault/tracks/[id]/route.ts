import { NextRequest, NextResponse } from "next/server";
import { RestResponse, auth } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

/**
 * GET /api/vault/tracks/[id] — GET Track details
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const workerRes = await fetch(`${WORKER_URL}/api/vault/tracks/${encodeURIComponent(id)}`);
    if (!workerRes.ok) {
      return RestResponse.notFound(`Track not found: ${id}`);
    }
    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "public, max-age=86400" });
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

    const workerRes = await fetch(`${WORKER_URL}/api/vault/tracks/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to update track in D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data);
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
