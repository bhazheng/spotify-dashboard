"use client";

import { useEffect, useState } from "react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";
import { DateRangeFilter, ClientTimezoneInfo, PlayLog } from "@/shared/types";

// Module-level in-memory cache for instant zero-latency UI rendering (< 1ms)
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
 * Delegates 100% of the computation, dirichlet smoothing, clustering, and profiling to the Server-Side API Tier.
 */
export function useServerMLModel<T>(
  modelName: MLModelType,
  isDataInDatabase: boolean,
  dateRange?: DateRangeFilter | null,
  params?: any
) {
  const timezone: ClientTimezoneInfo = {
    offsetMinutes: typeof window !== "undefined" ? new Date().getTimezoneOffset() : 0,
    timeZone: typeof window !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
  };

  const cacheKey = `${modelName}_${dateRange ? `${dateRange.start}-${dateRange.end}` : "all"}_tz${timezone.offsetMinutes}_${JSON.stringify(params || {})}`;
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
            const rawPlays = await getAllValidPlaysFromDB();

            // Filter for the active date range before sending to minimize network payload
            const start = dateRange ? dateRange.start : 0;
            const end = dateRange ? dateRange.end : Infinity;

            const filteredPlays: PlayLog[] = [];
            for (let i = 0; i < rawPlays.length; i++) {
              const p = rawPlays[i];
              const t = new Date(p.ts).getTime();
              if (t >= start && t <= end) {
                filteredPlays.push({
                  ts: p.ts,
                  ms_played: p.ms_played,
                  master_metadata_album_artist_name: p.master_metadata_album_artist_name,
                  master_metadata_track_name: p.master_metadata_track_name,
                  master_metadata_album_album_name: p.master_metadata_album_album_name,
                  album_image_url: p.album_image_url,
                  reason_end: p.reason_end,
                  platform: p.platform,
                  spotify_track_uri: p.spotify_track_uri,
                });
              }
            }

            const targetPlays = filteredPlays.length > 0 ? filteredPlays : rawPlays;

            // 100% Server-Side Execution via Dedicated REST API (/api/vault/ml)
            const res = await fetch("/api/vault/ml", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: modelName,
                plays: targetPlays.slice(0, 15000), // optimized server payload
                dateRange,
                timezone,
                params,
              }),
            });

            if (!res.ok) {
              const errJson = await res.json().catch(() => ({}));
              throw new Error(errJson.message || `Server ML error: ${res.status}`);
            }

            const result: T = await res.json();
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
