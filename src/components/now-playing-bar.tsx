"use client";

import React, { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Play, Pause, SkipForward, SkipBack, Volume2, Laptop, Smartphone, Speaker, Disc3 } from "lucide-react";
import { usePlaybackState, usePlaybackControls } from "@/lib/api-hooks";

interface NowPlayingBarProps {
  isDemo?: boolean;
}

function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export function NowPlayingBar({ isDemo }: NowPlayingBarProps) {
  const { data: playback } = usePlaybackState(isDemo);
  const { mutate: controlPlayback, isPending } = usePlaybackControls();

  if (!playback || !playback.item) return null;

  const track = playback.item as any;
  const isPlaying = playback.is_playing;
  const progressMs = playback.progress_ms || 0;
  const durationMs = track.duration_ms || 1;
  const progressPercent = Math.min(100, Math.round((progressMs / durationMs) * 100));

  const DeviceIcon =
    playback.device?.type === "Smartphone"
      ? Smartphone
      : playback.device?.type === "Speaker"
      ? Speaker
      : Laptop;

  return (
    <div className="fixed bottom-4 left-0 right-0 z-50 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto pointer-events-none">
      <Card className="border border-border/80 bg-card/90 backdrop-blur-xl shadow-2xl pointer-events-auto rounded-xl">
        <CardContent className="p-3 sm:p-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4">
            {/* Left: Track Info & Album Art */}
            <div className="flex items-center gap-3 w-full md:w-1/3 min-w-0">
              <div className="relative h-12 w-12 rounded-lg overflow-hidden shrink-0 border border-border bg-muted/60 shadow-sm">
                <img
                  src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                  alt={track.name}
                  className={`h-full w-full object-cover ${isPlaying ? "scale-105" : "grayscale-30"} transition-all duration-300`}
                />
                {isPlaying && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <div className="flex items-end gap-0.5 h-3.5">
                      <span className="w-0.5 bg-primary animate-eq-1" />
                      <span className="w-0.5 bg-primary animate-eq-2" />
                      <span className="w-0.5 bg-primary animate-eq-3" />
                      <span className="w-0.5 bg-primary animate-eq-4" />
                    </div>
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs sm:text-sm font-semibold truncate leading-tight">
                    {track.name}
                  </h4>
                  <Badge
                    variant="outline"
                    className={`text-[9px] font-mono px-1.5 py-0 ${
                      isPlaying ? "border-primary/40 bg-primary/10 text-primary" : "border-muted-foreground/30 text-muted-foreground"
                    }`}
                  >
                    {isPlaying ? "LIVE" : "PAUSED"}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground truncate font-mono mt-0.5">
                  {track.artists?.map((a: any) => a.name).join(", ")}
                </p>
              </div>
            </div>

            {/* Middle: Controls & Progress */}
            <div className="flex flex-col items-center gap-1.5 w-full md:w-1/3">
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={isPending || isDemo}
                  onClick={() => controlPlayback({ action: "previous" })}
                  className="text-muted-foreground hover:text-foreground h-7 w-7 rounded-full"
                >
                  <SkipBack className="h-4 w-4" />
                </Button>

                <Button
                  size="icon-sm"
                  disabled={isPending || isDemo}
                  onClick={() => controlPlayback({ action: isPlaying ? "pause" : "play" })}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 h-8 w-8 rounded-full shadow-md transition-transform active:scale-95"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                </Button>

                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={isPending || isDemo}
                  onClick={() => controlPlayback({ action: "next" })}
                  className="text-muted-foreground hover:text-foreground h-7 w-7 rounded-full"
                >
                  <SkipForward className="h-4 w-4" />
                </Button>
              </div>

              <div className="w-full flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
                <span className="w-7 text-right">{formatTime(progressMs)}</span>
                <Progress value={progressPercent} className="h-1 flex-1 bg-muted [&>div]:bg-primary" />
                <span className="w-7">{formatTime(durationMs)}</span>
              </div>
            </div>

            {/* Right: Device & Volume info */}
            <div className="hidden md:flex items-center justify-end gap-3 w-1/3 text-xs font-mono text-muted-foreground">
              {playback.device && (
                <div className="flex items-center gap-1.5 border border-border/70 px-2.5 py-1 rounded-md bg-muted/30">
                  <DeviceIcon className="h-3.5 w-3.5 text-primary" />
                  <span className="truncate max-w-[120px] text-[11px]">{playback.device.name}</span>
                </div>
              )}
              {typeof playback.device?.volume_percent === "number" && (
                <div className="flex items-center gap-1 text-[11px]">
                  <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{playback.device.volume_percent}%</span>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
