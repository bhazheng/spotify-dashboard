"use client";

import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import JSZip from "jszip";
import { Upload, FileArchive, Loader2, Database, AlertCircle, Info, ExternalLink } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { motion, AnimatePresence } from "motion/react";

import { getVaultDB, ingestHistoryChunk, clearVaultDB } from "@/lib/vault-db";

export interface VaultStats {
  totalPlays: number;
  totalMsPlayed: number;
  firstPlayDate: string;
  lastPlayDate: string;
  topArtists: Array<{ name: string; plays: number; ms: number }>;
  topTracks: Array<{ name: string; artist: string; plays: number; ms: number; uri?: string }>;
  isDataInDatabase: boolean;
}

export function VaultUploader({ onDataParsed }: { onDataParsed: (stats: VaultStats) => void }) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const processZip = async (file: File) => {
    setIsProcessing(true);
    setError(null);
    setProgressText("Reading ZIP archive...");

    try {
      const zip = new JSZip();
      const contents = await zip.loadAsync(file);

      // Cari semua file JSON yang berakhiran Streaming_History_Audio_*.json
      const historyFiles = Object.values(contents.files).filter(
        (f) => !f.dir && f.name.includes("Streaming_History_Audio_") && f.name.endsWith(".json")
      );

      if (historyFiles.length === 0) {
        throw new Error("No Streaming History Audio JSON files found. Are you sure this is the 'Extended Streaming History' zip from Spotify?");
      }

      setProgressText(`Found ${historyFiles.length} history chunks. Parsing data...`);

      setProgressText("Clearing old vault database...");
      await clearVaultDB();

      let totalPlays = 0;
      let totalMsPlayed = 0;
      let minDate = new Date("2099-01-01").getTime();
      let maxDate = new Date("1970-01-01").getTime();

      const artistMap: Record<string, { plays: number; ms: number }> = {};
      const trackMap: Record<string, { artist: string; plays: number; ms: number; uri?: string }> = {};

      for (let i = 0; i < historyFiles.length; i++) {
        setProgressText(`Parsing and saving chunk ${i + 1} of ${historyFiles.length} to IndexedDB...`);
        const jsonString = await historyFiles[i].async("string");
        const chunkData = JSON.parse(jsonString);

        // Save chunk securely to local IndexedDB (sharding)
        await ingestHistoryChunk(chunkData);

        // Calculate top-level stats for the UI
        chunkData.forEach((item: any) => {
          if (!item.ts || !item.master_metadata_album_artist_name || !item.master_metadata_track_name) return;
          // Filter minimum 30 seconds play to count as a "real" play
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
          // Capture URI if it was missing initially (some records might not have it)
          if (!trackMap[trackKey].uri && item.spotify_track_uri) {
            trackMap[trackKey].uri = item.spotify_track_uri;
          }
        });
      }

      setProgressText("Aggregating statistics...");

      const topArtists = Object.entries(artistMap)
        .map(([name, stats]) => ({ name, ...stats }))
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 100);

      const topTracks = Object.entries(trackMap)
        .map(([key, stats]) => ({ name: key.split("::")[0], ...stats }))
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 100);

      const stats: VaultStats = {
        totalPlays,
        totalMsPlayed,
        firstPlayDate: minDate === new Date("2099-01-01").getTime() ? "Unknown" : new Date(minDate).toISOString(),
        lastPlayDate: maxDate === new Date("1970-01-01").getTime() ? "Unknown" : new Date(maxDate).toISOString(),
        topArtists,
        topTracks,
        isDataInDatabase: true, // Signal to other components to read from IDB
      };

      setIsProcessing(false);
      onDataParsed(stats);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to process the ZIP file.");
      setIsProcessing(false);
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
  });

  return (
    <Card className="shadow-none border-none bg-transparent">
      <CardHeader className="p-0 pb-3 border-b border-border/20">
        <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
          <Database className="h-4 w-4" />
          <span>Local Data Vault</span>
        </CardTitle>
        <CardDescription className="text-[11px] font-mono">
          Upload your "my_spotify_data.zip" (Extended Streaming History) to unlock lifetime analytics.
          Data is processed 100% locally in your browser.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0 pt-4 space-y-4">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 p-3 border border-destructive/50 bg-destructive/10 text-destructive text-xs font-mono rounded flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          {isProcessing ? (
            <motion.div
              key="processing"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex flex-col items-center justify-center p-12 border border-border/20 liquid-glass rounded-lg text-center gap-4"
            >
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Loader2 className="h-6 w-6 text-primary animate-spin" />
              </div>
              <div className="space-y-1">
                <h3 className="font-mono text-sm font-semibold text-primary">Decyphering Vault Data</h3>
                <p className="text-xs font-mono text-muted-foreground">{progressText}</p>
              </div>
            </motion.div>
          ) : (
            <div
              key="dropzone"
              {...getRootProps()}
              className={`flex flex-col items-center justify-center p-10 sm:p-16 border-2 border-dashed rounded-lg cursor-pointer transition-all ${
                isDragActive ? "border-primary bg-primary/5" : "border-border/40 hover:border-primary/50 hover:bg-muted/10"
              }`}
            >
              <input {...getInputProps()} />
              <div className={`h-14 w-14 rounded-full flex items-center justify-center mb-4 transition-colors ${isDragActive ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>
                {isDragActive ? <Upload className="h-6 w-6" /> : <FileArchive className="h-6 w-6" />}
              </div>
              <h3 className="font-mono text-sm font-semibold text-foreground mb-1 text-center">
                {isDragActive ? "Drop the ZIP file here..." : "Drag & Drop my_spotify_data.zip"}
              </h3>
              <p className="text-[10px] sm:text-xs font-mono text-muted-foreground text-center max-w-xs">
                Or click to browse files. Ensure it's the "Extended Streaming History" zip containing JSON files.
              </p>
            </div>
          )}
        </AnimatePresence>

        {/* Tutorial: How to get data */}
        {!isProcessing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="p-4 sm:p-5 rounded-lg border border-white/10 bg-black/10 flex flex-col gap-3"
          >
            <h4 className="text-xs font-mono font-bold text-foreground flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-secondary" />
              How to get your Spotify Data (ZIP)
            </h4>
            <ol className="list-decimal list-inside text-[10px] sm:text-[11px] font-mono text-muted-foreground space-y-1.5 ml-1 marker:text-secondary/70">
              <li>
                Go to your <a href="https://www.spotify.com/id-id/account/privacy/" target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-0.5">Spotify Account Privacy <ExternalLink className="h-2.5 w-2.5" /></a> settings.
              </li>
              <li>Scroll down to <strong>"Download your data"</strong> section.</li>
              <li>Select <strong>"Extended streaming history"</strong> (do not choose Account data) and click "Request Data".</li>
              <li>Check your email inbox and click "Confirm" to verify the request.</li>
              <li>Wait for Spotify to process it (usually takes a few days). They will email you a link to download the <code>.zip</code> file.</li>
            </ol>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}
