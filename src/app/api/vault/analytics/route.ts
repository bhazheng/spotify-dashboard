import { NextRequest } from "next/server";
import { AnalyticsService, RestResponse } from "@/server";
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
      return RestResponse.badRequest("Invalid plays payload. Expected an array of play history objects.");
    }

    const analytics = AnalyticsService.computeVaultAnalytics(plays, dateRange, timezone);

    return RestResponse.success(analytics, {
      cacheControl: "private, max-age=60, stale-while-revalidate=300",
    });
  } catch (error) {
    console.error("[POST /api/vault/analytics] Error:", error);
    return RestResponse.serverError(error);
  }
}
