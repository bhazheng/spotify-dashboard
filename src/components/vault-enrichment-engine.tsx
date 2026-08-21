"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { getTracksForEnrichment, updateEnrichedTracks, getVaultDB } from "@/lib/vault-db";

/**
 * Pure Headless Background Enrichment Worker.
 * Automatically runs silently in the background when a user is signed in,
 * batch-syncing missing album covers and audio previews in chunks of 50
 * without rendering any UI card or blocking the user experience.
 */
export function VaultEnrichmentEngine() {
  const { data: session } = useSession();
  const isEnrichingRef = useRef(false);

  useEffect(() => {
    if (!session?.user) return;

    let isMounted = true;

    const runSilentBackgroundEnrichment = async () => {
      if (isEnrichingRef.current) return;
      isEnrichingRef.current = true;

      try {
        // Small initial 3-second delay to let initial dashboard render finish smoothly
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (!isMounted) return;

        let hasMore = true;
        let consecutiveErrors = 0;

        while (hasMore && isMounted && consecutiveErrors < 3) {
          // 1. Get next batch of 50 tracks needing enrichment from local DB
          const batch = await getTracksForEnrichment(50);
          if (batch.length === 0) {
            hasMore = false;
            break;
          }

          const trackIds = batch.map((t) => t.id);

          // 2. Call backend server-side enrichment endpoint with auto-refreshed token
          const res = await fetch("/api/vault/enrich", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ trackIds }),
          });

          if (res.status === 401 || res.status === 429) {
            // Auth expired or rate limited, stop background loop gracefully
            break;
          }

          if (!res.ok) {
            consecutiveErrors++;
            await new Promise((resolve) => setTimeout(resolve, 2000));
            continue;
          }

          consecutiveErrors = 0;
          const data = await res.json();

          // 3. Save resolved Spotify album art and preview URLs into IndexedDB
          if (data?.tracks && data.tracks.length > 0) {
            await updateEnrichedTracks(data.tracks);
          }

          // 4. Check if more tracks need enrichment
          const db = await getVaultDB();
          const tx = db.transaction("tracks", "readonly");
          const pendingKeys = await tx.store.index("by-enrichment").getAllKeys(IDBKeyRange.only(1), 1);
          hasMore = pendingKeys.length > 0;

          // Controlled 500ms pacing between batches to respect Spotify API limits
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      } catch (err) {
        console.warn("[VaultEnrichmentEngine] Silent background sync paused:", err);
      } finally {
        isEnrichingRef.current = false;
      }
    };

    runSilentBackgroundEnrichment();

    return () => {
      isMounted = false;
      isEnrichingRef.current = false;
    };
  }, [session?.user]);

  // Pure headless component: renders nothing to the DOM
  return null;
}
