"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Disc3, ExternalLink, Loader2, Play, Pause } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTopTracks } from "@/lib/api-hooks";
import { useAudioPreview } from "@/lib/audio-preview-context";
import { motion, AnimatePresence } from "motion/react";

interface TopTracksProps {
  isDemo?: boolean;
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export function TopTracks({ isDemo }: TopTracksProps) {
  const [timeRange, setTimeRange] = useState<"short_term" | "medium_term" | "long_term">("medium_term");
  const { data: tracks = [], isLoading } = useTopTracks(timeRange, isDemo);
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  return (
    <Card className="border-border/80 bg-card shadow-sm">
      <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-primary" />
              <span>Top Tracks</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono">
              Most frequently played tracks (Click art to preview audio)
            </CardDescription>
          </div>

          <Tabs
            value={timeRange}
            onValueChange={(val) => setTimeRange(val as any)}
            className="w-full sm:w-auto"
          >
            <TabsList className="grid grid-cols-3 bg-muted/60 h-7 p-0.5 font-mono text-[10px]">
              <TabsTrigger value="short_term" className="text-[10px] px-2 py-0.5">
                4 Weeks
              </TabsTrigger>
              <TabsTrigger value="medium_term" className="text-[10px] px-2 py-0.5">
                6 Months
              </TabsTrigger>
              <TabsTrigger value="long_term" className="text-[10px] px-2 py-0.5">
                All Time
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={timeRange}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {tracks.slice(0, 10).map((track, idx) => {
              const isThisPlaying = isPlaying && playingTrackId === track.id;

              return (
                <motion.div
                  key={track.id || idx}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25, delay: idx * 0.02 }}
                  className={`flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border transition-all duration-200 group relative ${
                    isThisPlaying ? "border-primary bg-primary/5 shadow-sm" : "border-border/80 hover:border-primary/40"
                  }`}
                >
                  <div className="w-4 text-center font-mono text-[10px] font-bold text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                    {idx + 1}
                  </div>

                  {/* Album art with interactive Play Preview overlay */}
                  <div
                    className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-md overflow-hidden shrink-0 border border-border bg-muted/80 cursor-pointer"
                    onClick={() => toggleTrack(track.id, (track as any).preview_url)}
                  >
                    <img
                      src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                      alt={track.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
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

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h4
                        className={`font-semibold text-xs truncate transition-colors leading-tight cursor-pointer ${
                          isThisPlaying ? "text-primary font-bold" : "group-hover:text-primary"
                        }`}
                        onClick={() => toggleTrack(track.id, (track as any).preview_url)}
                      >
                        {track.name}
                      </h4>
                      <Tooltip>
                        <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5" onClick={() => window.open(track.external_urls?.spotify || "#", "_blank")}>
                          <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                        </TooltipTrigger>
                        <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                          Play on Spotify
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <p className="text-[10px] text-muted-foreground truncate font-mono">
                        {track.artists?.map((a) => a.name).join(", ")}
                      </p>
                      <span className="text-[9px] font-mono text-muted-foreground/80 shrink-0">
                        {formatDuration(track.duration_ms || 0)}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
