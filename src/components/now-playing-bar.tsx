"use client";

import React, { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Play, Pause, SkipForward, SkipBack, Volume2, Radio, Laptop, Smartphone, Speaker } from "lucide-react";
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
    <Card className="border-border bg-card/90 backdrop-blur-md sticky bottom-4 z-40 shadow-2xl border">
      <CardContent className="p-3 sm:p-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Left: Track Info & Album Art */}
          <div className="flex items-center gap-3 w-full md:w-1/3 min-w-0">
            <div className="relative h-12 w-12 rounded overflow-hidden shrink-0 border border-border bg-muted">
              <img
                src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                alt={track.name}
                className="h-full w-full object-cover"
              />
              {isPlaying && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <div className="flex items-end gap-0.5 h-3">
                    <span className="w-0.5 h-full bg-primary animate-pulse" />
                    <span className="w-0.5 h-2/3 bg-primary animate-pulse delay-75" />
                    <span className="w-0.5 h-4/5 bg-primary animate-pulse delay-150" />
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
                  className={`text-[9px] font-mono px-1 py-0 ${
                    isPlaying ? "border-primary text-primary" : "border-muted-foreground text-muted-foreground"
                  }`}
                >
                  {isPlaying ? "LIVE" : "PAUSED"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground truncate font-mono">
                {track.artists?.map((a: any) => a.name).join(", ")}
              </p>
            </div>
          </div>

          {/* Middle: Controls & Progress */}
          <div className="flex flex-col items-center gap-1.5 w-full md:w-1/3">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={isPending || isDemo}
                onClick={() => controlPlayback({ action: "previous" })}
                className="text-muted-foreground hover:text-foreground h-8 w-8"
              >
                <SkipBack className="h-4 w-4" />
              </Button>

              <Button
                size="icon-sm"
                disabled={isPending || isDemo}
                onClick={() => controlPlayback({ action: isPlaying ? "pause" : "play" })}
                className="bg-primary text-primary-foreground hover:bg-primary/90 h-9 w-9 rounded-full"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </Button>

              <Button
                variant="ghost"
                size="icon-sm"
                disabled={isPending || isDemo}
                onClick={() => controlPlayback({ action: "next" })}
                className="text-muted-foreground hover:text-foreground h-8 w-8"
              >
                <SkipForward className="h-4 w-4" />
              </Button>
            </div>

            <div className="w-full flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
              <span className="w-8 text-right">{formatTime(progressMs)}</span>
              <Progress value={progressPercent} className="h-1 flex-1 bg-muted [&>div]:bg-primary" />
              <span className="w-8">{formatTime(durationMs)}</span>
            </div>
          </div>

          {/* Right: Device & Volume info */}
          <div className="hidden md:flex items-center justify-end gap-3 w-1/3 text-xs font-mono text-muted-foreground">
            {playback.device && (
              <div className="flex items-center gap-1.5 border border-border/80 px-2.5 py-1 rounded-md bg-muted/40">
                <DeviceIcon className="h-3.5 w-3.5 text-primary" />
                <span className="truncate max-w-[130px]">{playback.device.name}</span>
              </div>
            )}
            {typeof playback.device?.volume_percent === "number" && (
              <div className="flex items-center gap-1">
                <Volume2 className="h-3.5 w-3.5" />
                <span>{playback.device.volume_percent}%</span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
