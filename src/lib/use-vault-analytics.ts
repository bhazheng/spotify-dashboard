"use client";

import { useEffect, useState } from "react";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultAnalyticsResult } from "@/server/services/analytics-service";

// Module-level in-memory cache for instant zero-latency UI rendering (< 1ms)
let fullAnalyticsCache: { key: string; data: VaultAnalyticsResult } | null = null;
let inFlightAnalyticsPromise: { key: string; promise: Promise<VaultAnalyticsResult> } | null = null;

export type AnalyticsMetricType =
  | "all"
  | "velocity"
  | "calendar"
  | "duration"
  | "sessions"
  | "discovery"
  | "golden-hour"
  | "behavior"
  | "albums"
  | "genres";

/**
 * Pure Server-First Hook that requests Analytics securely from D1 using a GET request.
 */
export function useVaultMetric<T>(
  metric: AnalyticsMetricType = "all",
  dateRange?: DateRangeFilter | null
) {
  const timezone: ClientTimezoneInfo = {
    offsetMinutes: typeof window !== "undefined" ? new Date().getTimezoneOffset() : 0,
    timeZone: typeof window !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
  };

  const cacheKey = dateRange ? `${dateRange.start}-${dateRange.end}_tz${timezone.offsetMinutes}` : `all_tz${timezone.offsetMinutes}`;

  const [data, setData] = useState<T | null>(() => {
    if (fullAnalyticsCache && fullAnalyticsCache.key === cacheKey) {
      return extractMetric<T>(fullAnalyticsCache.data, metric);
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(!fullAnalyticsCache || fullAnalyticsCache.key !== cacheKey);

  useEffect(() => {
    let isMounted = true;

    // 1. Instant Memory Cache hit (0ms)
    if (fullAnalyticsCache && fullAnalyticsCache.key === cacheKey) {
      setData(extractMetric<T>(fullAnalyticsCache.data, metric));
      setLoading(false);
      return;
    }

    const fetchAllAnalytics = async () => {
      setLoading(true);
      try {
        // 2. Single-Flight De-Duplication: All 8 visual components share EXACTLY 1 in-flight Promise
        if (!inFlightAnalyticsPromise || inFlightAnalyticsPromise.key !== cacheKey) {
          const promise = (async () => {
            const start = dateRange ? dateRange.start : 0;
            const end = dateRange ? dateRange.end : Date.now();

            const res = await fetch(
              `/api/vault/analytics?start=${start}&end=${end}&tzOffset=${timezone.offsetMinutes}`
            );

            if (!res.ok) {
              const errJson = await res.json().catch(() => ({}));
              throw new Error(errJson.message || `Server analytics error: ${res.status}`);
            }

            const result: VaultAnalyticsResult = await res.json();
            fullAnalyticsCache = { key: cacheKey, data: result };
            return result;
          })();

          inFlightAnalyticsPromise = { key: cacheKey, promise };
        }

        const fullResult = await inFlightAnalyticsPromise.promise;

        if (isMounted) {
          setData(extractMetric<T>(fullResult, metric));
        }
      } catch (err) {
        console.error(`[useVaultMetric:${metric}] Error:`, err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchAllAnalytics();

    return () => {
      isMounted = false;
    };
  }, [cacheKey, metric]);

  return { data, loading };
}

function extractMetric<T>(fullData: VaultAnalyticsResult | null | undefined, metric: AnalyticsMetricType): T {
  if (!fullData) return null as any;
  if (metric === "all") return fullData as any;
  if (metric === "velocity") return (fullData.velocity || null) as any;
  if (metric === "calendar") return (fullData.calendar || null) as any;
  if (metric === "duration") return (fullData.durationSpectrum || null) as any;
  if (metric === "sessions") return (fullData.sessions || null) as any;
  if (metric === "discovery") return (fullData.discovery || null) as any;
  if (metric === "golden-hour") return (fullData.goldenHour || null) as any;
  if (metric === "behavior") return (fullData.behavior || null) as any;
  if (metric === "albums") return (fullData.topAlbums || null) as any;
  if (metric === "genres") return (fullData.topGenres || null) as any;
  return null as any;
}
