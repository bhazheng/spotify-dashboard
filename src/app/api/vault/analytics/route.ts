import { NextRequest } from "next/server";
import { AnalyticsService, RestResponse, auth } from "@/server";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultServerCache } from "@/server/cache/vault-cache";
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = searchParams.get("start") ? Number(searchParams.get("start")) : 0;
    const end = searchParams.get("end") ? Number(searchParams.get("end")) : Date.now();
    const tzOffset = searchParams.get("tzOffset") ? Number(searchParams.get("tzOffset")) : 0;

    // 1. Check Cloudflare Edge CDN Cache (< 2ms response)
    const cacheKeyUrl = `https://edge-cache.local/api/vault/analytics?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}&tzOffset=${tzOffset}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return RestResponse.success(cachedResult, {
          cacheControl: "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
        });
      }
    } catch {
      // ignore cache match error
    }

    // 2. Pull all lifetime plays into Server-Side In-Memory Cache (Warm Cache Strategy)
    const allPlays = await VaultServerCache.getPlaysForUser(userId).catch(() => []);
    if (!allPlays || allPlays.length === 0) {
      return RestResponse.success(null, {
        cacheControl: "no-cache",
      });
    }

    // 3. Filter cached plays in-memory (0ms latency, zero database calls)
    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);
    const timezone: ClientTimezoneInfo = { offsetMinutes: tzOffset, timeZone: "UTC" };
    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };

    // 4. Compute Analytics from memory & store in Cloudflare Edge CDN Cache (24 Hours TTL)
    const result = AnalyticsService.computeVaultAnalytics(filteredPlays, dateRange, timezone);
    try {
      await EdgeCache.put(cacheKeyUrl, result, 86400);
    } catch {
      // ignore cache put error
    }

    return RestResponse.success(result, {
      cacheControl: "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error) {
    console.warn("[GET /api/vault/analytics] Recovered error:", error);
    return RestResponse.success(null, { status: 200 });
  }
}
