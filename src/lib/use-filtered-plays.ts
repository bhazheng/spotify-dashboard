"use client";

import { useEffect, useState, useMemo } from "react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";
import { PlayLog, DateRangeFilter } from "@/shared/types";

// Module-level in-memory cache of filtered plays for lightning-fast sub-millisecond retrieval
let globalFilteredCache: { key: string; plays: PlayLog[] } | null = null;

/**
 * High-performance hook that filters the 100k+ dataset ONCE
 * and shares the single filtered array with all visual chart components.
 * Completely eliminates redundant 7x-duplicate loops across child components.
 */
export function useFilteredVaultPlays(dateRange?: DateRangeFilter | null) {
  const [filteredPlays, setFilteredPlays] = useState<PlayLog[]>([]);
  const [loading, setLoading] = useState(true);

  const cacheKey = dateRange ? `${dateRange.start}-${dateRange.end}` : "all";

  useEffect(() => {
    let isMounted = true;

    // Check RAM cache first
    if (globalFilteredCache && globalFilteredCache.key === cacheKey) {
      setFilteredPlays(globalFilteredCache.plays);
      setLoading(false);
      return;
    }

    const processFilter = async () => {
      setLoading(true);
      try {
        const allPlays = await getAllValidPlaysFromDB();

        let result: PlayLog[];
        if (!dateRange) {
          result = allPlays;
        } else {
          const { start, end } = dateRange;
          result = allPlays.filter((p) => {
            const time = new Date(p.ts).getTime();
            return time >= start && time <= end;
          });
        }

        globalFilteredCache = { key: cacheKey, plays: result };

        if (isMounted) {
          setFilteredPlays(result);
        }
      } catch (err) {
        console.error("[useFilteredVaultPlays] Error processing plays:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    processFilter();
    return () => {
      isMounted = false;
    };
  }, [cacheKey]);

  return { plays: filteredPlays, loading };
}
