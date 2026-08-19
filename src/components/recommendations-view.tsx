"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Compass, ExternalLink, Loader2, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRecommendations, useTopTracks } from "@/lib/api-hooks";
import { useAudioPreview } from "@/lib/audio-preview-context";
import { motion } from "motion/react";

interface RecommendationsViewProps {
  isDemo?: boolean;
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  return `${min}:${sec < 10 ? "0" : ""}${sec}`;
}

export function RecommendationsView({ isDemo }: RecommendationsViewProps) {
  const { data: topTracks = [] } = useTopTracks("short_term", isDemo);
  const seedIds = topTracks.slice(0, 5).map((t) => t.id).filter(Boolean);

  const { data: recommendationsData, isLoading } = useRecommendations(seedIds, isDemo);
  const recommendedTracks = recommendationsData?.tracks || [];
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
      <CardHeader className="p-0 pb-3 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Compass className="h-4 w-4 text-accent" />
              <span>Smart Recommendations</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Algorithmic track discovery seeded by your current rotation (Max catalog depth)
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
              {recommendedTracks.length} tracks
            </Badge>
            <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
              /v1/recommendations
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-3">
        <div className="max-h-[360px] overflow-y-auto pr-1 gruvbox-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
            {recommendedTracks.map((track, idx: number) => {
              const isThisPlaying = isPlaying && playingTrackId === track.id;
              const previewUrl = (track as { preview_url?: string | null })?.preview_url || undefined;
              const albumArt =
                track.album?.images?.[0]?.url ||
                "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300";

              return (
                <motion.div
                  key={track.id || idx}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, delay: idx * 0.015 }}
                  className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all liquid-glass-row group ${
                    isThisPlaying
                      ? "bg-accent/15 border-accent/40"
                      : "border-white/5 hover:border-accent/30"
                  }`}
                >
                  <div
                    className="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-muted cursor-pointer shadow-sm"
                    onClick={() => toggleTrack(track.id, previewUrl)}
                  >
                    <img
                      src={albumArt}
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
                          <span className="w-0.5 bg-accent animate-eq-1" />
                          <span className="w-0.5 bg-accent animate-eq-2" />
                        </div>
                      ) : (
                        <Play className="h-3 w-3 text-white fill-white ml-0.5" />
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h5
                        className={`font-semibold font-mono text-xs truncate transition-colors leading-tight cursor-pointer ${
                          isThisPlaying ? "text-accent font-bold" : "text-foreground group-hover:text-accent"
                        }`}
                        onClick={() => toggleTrack(track.id, previewUrl)}
                      >
                        {track.name}
                      </h5>
                      <Tooltip>
                        <TooltipTrigger
                          className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5"
                          onClick={() => window.open(track.external_urls?.spotify || "#", "_blank")}
                        >
                          <ExternalLink className="h-3 w-3" />
                        </TooltipTrigger>
                        <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                          Open on Spotify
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
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
