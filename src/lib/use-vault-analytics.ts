"use client";

import { useEffect, useState } from "react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";
import { DateRangeFilter, ClientTimezoneInfo, PlayLog } from "@/shared/types";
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
 * High-performance hook that orchestrates ONE single backend fetch for the active date range,
 * sending compact payload without redundant fields, and caching the computed result in RAM.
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
            const rawPlays = await getAllValidPlaysFromDB();

            // Lean payload mapping: Strip any unused internal metadata to minimize JSON size over HTTP
            const plays: PlayLog[] = new Array(rawPlays.length);
            for (let i = 0; i < rawPlays.length; i++) {
              const p = rawPlays[i];
              plays[i] = {
                ts: p.ts,
                ms_played: p.ms_played,
                master_metadata_album_artist_name: p.master_metadata_album_artist_name,
                master_metadata_track_name: p.master_metadata_track_name,
                master_metadata_album_album_name: p.master_metadata_album_album_name,
                album_image_url: p.album_image_url,
                reason_end: p.reason_end,
                platform: p.platform,
              };
            }

            const res = await fetch("/api/vault/analytics", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ plays, dateRange, timezone }),
            });

            if (!res.ok) {
              throw new Error(`Backend analytics error: ${res.status}`);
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

function extractMetric<T>(result: VaultAnalyticsResult, metric: AnalyticsMetricType): T {
  switch (metric) {
    case "velocity":
      return result.velocity as unknown as T;
    case "calendar":
      return result.calendar as unknown as T;
    case "duration":
      return result.durationSpectrum as unknown as T;
    case "sessions":
      return result.sessions as unknown as T;
    case "discovery":
      return result.discovery as unknown as T;
    case "golden-hour":
      return result.goldenHour as unknown as T;
    case "behavior":
      return result.behavior as unknown as T;
    case "albums":
      return result.topAlbums as unknown as T;
    case "genres":
      return result.topGenres as unknown as T;
    case "all":
    default:
      return result as unknown as T;
  }
}

// Backward-compatible hook alias
export function useVaultAnalytics(dateRange?: DateRangeFilter | null) {
  const { data, loading } = useVaultMetric<VaultAnalyticsResult>("all", dateRange);
  return { analytics: data, loading };
}
