"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultAnalyticsResult } from "@/server/services/analytics-service";
import { honoClient } from "./hono-client";
// Module-level per-chart in-memory cache for instant zero-latency UI rendering (< 1ms)
const chartAnalyticsCache = new Map<string, { cachedAt: number; data: unknown }>();
const inFlightChartPromises = new Map<string, Promise<unknown>>();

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

function getEndpointForMetric(metric: AnalyticsMetricType): string {
  switch (metric) {
    case "velocity":
      return "/api/vault/analytics/velocity";
    case "calendar":
      return "/api/vault/analytics/calendar";
    case "duration":
      return "/api/vault/analytics/duration";
    case "sessions":
      return "/api/vault/analytics/sessions";
    case "discovery":
      return "/api/vault/analytics/discovery";
    case "golden-hour":
      return "/api/vault/analytics/golden-hour";
    case "behavior":
      return "/api/vault/analytics/behavior";
    case "albums":
      return "/api/vault/analytics/albums";
    case "genres":
      return "/api/vault/analytics/genres";
    case "all":
    default:
      return "/api/vault/analytics";
  }
}

/**
 * Dedicated REST API Hook: Every analytics chart queries its own dedicated REST API endpoint.
 */
export function useVaultMetric<T>(
  metric: AnalyticsMetricType = "all",
  dateRange?: DateRangeFilter | null
) {
  const { data: session } = useSession();
  const userObj = session?.user as Record<string, unknown> | undefined;
  const userId = (userObj?.id as string) || session?.user?.email || undefined;

  const timezone: ClientTimezoneInfo = {
    offsetMinutes: typeof window !== "undefined" ? new Date().getTimezoneOffset() : 0,
    timeZone: typeof window !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
  };

  const rangeKey = dateRange ? `${dateRange.start}-${dateRange.end}` : "all";
  const cacheKey = `${userId || "anon"}_${metric}_${rangeKey}_tz${timezone.offsetMinutes}`;
  const [data, setData] = useState<T | null>(() => {
    const cached = chartAnalyticsCache.get(cacheKey);
    return cached ? (cached.data as T) : null;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    return !chartAnalyticsCache.has(cacheKey);
  });

  useEffect(() => {
    let isMounted = true;

    // 1. Instant In-Memory Cache hit (0ms)
    const cached = chartAnalyticsCache.get(cacheKey);
    if (cached) {
      setData(cached.data as T);
      setLoading(false);
      return;
    }

    const fetchChartMetric = async () => {
      setLoading(true);
      try {
        // 2. Dedicated Single-Flight REST API fetch per chart with sequential queuing
        if (!inFlightChartPromises.has(cacheKey)) {
          const start = dateRange ? dateRange.start : 0;
          const end = dateRange ? dateRange.end : 0;

          const promise = (async () => {
            const res = await honoClient.api.vault.analytics.$get({
              query: {
                userId: userId || undefined,
                chart: metric,
                ...(start > 0 ? { start: String(start) } : {}),
                ...(end > 0 ? { end: String(end) } : {}),
                tzOffset: String(timezone.offsetMinutes),
              },
            });

            if (!res.ok) {
              const errJson = (await res.json().catch(() => ({}))) as { message?: string };
              throw new Error(errJson.message || `Server chart error: ${res.status}`);
            }

            const result = await res.json();
            chartAnalyticsCache.set(cacheKey, { cachedAt: Date.now(), data: result });
            return result;
          })();

          inFlightChartPromises.set(cacheKey, promise);
        }

        const chartResult = await inFlightChartPromises.get(cacheKey);

        if (isMounted) {
          setData(chartResult as T);
        }
      } catch (err) {
        console.error(`[useVaultMetric:${metric}] Error fetching chart API:`, err);
      } finally {
        inFlightChartPromises.delete(cacheKey);
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchChartMetric();

    return () => {
      isMounted = false;
    };
  }, [cacheKey, metric]);

  return { data, loading };
}
