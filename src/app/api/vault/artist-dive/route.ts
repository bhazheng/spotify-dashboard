import { NextRequest } from "next/server";
import { RestResponse, auth } from "@/server";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const artistName = searchParams.get("artistName");
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";

    if (!artistName) {
      return RestResponse.badRequest("Missing required query parameter: 'artistName'.");
    }

    const workerRes = await fetch(`${WORKER_URL}/api/vault/artist/${encodeURIComponent(artistName)}?userId=${encodeURIComponent(userId)}`, {
      headers: { "X-User-Id": userId },
    });

    if (!workerRes.ok) {
      return RestResponse.serverError("Failed to fetch artist deep dive from D1.");
    }

    const data = await workerRes.json();
    return RestResponse.success(data, { cacheControl: "public, max-age=60" });
  } catch (error) {
    return RestResponse.serverError(error);
  }
}
