"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { honoClient } from "@/lib/hono-client";

// Module-level in-memory cache for ultra-fast instant UI rendering (< 1ms)
const clientMLCache = new Map<string, any>();

// In-flight single-flight map to de-duplicate concurrent requests
const inFlightMLRequests = new Map<string, Promise<any>>();

export type MLModelType =
  | "kmeans"
  | "markov"
  | "skip"
  | "taste"
  | "obsession"
  | "anomaly"
  | "migration"
  | "personality"
  | "capsule";

/**
 * Pure Server-First Hook for Machine Learning intelligence models.
 * Delegates 100% of the computation to the Server-Side API Tier via pure GET.
 */
export function useServerMLModel<T>(
  modelName: MLModelType,
  isDataInDatabase: boolean,
  dateRange?: DateRangeFilter | null,
  params?: any
) {
  const { data: session } = useSession();
  const userObj = session?.user as Record<string, unknown> | undefined;
  const userId = (userObj?.id as string) || session?.user?.email || undefined;

  const timezone: ClientTimezoneInfo = {
    offsetMinutes: typeof window !== "undefined" ? new Date().getTimezoneOffset() : 0,
    timeZone: typeof window !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
  };

  const cacheKey = `${userId || "anon"}_${modelName}_${dateRange ? `${dateRange.start}-${dateRange.end}` : "all"}_tz${timezone.offsetMinutes}_${JSON.stringify(params || {})}`;
  const [data, setData] = useState<T | null>(() => clientMLCache.get(cacheKey) || null);
  const [loading, setLoading] = useState<boolean>(!clientMLCache.has(cacheKey));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDataInDatabase) return;

    let isMounted = true;

    if (clientMLCache.has(cacheKey)) {
      setData(clientMLCache.get(cacheKey));
      setLoading(false);
      return;
    }

    const runModelOnServer = async () => {
      setLoading(true);
      setError(null);

      try {
        if (!inFlightMLRequests.has(cacheKey)) {
          const promise = (async () => {
            const start = dateRange ? dateRange.start : 0;
            const end = dateRange ? dateRange.end : 0;

            const res = await honoClient.api.vault.ml.$get({
              query: {
                userId: userId || undefined,
                model: modelName,
                ...(start > 0 ? { start: String(start) } : {}),
                ...(end > 0 ? { end: String(end) } : {}),
                ...(params ? { params: JSON.stringify(params) } : {}),
              },
            });

            if (!res.ok) {
              const errJson = (await res.json().catch(() => ({}))) as { message?: string };
              throw new Error(errJson.message || `Server ML error: ${res.status}`);
            }

            const result = (await res.json()) as T;
            clientMLCache.set(cacheKey, result);
            return result;
          })();

          inFlightMLRequests.set(cacheKey, promise);
        }

        const result = await inFlightMLRequests.get(cacheKey)!;

        if (isMounted) {
          setData(result);
        }
      } catch (err: any) {
        console.error(`[useServerMLModel:${modelName}] Server Error:`, err);
        if (isMounted) {
          setError(err.message || "Failed to execute server-side machine learning model");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    runModelOnServer();

    return () => {
      isMounted = false;
    };
  }, [cacheKey, isDataInDatabase, modelName]);

  return { data, loading, error };
}
