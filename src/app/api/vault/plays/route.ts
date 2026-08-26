import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

/**
 * GET /api/vault/plays — READ & Filter User Play History
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = searchParams.get("start") || "0";
    const end = searchParams.get("end") || String(Date.now());
    const limit = searchParams.get("limit") || "50";

    const workerRes = await fetch(
      `${WORKER_URL}/api/vault/stats?start=${start}&end=${end}&limit=${limit}&userId=${encodeURIComponent(userId)}`,
      {
        headers: { "X-User-Id": userId },
      }
    );

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to fetch plays from D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "private, max-age=30" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}

/**
 * POST /api/vault/plays — CREATE / BATCH INGEST Play History
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const body = await req.json();
    const { records, userId }: { records: any[]; userId?: string } = body;

    if (!records || !Array.isArray(records) || records.length === 0) {
      return RestResponse.badRequest("Missing or invalid 'records' array in payload.");
    }

    const targetUser = userId || (session?.user as any)?.id || session?.user?.email || "default-user";

    const workerRes = await fetch(`${WORKER_URL}/api/vault/batch-ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-Id": targetUser,
      },
      body: JSON.stringify({
        userId: targetUser,
        records,
      }),
    });

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to ingest records into D1");
    }

    const data = await workerRes.json();
    return RestResponse.success(data);
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
