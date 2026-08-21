import { NextRequest, NextResponse } from "next/server";
import { AnalyticsService } from "@/server";
import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      plays,
      dateRange,
      timezone,
    }: {
      plays: PlayLog[];
      dateRange?: DateRangeFilter | null;
      timezone?: ClientTimezoneInfo | null;
    } = body;

    if (!plays || !Array.isArray(plays)) {
      return NextResponse.json({ error: "Invalid plays payload" }, { status: 400 });
    }

    const analytics = AnalyticsService.computeVaultAnalytics(plays, dateRange, timezone);

    return new NextResponse(JSON.stringify(analytics), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[POST /api/vault/analytics] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
