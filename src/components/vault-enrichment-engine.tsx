"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Database, DownloadCloud, Loader2, Sparkles, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getTracksForEnrichment, updateEnrichedTracks, getVaultDB } from "@/lib/vault-db";

export function VaultEnrichmentEngine() {
  const { data: session } = useSession();
  const [isEnriching, setIsEnriching] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stats, setStats] = useState({ pending: 0, completed: 0, total: 0 });

  // Check how many tracks need enrichment
  const checkEnrichmentStatus = useCallback(async () => {
    try {
      const db = await getVaultDB();
      const tx = db.transaction('tracks', 'readonly');
      
      // We have to count them
      let pendingCount = 0;
      let completedCount = 0;
      
      let cursor = await tx.store.openCursor();
      while (cursor) {
        if (cursor.value.needsEnrichment) pendingCount++;
        else if (cursor.value.id.startsWith('spotify:track:')) completedCount++;
        cursor = await cursor.continue();
      }
      
      setStats({
        pending: pendingCount,
        completed: completedCount,
        total: pendingCount + completedCount
      });
      
      if (pendingCount + completedCount > 0) {
        setProgress((completedCount / (pendingCount + completedCount)) * 100);
      }
    } catch (err) {
      console.error("Error checking enrichment status", err);
    }
  }, []);

  useEffect(() => {
    // Initial check
    checkEnrichmentStatus();
  }, [checkEnrichmentStatus]);

  const startEnrichmentBatch = async () => {
    if (!session?.accessToken || isEnriching || stats.pending === 0) return;
    
    setIsEnriching(true);

    try {
      // Loop until all pending are processed or we hit an error/limit
      let currentPending = stats.pending;
      
      while (currentPending > 0) {
        // 1. Get a batch of 50 (Spotify API max limit per request)
        const batch = await getTracksForEnrichment(50);
        if (batch.length === 0) break;

        // 2. Extract IDs
        const ids = batch.map(t => t.id.replace("spotify:track:", "")).join(",");

        // 3. Call Spotify API
        const res = await fetch(`https://api.spotify.com/v1/tracks?ids=${ids}`, {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
        });

        if (res.status === 429) {
          // Rate limited! We must wait.
          const retryAfter = res.headers.get("Retry-After") || "5";
          console.warn(`Rate limited. Waiting ${retryAfter} seconds...`);
          await new Promise(resolve => setTimeout(resolve, parseInt(retryAfter) * 1000));
          continue; // Try again
        }

        if (!res.ok) throw new Error(`API Error: ${res.status}`);

        const data = await res.json();
        
        // 4. Update IndexedDB
        if (data.tracks) {
          await updateEnrichedTracks(data.tracks);
        }

        // 5. Update UI state
        await checkEnrichmentStatus();
        
        // Re-evaluate pending for the loop condition
        const db = await getVaultDB();
        const tx = db.transaction('tracks', 'readonly');
        const pendingKeys = await tx.store.index('by-enrichment').getAllKeys(IDBKeyRange.only(true));
        currentPending = pendingKeys.length;

        // Small delay to be nice to the API even if not rate limited
        await new Promise(resolve => setTimeout(resolve, 500));
      }

    } catch (err) {
      console.error("Enrichment stopped due to error:", err);
    } finally {
      setIsEnriching(false);
      checkEnrichmentStatus();
    }
  };

  if (!session?.user) return null; // Hide if not logged in
  if (stats.total === 0) return null; // Hide if no data in DB

  return (
    <Card className="liquid-glass border-none overflow-hidden mt-6">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
              <Database className="h-4 w-4" />
              <span>Background Data Enrichment</span>
            </CardTitle>
            <CardDescription className="text-[10px] sm:text-[11px] font-mono mt-1">
              Fills your offline history with official album art and audio previews.
            </CardDescription>
          </div>
          
          <Button 
            size="sm" 
            variant="outline"
            disabled={isEnriching || stats.pending === 0}
            onClick={startEnrichmentBatch}
            className="border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 font-mono text-xs h-8"
          >
            {isEnriching ? (
              <><Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> Syncing...</>
            ) : stats.pending === 0 ? (
              <><CheckCircle2 className="h-3.5 w-3.5 mr-2" /> Fully Synced</>
            ) : (
              <><DownloadCloud className="h-3.5 w-3.5 mr-2" /> Sync {stats.pending} Tracks</>
            )}
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-secondary" />
            <span>{stats.completed.toLocaleString()} Enriched</span>
          </div>
          <span>{progress.toFixed(1)}%</span>
        </div>
        
        <Progress value={progress} className="h-1.5 bg-black/40" />
        
        {isEnriching && (
          <p className="text-[9px] font-mono text-muted-foreground animate-pulse text-center pt-1">
            Running in batches of 50 to respect API rate limits...
          </p>
        )}
      </CardContent>
    </Card>
  );
}
