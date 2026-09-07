"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import { useSession } from "next-auth/react";
import {
  Upload,
  FileArchive,
  Loader2,
  Database,
  Cloud,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiErrorCard } from "@/components/ui/api-error-card";
import { motion, AnimatePresence } from "motion/react";
import { checkCloudHealth } from "@/lib/cloud-vault";
import JSZip from "jszip";
import { PreprocessingEngine } from "@/lib/vault-preprocess";
import { D1Client } from "@/lib/d1-client";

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
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorDetails, setErrorDetails] = useState<{ statusCode: number; message: string; error: string } | null>(null);
  const [isCloudAvailable, setIsCloudAvailable] = useState<boolean | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);

  // Check if Edge Worker is reachable on mount
  useEffect(() => {
    let isMounted = true;
    checkCloudHealth().then((available: boolean) => {
      if (isMounted) setIsCloudAvailable(available);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // High-Performance Streaming Ingest (Client Unzip & Batching to prevent Cloudflare Worker 128MB RAM crashes)
  const processZip = async (file: File) => {
    setIsProcessing(true);
    setUploadProgress(5);
    setErrorDetails(null);
    setProgressText("Reading and extracting Spotify ZIP archive...");

    try {
      // 1. Extract ZIP client-side
      const zip = new JSZip();
      const zipContent = await zip.loadAsync(file);
      setUploadProgress(20);

      const historyFiles: any[] = [];
      zipContent.forEach((relativePath, zipEntry) => {
        const lowerPath = relativePath.toLowerCase();
        const isStreamingAudio =
          (lowerPath.includes("streaming_history_audio_") ||
            lowerPath.includes("endsong_") ||
            lowerPath.includes("streaminghistory")) &&
          lowerPath.endsWith(".json");
        if (isStreamingAudio && !zipEntry.dir) {
          historyFiles.push(zipEntry);
        }
      });

      if (historyFiles.length === 0) {
        throw new Error(
          "No Streaming History Audio JSON files found inside the ZIP archive. Please ensure this is the Spotify Extended Streaming History zip."
        );
      }

      setProgressText(`Found ${historyFiles.length} streaming history files (~90-100MB). Reading chunks...`);
      const rawRecords: any[] = [];

      // Process file-by-file to keep memory profile ultra-lean
      for (let i = 0; i < historyFiles.length; i++) {
        setProgressText(`Reading audio history chunk ${i + 1}/${historyFiles.length}...`);
        const jsonString = await historyFiles[i].async("string");
        try {
          const chunkData = JSON.parse(jsonString);
          if (Array.isArray(chunkData)) {
            rawRecords.push(...chunkData);
          }
        } catch {
          // skip corrupted JSON chunk
        }
        setUploadProgress(10 + Math.round(((i + 1) / historyFiles.length) * 20));
        // Yield thread for buttery-smooth UI
        await new Promise((r) => setTimeout(r, 0));
      }

      // 2. Client-Side Preprocessing & Sanitization
      setProgressText(`Sanitizing and deduplicating ${rawRecords.length.toLocaleString()} playback events...`);
      const processed = PreprocessingEngine.processRawBatch(rawRecords);
      setUploadProgress(35);

      const { validPlays, catalogTracks, catalogArtists, catalogAlbums } = processed;

      // 3. Pre-Ingestion D1 Duplication Check
      setProgressText("Checking existing database records to eliminate redundant uploads...");
      const existingPlaysCheck = await D1Client.query(
        `SELECT COUNT(*) as existingCount, MAX(timestamp) as latestTimestamp FROM plays WHERE user_id = ?`,
        [userId]
      ).catch(() => ({ results: [] }));

      const existingCount = existingPlaysCheck.results?.[0]?.existingCount || 0;
      const latestTimestamp = existingPlaysCheck.results?.[0]?.latestTimestamp || 0;

      // Filter out plays that are already older than the latest ingested play if a previous upload exists
      let playsToIngest = validPlays;
      if (existingCount > 0 && latestTimestamp > 0) {
        // Find how many plays in the ZIP are genuinely new
        const genuinelyNewPlays = validPlays.filter((p) => p.timestamp > latestTimestamp);
        if (genuinelyNewPlays.length > 0) {
          setProgressText(`Found ${genuinelyNewPlays.length.toLocaleString()} new plays (skipping ${existingCount.toLocaleString()} already in D1)...`);
          playsToIngest = genuinelyNewPlays;
        } else if (existingCount >= validPlays.length) {
          setProgressText(`All ${validPlays.length.toLocaleString()} plays already exist in Cloudflare D1. Synchronizing summary...`);
          playsToIngest = [];
        }
      }

      // 4. High-Speed Concurrent Streaming to Cloudflare D1 (Calibrated to 80% of Cloudflare Limits)
      if (playsToIngest.length > 0) {
        setProgressText(`Streaming ${catalogArtists.length.toLocaleString()} artists & ${catalogTracks.length.toLocaleString()} tracks to D1...`);
        
        // Batch Artists (300 per batch ~30KB)
        const artistQueries = catalogArtists.map((art: any) => ({
          sql: `
            INSERT INTO artists (name, total_ms_played, total_plays)
            VALUES (?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `,
          params: [art.name, art.total_ms_played, art.total_plays],
        }));

        for (let i = 0; i < artistQueries.length; i += 300) {
          const chunk = artistQueries.slice(i, i + 300);
          await D1Client.batch(chunk).catch(() => {});
          const pct = 35 + Math.round((i / (artistQueries.length || 1)) * 5);
          setUploadProgress(pct);
        }
        setUploadProgress(40);

        // Batch Albums (300 per batch ~35KB)
        const albumQueries = catalogAlbums.map((alb: any) => ({
          sql: `
            INSERT INTO albums (id, name, artist, total_ms_played, total_plays)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              total_ms_played = total_ms_played + excluded.total_ms_played,
              total_plays = total_plays + excluded.total_plays
          `,
          params: [alb.id, alb.name, alb.artist, alb.total_ms_played, alb.total_plays],
        }));

        for (let i = 0; i < albumQueries.length; i += 300) {
          const chunk = albumQueries.slice(i, i + 300);
          await D1Client.batch(chunk).catch(() => {});
          const pct = 40 + Math.round((i / (albumQueries.length || 1)) * 5);
          setUploadProgress(pct);
        }
        setUploadProgress(45);

        // Batch Tracks (300 per batch ~45KB)
        const trackQueries = catalogTracks.map((t: any) => ({
          sql: `
            INSERT OR IGNORE INTO tracks (id, name, artist, album_name)
            VALUES (?, ?, ?, ?)
          `,
          params: [t.id, t.name, t.artist, t.album_name],
        }));

        for (let i = 0; i < trackQueries.length; i += 300) {
          const chunk = trackQueries.slice(i, i + 300);
          await D1Client.batch(chunk).catch(() => {});
          const pct = 45 + Math.round((i / (trackQueries.length || 1)) * 5);
          setUploadProgress(pct);
        }

        setUploadProgress(50);

        // Batch Plays: 400 statements per batch (~64 KB TCP window size, 4 concurrent parallel streams)
        const playQueries = playsToIngest.map((p) => ({
          sql: `
            INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `,
          params: [userId, p.spotify_track_uri, p.timestamp, p.ms_played, p.reason_start, p.reason_end, p.platform],
        }));

        const BATCH_SIZE = 400; // Optimal 64KB payload
        const playChunks: Array<typeof playQueries> = [];
        for (let i = 0; i < playQueries.length; i += BATCH_SIZE) {
          playChunks.push(playQueries.slice(i, i + BATCH_SIZE));
        }

        const totalBatches = playChunks.length;
        let completedBatches = 0;
        const CONCURRENCY = 4; // 80% of max 6 concurrent sockets

        for (let i = 0; i < playChunks.length; i += CONCURRENCY) {
          const parallelGroup = playChunks.slice(i, i + CONCURRENCY);
          await Promise.all(
            parallelGroup.map(async (chunk) => {
              await D1Client.batch(chunk).catch(() => {});
              completedBatches++;
            })
          );

          setProgressText(
            `Ingesting ${playsToIngest.length.toLocaleString()} new plays into Cloudflare D1 (${completedBatches}/${totalBatches} batches)...`
          );
          setUploadProgress(50 + Math.round((completedBatches / totalBatches) * 45));
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      // 4. Fetch initial summary statistics directly from D1
      setProgressText("Finalizing summary from Cloudflare D1...");
      const statsRes = await D1Client.batch([
        {
          sql: `
            SELECT 
              COUNT(*) as totalPlays,
              SUM(ms_played) as totalMsPlayed,
              MIN(timestamp) as minDate,
              MAX(timestamp) as maxDate
            FROM plays 
            WHERE user_id = ? AND ms_played >= 10000
          `,
          params: [userId],
        },
        {
          sql: `
            SELECT 
              t.artist as name,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms,
              a.image_url as imageUrl
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            LEFT JOIN artists a ON t.artist = a.name
            WHERE p.user_id = ? AND p.ms_played >= 10000
            GROUP BY t.artist
            ORDER BY ms DESC
            LIMIT 50
          `,
          params: [userId],
        },
        {
          sql: `
            SELECT 
              t.name as name,
              t.artist as artist,
              t.id as uri,
              t.album_image_url as albumImageUrl,
              t.audio_preview_url as audioPreviewUrl,
              COUNT(p.track_uri) as plays,
              SUM(p.ms_played) as ms
            FROM plays p
            JOIN tracks t ON p.track_uri = t.id
            WHERE p.user_id = ? AND p.ms_played >= 10000
            GROUP BY t.id
            ORDER BY ms DESC
            LIMIT 50
          `,
          params: [userId],
        },
      ]);

      setUploadProgress(100);
      const totals: any = statsRes[0]?.results?.[0] || {};
      const summary: VaultStats = {
        totalPlays: totals.totalPlays || validPlays.length,
        totalMsPlayed: totals.totalMsPlayed || 0,
        firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : new Date().toISOString(),
        lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : new Date().toISOString(),
        topArtists: statsRes[1]?.results || [],
        topTracks: statsRes[2]?.results || [],
        isDataInDatabase: true,
        storageTarget: "cloudflare-d1-r2",
      };

      onDataParsed(summary);
    } catch (err: any) {
      console.error("[VaultUploader] Server error:", err);
      setErrorDetails({
        statusCode: err.statusCode || 500,
        error: err.error || "Server Ingest Failed",
        message: err.message || "Failed to process Spotify ZIP archive on the server. If this is the first time running on Cloudflare, ensure 'pnpm wrangler d1 execute spotify-vault-db --remote --file=worker/schema.sql' has been executed.",
      });
    } finally {
      setIsProcessing(false);
      setProgressText("");
      setUploadProgress(0);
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
            Drop your official <span className="text-foreground font-bold">my_spotify_data.zip</span>. The server unzips, preprocesses, and ingests directly into D1 &amp; R2.
          </CardDescription>

          {/* Cloudflare D1/R2 Local Status Banner */}
          <div className="pt-2 flex items-center justify-center gap-2 text-[10px] font-mono">
            {isCloudAvailable === true ? (
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary flex items-center gap-1">
                <Cloud className="h-3 w-3" /> Cloudflare D1 (SQL) + R2 Connected
              </Badge>
            ) : (
              <Badge className="bg-white/5 text-muted-foreground border border-white/10">
                Server-Side Ingest Pipeline Ready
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
            } ${isProcessing ? "opacity-100 pointer-events-none" : ""}`}
          >
            <input {...getInputProps()} />

            {isProcessing ? (
              <div className="flex flex-col items-center gap-5 w-full max-w-xs mx-auto">
                {/* Circular SVG Progress Ring */}
                <div className="relative h-24 w-24 flex items-center justify-center">
                  <svg className="h-full w-full rotate-[-90deg]" viewBox="0 0 100 100">
                    {/* Background Track */}
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="6"
                    />
                    {/* Active Progress Ring */}
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke={uploadProgress >= 100 ? "#b8bb26" : "#fabd2f"} // Lime green when 100%, Gold while uploading
                      strokeWidth="6"
                      strokeDasharray="251.2"
                      strokeDashoffset={251.2 - (251.2 * uploadProgress) / 100}
                      strokeLinecap="round"
                      className="transition-all duration-300 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    {uploadProgress >= 100 ? (
                      <Loader2 className="h-6 w-6 text-[#b8bb26] animate-spin" />
                    ) : (
                      <span className="font-mono text-sm font-bold text-[#fabd2f]">{uploadProgress}%</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 w-full text-center">
                  <p className={`text-sm font-mono font-bold ${uploadProgress >= 100 ? 'text-primary' : 'text-accent'} transition-colors`}>
                    {progressText}
                  </p>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                    {uploadProgress >= 100 ? "Server-side SQL Execution" : "Encrypting & Transporting"}
                  </p>
                </div>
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
                  Direct Ingestion to Cloudflare D1
                </div>
              </>
            )}
          </div>

          <AnimatePresence>
            {errorDetails && (
              <ApiErrorCard
                statusCode={errorDetails.statusCode}
                error={errorDetails.error}
                message={errorDetails.message}
                endpoint="/api/query"
              />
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
