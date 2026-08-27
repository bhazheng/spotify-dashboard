"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Disc3, ExternalLink, Loader2, Play } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTopTracks } from "@/lib/api-hooks";
import { useAudioPreview } from "@/lib/audio-preview-context";
import { ApiErrorCard } from "@/components/ui/api-error-card";
import { motion, AnimatePresence } from "motion/react";

type TimeRange = "short_term" | "medium_term" | "long_term";

const TIME_RANGES: { id: TimeRange; label: string }[] = [
  { id: "short_term", label: "4 Weeks" },
  { id: "medium_term", label: "6 Months" },
  { id: "long_term", label: "All Time" },
];

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  return `${min}:${sec < 10 ? "0" : ""}${sec}`;
}

export function TopTracks() {
  const [timeRange, setTimeRange] = useState<TimeRange>("medium_term");
  const { data: tracks = [], isLoading, error, refetch } = useTopTracks(timeRange, 50);
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden p-3 sm:px-3.5 sm:py-3 md:px-4 md:py-3">
      <CardHeader className="p-0 pb-2.5 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Disc3 className="h-4 w-4 text-primary" />
              <span>Top Tracks</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Most frequently played tracks (Click art to preview audio)
            </CardDescription>
          </div>

          {/* Liquid Acrylic Time Range Switcher */}
          <div className="flex items-center p-1 bg-white/5 border border-white/10 rounded-xl w-full sm:w-auto justify-between sm:justify-start">
            {TIME_RANGES.map((t) => {
              const active = timeRange === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTimeRange(t.id)}
                  className={`relative flex-1 sm:flex-initial text-center px-2.5 sm:px-3 py-1 text-[10px] font-mono rounded-lg transition-all ${
                    active 
                      ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" 
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent"
                  }`}
                >
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-3">
        {error ? (
          <ApiErrorCard
            statusCode={(error as any)?.statusCode || 500}
            error={(error as any)?.details?.error || "Top Tracks Fetch Failed"}
            message={(error as any)?.details?.message || error.message}
            endpoint={`/api/spotify/top-tracks?time_range=${timeRange}&limit=50`}
            onRetry={() => refetch()}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
              <span className="w-4 text-center">#</span>
              <span className="flex-1 min-w-0">Track &amp; Artist</span>
              <span className="w-12 text-right shrink-0">Time</span>
            </div>

            <div className="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
              {!isLoading && tracks.length === 0 && (
                <div className="py-12 text-center text-xs font-mono text-muted-foreground">
                  No top tracks recorded for this timeframe.
                </div>
              )}
              {tracks.map((track, idx) => {
                const isThisPlaying = isPlaying && playingTrackId === track.id;
                const previewUrl = track.preview_url || undefined;
                const coverUrl =
                  track.album?.images?.[0]?.url ||
                  "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300";

                return (
                  <motion.div
                    key={track.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: idx * 0.015 }}
                    className={`flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group ${
                      isThisPlaying ? "bg-primary/15 border border-primary/40" : ""
                    }`}
                  >
                    <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                      {idx + 1}
                    </div>

                    <div
                      className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm cursor-pointer"
                      onClick={() => toggleTrack(track.id, previewUrl)}
                    >
                      <img
                        src={coverUrl}
                        alt={track.name}
                        className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                      />
                      <div
                        className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                          isThisPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        {isThisPlaying ? (
                          <div className="flex items-end gap-0.5 h-3">
                            <span className="w-0.5 bg-primary animate-eq-1" />
                            <span className="w-0.5 bg-primary animate-eq-2" />
                            <span className="w-0.5 bg-primary animate-eq-3" />
                          </div>
                        ) : (
                          <Play className="h-3.5 w-3.5 text-white fill-white ml-0.5" />
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                      <div className="flex flex-col min-w-0">
                        <h4
                          className={`font-mono text-xs sm:text-sm font-medium truncate cursor-pointer transition-colors ${
                            isThisPlaying ? "text-primary font-bold" : "text-foreground group-hover:text-primary"
                          }`}
                          onClick={() => toggleTrack(track.id, previewUrl)}
                        >
                          {track.name}
                        </h4>
                        <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                          {track.artists?.map((a) => a.name).join(", ")}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Tooltip>
                          <TooltipTrigger
                            className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                            onClick={() => window.open(track.external_urls?.spotify || "#", "_blank")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </TooltipTrigger>
                          <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                            Play on Spotify
                          </TooltipContent>
                        </Tooltip>
                        <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-12 text-right">
                          {formatDuration(track.duration_ms)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
