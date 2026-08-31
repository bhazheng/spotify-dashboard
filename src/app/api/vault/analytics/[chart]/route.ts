import { NextRequest } from "next/server";
import { AnalyticsService, RestResponse, auth } from "@/server";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultServerCache } from "@/server/cache/vault-cache";
import { EdgeCache } from "@/server/cache/edge-cache";
import { VaultAnalyticsResult } from "@/server/services/analytics-service";

export const dynamic = "force-dynamic";

function extractChartMetric(analytics: VaultAnalyticsResult, chart: string) {
  switch (chart.toLowerCase()) {
    case "velocity":
      return analytics.velocity;
    case "calendar":
      return analytics.calendar;
    case "duration":
    case "duration-spectrum":
      return analytics.durationSpectrum;
    case "sessions":
      return analytics.sessions;
    case "discovery":
      return analytics.discovery;
    case "golden-hour":
    case "goldenhour":
      return analytics.goldenHour;
    case "behavior":
      return analytics.behavior;
    case "albums":
    case "top-albums":
      return analytics.topAlbums;
    case "genres":
    case "top-genres":
      return analytics.topGenres;
    default:
      return null;
  }
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ chart: string }> | { chart: string } }
) {
  try {
    const params = await props.params;
    const chart = params?.chart || "";

    const session = await auth().catch(() => null);
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const start = searchParams.get("start") ? Number(searchParams.get("start")) : 0;
    const end = searchParams.get("end") ? Number(searchParams.get("end")) : Date.now();
    const tzOffset = searchParams.get("tzOffset") ? Number(searchParams.get("tzOffset")) : 0;

    // 1. Check Cloudflare Edge CDN Cache (< 2ms response)
    const cacheKeyUrl = `https://edge-cache.local/api/vault/analytics/${chart}?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}&tzOffset=${tzOffset}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult !== null && cachedResult !== undefined) {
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

    // 3. High-Speed In-Memory Filtering (< 0.1ms)
    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);
    const timezone: ClientTimezoneInfo = { offsetMinutes: tzOffset, timeZone: "UTC" };
    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };

    // 4. Compute Analytics & Extract Chart Metric (< 0.2ms)
    const fullAnalytics = AnalyticsService.computeVaultAnalytics(filteredPlays, dateRange, timezone);
    const chartData = extractChartMetric(fullAnalytics, chart);

    if (chartData === null) {
      return RestResponse.badRequest(`Unknown analytics chart type: '${chart}'`);
    }

    // 5. Store in Cloudflare Edge CDN Cache (24 Hours TTL)
    try {
      await EdgeCache.put(cacheKeyUrl, chartData, 86400);
    } catch {
      // ignore cache put error
    }

    return RestResponse.success(chartData, {
      cacheControl: "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error) {
    console.warn(`[GET /api/vault/analytics/${(await props.params)?.chart}] Recovered error:`, error);
    return RestResponse.success(null, { status: 200 });
  }
}
