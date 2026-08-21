"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import JSZip from "jszip";
import { Upload, FileArchive, Loader2, Database, AlertCircle, Info, Cloud, HardDrive, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { motion, AnimatePresence } from "motion/react";

import { getVaultDB, ingestHistoryChunk, clearVaultDB, getGlobalTrackMap, invalidateTrackCache } from "@/lib/vault-db";
import { checkCloudHealth, backupZipToCloudR2, batchIngestToCloudD1 } from "@/lib/cloud-vault";

export interface VaultStats {
  totalPlays: number;
  totalMsPlayed: number;
  firstPlayDate: string;
  lastPlayDate: string;
  topArtists: Array<{ name: string; plays: number; ms: number; imageUrl?: string }>;
  topTracks: Array<{ name: string; artist: string; plays: number; ms: number; uri?: string; albumImageUrl?: string; audioPreviewUrl?: string }>;
  isDataInDatabase: boolean;
  storageTarget?: "indexeddb" | "cloudflare-d1-r2" | "hybrid";
}

export function VaultUploader({ onDataParsed }: { onDataParsed: (stats: VaultStats) => void }) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isCloudAvailable, setIsCloudAvailable] = useState<boolean | null>(null);
  const [syncToCloud, setSyncToCloud] = useState(true);

  // Check if Cloudflare Worker local or remote is reachable on mount
  useEffect(() => {
    let isMounted = true;
    checkCloudHealth().then((available) => {
      if (isMounted) setIsCloudAvailable(available);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const processZip = async (file: File) => {
    setIsProcessing(true);
    setError(null);
    setProgressText("Reading ZIP archive...");

    try {
      // 1. Cloudflare R2 Raw Backup (if enabled & available)
      if (syncToCloud && isCloudAvailable) {
        setProgressText("Uploading master archive backup to Cloudflare R2...");
        try {
          await backupZipToCloudR2(file);
        } catch (r2Err) {
          console.warn("R2 backup skipped:", r2Err);
        }
      }

      // 2. Local Unzip & Streaming Extraction
      const zip = new JSZip();
      const contents = await zip.loadAsync(file);

      // Filter all Streaming_History_Audio_*.json files
      const historyFiles = Object.values(contents.files).filter(
        (f) => !f.dir && f.name.includes("Streaming_History_Audio_") && f.name.endsWith(".json")
      );

      if (historyFiles.length === 0) {
        throw new Error(
          "No Streaming History Audio JSON files found. Are you sure this is the 'Extended Streaming History' zip from Spotify?"
        );
      }

      setProgressText(`Found ${historyFiles.length} history chunks. Clearing local database & cache...`);
      // Invalidate existing cache and clear DB
      invalidateTrackCache();
      await clearVaultDB();

      let totalPlays = 0;
      let totalMsPlayed = 0;
      let minDate = new Date("2099-01-01").getTime();
      let maxDate = new Date("1970-01-01").getTime();

      const artistMap: Record<string, { plays: number; ms: number }> = {};
      const trackMap: Record<string, { artist: string; plays: number; ms: number; uri?: string }> = {};

      // Ingest directly into the database first
      for (let i = 0; i < historyFiles.length; i++) {
        setProgressText(`Writing chunk ${i + 1} of ${historyFiles.length} directly to Database...`);
        const jsonString = await historyFiles[i].async("string");
        const chunkData = JSON.parse(jsonString);

        // Step 1: Write directly to Database
        await ingestHistoryChunk(chunkData);

        // Also stream to Cloudflare D1 if available
        if (syncToCloud && isCloudAvailable) {
          setProgressText(`Syncing chunk ${i + 1}/${historyFiles.length} to Cloudflare D1 SQL...`);
          try {
            await batchIngestToCloudD1(chunkData.slice(0, 100));
          } catch (d1Err) {
            console.warn("D1 batch ingest error:", d1Err);
          }
        }

        // Calculate top-level aggregates
        chunkData.forEach((item: any) => {
          if (!item.ts || !item.master_metadata_album_artist_name || !item.master_metadata_track_name) return;
          if (item.ms_played < 30000) return;

          totalPlays++;
          totalMsPlayed += item.ms_played;

          const playTime = new Date(item.ts).getTime();
          if (playTime < minDate) minDate = playTime;
          if (playTime > maxDate) maxDate = playTime;

          const artistName = item.master_metadata_album_artist_name;
          const trackName = item.master_metadata_track_name;
          const trackKey = `${trackName}::${artistName}`;

          if (!artistMap[artistName]) artistMap[artistName] = { plays: 0, ms: 0 };
          artistMap[artistName].plays++;
          artistMap[artistName].ms += item.ms_played;

          if (!trackMap[trackKey]) trackMap[trackKey] = { artist: artistName, plays: 0, ms: 0, uri: item.spotify_track_uri };
          trackMap[trackKey].plays++;
          trackMap[trackKey].ms += item.ms_played;
          if (!trackMap[trackKey].uri && item.spotify_track_uri) {
            trackMap[trackKey].uri = item.spotify_track_uri;
          }
        });
      }

      // Step 2: Now that all data is safely written to DB, warm up the in-memory cache
      setProgressText("Warming up memory cache for ultra-fast query execution...");
      await getGlobalTrackMap();

      setProgressText("Aggregating statistics...");

      const topArtists = Object.entries(artistMap)
        .map(([name, stats]) => ({ name, ...stats }))
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 100);

      const topTracks = Object.entries(trackMap)
        .map(([key, stats]) => ({ name: key.split("::")[0], ...stats }))
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 100);

      onDataParsed({
        totalPlays,
        totalMsPlayed,
        firstPlayDate: totalPlays > 0 ? new Date(minDate).toISOString() : "Unknown",
        lastPlayDate: totalPlays > 0 ? new Date(maxDate).toISOString() : "Unknown",
        topArtists,
        topTracks,
        isDataInDatabase: true,
        storageTarget: isCloudAvailable ? "hybrid" : "indexeddb",
      });
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to process zip file");
    } finally {
      setIsProcessing(false);
      setProgressText("");
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      processZip(acceptedFiles[0]);
    }
  }, [syncToCloud, isCloudAvailable]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/zip": [".zip"],
      "application/x-zip-compressed": [".zip"],
    },
    maxFiles: 1,
    disabled: isProcessing,
  });

  return (
    <Card className="liquid-glass border-none overflow-hidden max-w-2xl mx-auto shadow-2xl">
      <CardHeader className="text-center pb-2">
        <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-2">
          <Database className="h-6 w-6 text-primary" />
        </div>
        <CardTitle className="text-xl sm:text-2xl font-mono text-primary">
          Import Extended History
        </CardTitle>
        <CardDescription className="text-xs sm:text-sm font-mono text-muted-foreground">
          Drop your official <span className="text-foreground font-bold">my_spotify_data.zip</span> to unlock lifetime ML analysis.
        </CardDescription>

        {/* Cloudflare D1/R2 Local Status Banner */}
        <div className="pt-2 flex items-center justify-center gap-2 text-[10px] font-mono">
          {isCloudAvailable === true ? (
            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 flex items-center gap-1">
              <Cloud className="h-3 w-3" /> Cloudflare D1 (SQL) + R2 Connected
            </Badge>
          ) : isCloudAvailable === false ? (
            <Badge variant="outline" className="text-muted-foreground border-white/10 flex items-center gap-1">
              <HardDrive className="h-3 w-3" /> Local IndexedDB Mode Active
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground border-white/10 animate-pulse">
              Checking Edge Services...
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-6">
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-xl p-8 sm:p-12 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center gap-4 ${
            isDragActive
              ? "border-primary bg-primary/5 scale-[0.99]"
              : "border-white/10 hover:border-primary/50 hover:bg-white/[0.02]"
          } ${isProcessing ? "opacity-50 pointer-events-none" : ""}`}
        >
          <input {...getInputProps()} />

          {isProcessing ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="h-10 w-10 text-primary animate-spin" />
              <p className="text-sm font-mono text-foreground font-semibold">{progressText}</p>
              <p className="text-xs font-mono text-muted-foreground">Processing 10 years of streaming logs...</p>
            </div>
          ) : (
            <>
              <div className="p-4 rounded-full bg-white/5 border border-white/10 text-primary">
                {isDragActive ? <Upload className="h-8 w-8 animate-bounce" /> : <FileArchive className="h-8 w-8" />}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-mono font-bold text-foreground">
                  {isDragActive ? "Drop the ZIP file here..." : "Drag & Drop my_spotify_data.zip"}
                </p>
                <p className="text-xs font-mono text-muted-foreground">or click to browse from your computer</p>
              </div>
              <div className="text-[10px] font-mono text-muted-foreground/60 border border-white/5 bg-black/20 px-3 py-1.5 rounded-md">
                Supports all files: Streaming_History_Audio_2016 - 2026
              </div>
            </>
          )}
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-mono flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}


