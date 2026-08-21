import { NextRequest, NextResponse } from "next/server";
import { VaultService } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const start = parseInt(searchParams.get("start") || "0", 10);
    const end = parseInt(searchParams.get("end") || String(Date.now()), 10);
    const sortBy = (searchParams.get("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";

    const d1Stats = await VaultService.getD1Stats(start, end, sortBy);

    if (d1Stats) {
      return NextResponse.json({ ...d1Stats, source: "local-cloudflare-d1" }, {
        status: 200,
        headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" }
      });
    }

    return NextResponse.json({ error: "Local D1 not initialized" }, { status: 404 });
  } catch (error) {
    console.error("[GET /api/vault/stats] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
