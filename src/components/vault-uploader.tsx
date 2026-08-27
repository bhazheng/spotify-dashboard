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

  // 100% Server-Side Ingestion Handler with Real-Time Progress Tracking
  const processZip = async (file: File) => {
    setIsProcessing(true);
    setUploadProgress(0);
    setErrorDetails(null);
    setProgressText("Uploading ZIP archive to Cloudflare Edge...");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("userId", userId);

      // Use XMLHttpRequest for actual upload progress tracking
      const response = await new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/vault/ingest-zip", true);

        // Upload progress event
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percentComplete = Math.round((event.loaded / event.total) * 100);
            setUploadProgress(percentComplete);
            if (percentComplete >= 100) {
              setProgressText("Upload complete. Server is extracting, preprocessing, and ingesting into Cloudflare D1...");
            } else {
              setProgressText(`Uploading ZIP archive... ${percentComplete}%`);
            }
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch (e) {
              reject(new Error("Invalid JSON response from server"));
            }
          } else {
            let errJson: any = {};
            try { errJson = JSON.parse(xhr.responseText); } catch (e) {}
            reject({
              statusCode: xhr.status,
              error: errJson.error || "Server Ingest Failed",
              message: errJson.message || `Server returned HTTP status ${xhr.status}`,
            });
          }
        };

        xhr.onerror = () => reject(new Error("Network Error occurred during upload."));
        xhr.send(formData);
      });

      const summary = response.summary;
      if (summary) {
        onDataParsed(summary);
      }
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
                  Single Multi-Part POST to /api/vault/ingest-zip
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
                endpoint="/api/vault/ingest-zip"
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
