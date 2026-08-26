"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import { useSession } from "next-auth/react";
import JSZip from "jszip";
import {
  Upload,
  FileArchive,
  Loader2,
  Database,
  AlertCircle,
  Cloud,
  HardDrive,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  CheckCircle2,
  Mail,
  FileText,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "motion/react";

import { getVaultDB, ingestHistoryChunk, clearVaultDB, getGlobalTrackMap, invalidateTrackCache, getVaultInitialData, getStatsByDateRange } from "@/lib/vault-db";
import { checkCloudHealth, batchIngestToCloudD1, backupZipToCloudR2 } from "@/lib/cloud-vault";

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
  const { data: session } = useSession();
  const userId = (session?.user as any)?.id || session?.user?.email || "default-user";
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isCloudAvailable, setIsCloudAvailable] = useState<boolean | null>(null);
  const [syncToCloud, setSyncToCloud] = useState(true);
  const [showTutorial, setShowTutorial] = useState(false);

  // Check if Cloudflare Worker local or remote is reachable on mount
  useEffect(() => {
    let isMounted = true;
    checkCloudHealth().then((available: boolean) => {
      if (isMounted) setIsCloudAvailable(available);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const processZip = async (file: File) => {
    setIsProcessing(true);
    setError(null);
    setProgressText("Reading ZIP archive in browser memory...");

    try {
      const zip = new JSZip();
      const zipContent = await zip.loadAsync(file);

      // Find all Streaming_History_Audio_*.json or endsong_*.json files
      const historyFiles: JSZip.JSZipObject[] = [];
      zipContent.forEach((relativePath, zipEntry) => {
        const isStreamingAudio =
          (relativePath.includes("Streaming_History_Audio_") || relativePath.includes("endsong_")) &&
          relativePath.endsWith(".json");
        if (isStreamingAudio && !zipEntry.dir) {
          historyFiles.push(zipEntry);
        }
      });

      if (historyFiles.length === 0) {
        throw new Error(
          "No Streaming History Audio JSON files found. Are you sure this is the 'Extended Streaming History' zip from Spotify?"
        );
      }

      setProgressText(`Found ${historyFiles.length} history chunks. Clearing local database & cache...`);
      invalidateTrackCache();
      await clearVaultDB();

      // Step 1: Backup Raw ZIP archive directly to Cloudflare R2 Bucket (User-Partitioned)
      if (syncToCloud && isCloudAvailable) {
        setProgressText("Uploading raw ZIP backup to Cloudflare R2 Object Storage...");
        try {
          await backupZipToCloudR2(file, userId);
        } catch (r2Err) {
          console.warn("R2 backup upload warning:", r2Err);
        }
      }

      // Step 2: Ingest directly into local IndexedDB and Cloudflare D1
      for (let i = 0; i < historyFiles.length; i++) {
        setProgressText(`Writing chunk ${i + 1} of ${historyFiles.length} directly to Database...`);
        const jsonString = await historyFiles[i].async("string");
        const chunkData = JSON.parse(jsonString);

        // A: Local IndexedDB (Instant offline storage)
        await ingestHistoryChunk(chunkData);

        // B: Cloudflare D1 SQL (Safe sub-batches of 50 per user)
        if (syncToCloud && isCloudAvailable) {
          setProgressText(`Syncing chunk ${i + 1}/${historyFiles.length} to Cloudflare D1 SQL...`);
          try {
            await batchIngestToCloudD1(chunkData, userId);
          } catch (d1Err) {
            console.warn("D1 batch ingest error:", d1Err);
          }
        }
      }

      // Step 3: Warm up memory cache & compute initial stats in 1 native pass
      setProgressText("Warming up memory cache for ultra-fast query execution...");
      await getGlobalTrackMap();

      setProgressText("Aggregating statistics...");
      const initial = await getVaultInitialData();

      if (initial) {
        onDataParsed(initial.defaultStats);
      } else {
        const fallbackStats = await getStatsByDateRange(0, Date.now(), "ms");
        onDataParsed({
          ...fallbackStats,
          isDataInDatabase: true,
          storageTarget: isCloudAvailable ? "hybrid" : "indexeddb",
        });
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to process zip file. Make sure it contains valid JSON streaming history files.");
    } finally {
      setIsProcessing(false);
      setProgressText("");
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      processZip(acceptedFiles[0]);
    }
  }, []);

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
    <div className="max-w-2xl mx-auto space-y-4">
      <Card className="liquid-glass border-none overflow-hidden shadow-2xl">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-2">
            <Database className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-xl sm:text-2xl font-mono text-primary">
            Import Extended Streaming History
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm font-mono text-muted-foreground">
            Drop your official <span className="text-foreground font-bold">my_spotify_data.zip</span> to unlock lifetime ML analysis.
          </CardDescription>

          {/* Cloudflare D1/R2 Local Status Banner */}
          <div className="pt-2 flex items-center justify-center gap-2 text-[10px] font-mono">
            {isCloudAvailable === true ? (
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary flex items-center gap-1">
                <Cloud className="h-3 w-3" /> Cloudflare D1 (SQL) + R2 Connected
              </Badge>
            ) : isCloudAvailable === false ? (
              <Badge className="bg-white/10 text-muted-foreground border border-white/10 flex items-center gap-1">
                <HardDrive className="h-3 w-3" /> Local IndexedDB Mode Active
              </Badge>
            ) : (
              <Badge className="bg-white/5 text-muted-foreground border border-white/10 animate-pulse">
                Checking Edge Services...
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-4">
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
                  Supports: Streaming_History_Audio_2016 - 2026 (.json / .zip)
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
                className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-mono flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      {/* Interactive Step-by-Step Guide Card */}
      <Card className="liquid-glass border-none overflow-hidden shadow-lg">
        <div
          onClick={() => setShowTutorial(!showTutorial)}
          className="p-4 flex items-center justify-between cursor-pointer hover:bg-white/5 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-4 w-4 text-primary" />
            <span className="text-xs sm:text-sm font-mono font-bold text-foreground">
              Don't have your Spotify Data ZIP yet? (How to download)
            </span>
          </div>
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground">
            {showTutorial ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>

        <AnimatePresence>
          {showTutorial && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="border-t border-white/5 p-4 sm:p-6 space-y-4 bg-black/20 font-mono text-xs"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center shrink-0 text-xs">
                    1
                  </span>
                  <div>
                    <strong className="text-foreground block">Open Spotify Privacy Page</strong>
                    <span className="text-muted-foreground text-[11px] block mt-0.5">
                      Log in to your Spotify Account and open the Privacy &amp; Data Request settings.
                    </span>
                    <a
                      href="https://www.spotify.com/account/privacy/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary px-2.5 py-1 rounded-md mt-2 text-[10px] hover:bg-primary/90 transition-all"
                    >
                      <span>Open Spotify Privacy Settings</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center shrink-0 text-xs">
                    2
                  </span>
                  <div>
                    <strong className="text-foreground block">Select "Extended streaming history"</strong>
                    <span className="text-muted-foreground text-[11px] block mt-0.5">
                      Scroll down to <strong>"Download your data"</strong>. Check the box for <strong>"Extended streaming history"</strong> (contains complete timestamped audio logs from year 1 to today).
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center shrink-0 text-xs">
                    3
                  </span>
                  <div>
                    <strong className="text-foreground block">Submit Data Request</strong>
                    <span className="text-muted-foreground text-[11px] block mt-0.5">
                      Click <strong>"Request data"</strong>. Spotify will verify your email. Confirm the verification email.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center shrink-0 text-xs">
                    4
                  </span>
                  <div>
                    <strong className="text-foreground block">Receive &amp; Download ZIP File</strong>
                    <span className="text-muted-foreground text-[11px] block mt-0.5">
                      Within a few days, Spotify will send a download link to your email. Download the <strong>my_spotify_data.zip</strong> file.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-primary text-primary-foreground font-bold flex items-center justify-center shrink-0 text-xs">
                    5
                  </span>
                  <div>
                    <strong className="text-foreground block">Drop ZIP into Vault</strong>
                    <span className="text-muted-foreground text-[11px] block mt-0.5">
                      Drag and drop the downloaded ZIP file directly into the upload area above to instantly generate your analytics and ML models!
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </div>
  );
}
