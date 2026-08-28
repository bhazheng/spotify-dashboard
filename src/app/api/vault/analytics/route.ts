import { NextRequest } from "next/server";
import { AnalyticsService, RestResponse, auth } from "@/server";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultServerCache } from "@/server/cache/vault-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = searchParams.get("start") ? Number(searchParams.get("start")) : 0;
    const end = searchParams.get("end") ? Number(searchParams.get("end")) : Date.now();
    const tzOffset = searchParams.get("tzOffset") ? Number(searchParams.get("tzOffset")) : 0;

    // 1. Pull lifetime plays into Server-Side In-Memory Cache (Warm Cache Strategy)
    const allPlays = await VaultServerCache.getPlaysForUser(userId);
    if (!allPlays || allPlays.length === 0) {
      return RestResponse.success(null);
    }

    // 2. Filter cached plays in-memory (0ms latency, zero database calls)
    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);

    const timezone: ClientTimezoneInfo = { offsetMinutes: tzOffset, timeZone: "UTC" };
    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };

    // 3. Compute Analytics from memory
    const result = AnalyticsService.computeVaultAnalytics(filteredPlays, dateRange, timezone);
    return RestResponse.success(result, {
      cacheControl: "private, max-age=60, stale-while-revalidate=300",
    });
  } catch (error) {
    console.error("[GET /api/vault/analytics] Error:", error);
    return RestResponse.serverError(error);
  }
}
