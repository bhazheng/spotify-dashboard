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
    <Card className="shadow-none border-none bg-transparent">
      <CardHeader className="p-0 pb-3 border-b border-border/20">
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

      <CardContent className="p-0 pt-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={timeRange}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col"
          >
            <div className="flex items-center gap-2 sm:gap-3 px-1 sm:px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-3 sm:w-4 text-center hidden xs:inline-block">#</span>
              <span className="flex-1 min-w-0">Title</span>
              <span className="w-10 sm:w-12 text-right shrink-0">Time</span>
            </div>
            {tracks.slice(0, 10).map((track, idx) => {
              const isThisPlaying = isPlaying && playingTrackId === track.id;

              return (
                <motion.div
                  key={track.id || idx}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.25, delay: idx * 0.015 }}
                  className={`flex items-center gap-2 sm:gap-3 py-2.5 px-1 sm:px-2 border-b border-border/10 liquid-glass-row group relative ${
                    isThisPlaying ? "bg-primary/5 text-primary" : "hover:bg-muted/10 hover:text-foreground"
                  }`}
                >
                  <div className="w-3 sm:w-4 text-center font-mono text-[10px] sm:text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0 hidden xs:inline-block">
                    {idx + 1}
                  </div>

                  {/* Album art with interactive Play Preview overlay */}
                  <div
                    className="relative h-10 w-10 shrink-0 bg-muted/80 cursor-pointer overflow-hidden rounded-sm"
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
                        <Play className="h-4 w-4 text-white fill-white ml-0.5" />
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 flex items-center justify-between gap-2 sm:gap-4">
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <h4
                          className={`font-mono text-[11px] sm:text-sm truncate transition-colors cursor-pointer ${
                            isThisPlaying ? "text-primary font-bold" : "text-foreground group-hover:text-primary"
                          }`}
                          onClick={() => toggleTrack(track.id, (track as any).preview_url)}
                        >
                          {track.name}
                        </h4>
                      </div>
                      <p className="text-[9px] sm:text-[10px] text-muted-foreground truncate font-mono mt-0.5 group-hover:text-muted-foreground/80">
                        {track.artists?.map((a) => a.name).join(", ")}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-3 shrink-0">
                      <Tooltip>
                        <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-0.5 sm:p-1" onClick={() => window.open(track.external_urls?.spotify || "#", "_blank")}>
                          <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                        </TooltipTrigger>
                        <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                          Play on Spotify
                        </TooltipContent>
                      </Tooltip>
                      <span className="text-[9px] sm:text-xs font-mono text-muted-foreground w-8 sm:w-12 text-right">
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
