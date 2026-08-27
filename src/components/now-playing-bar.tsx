"use client";

import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Play, Pause, SkipForward, SkipBack, Volume2, Laptop, Smartphone, Speaker } from "lucide-react";
import { usePlaybackState, usePlaybackControls } from "@/lib/api-hooks";

function formatTime(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export function NowPlayingBar() {
  const { data: playback } = usePlaybackState();
  const { mutate: controlPlayback, isPending } = usePlaybackControls();

  const lastKnownPlaybackRef = useRef<SpotifyApi.CurrentPlaybackResponse | null>(null);

  // Cache last valid playback state so bar never flashes or unmounts during fast skips
  if (playback && playback.item) {
    lastKnownPlaybackRef.current = playback;
  }

  const activePlayback = (playback && playback.item) ? playback : lastKnownPlaybackRef.current;
  const activeTrack = activePlayback?.item as SpotifyApi.TrackObjectFull | undefined;
  const track = activeTrack;
  const isPlaying = activePlayback?.is_playing ?? false;
  const serverProgressMs = activePlayback?.progress_ms || 0;
  const durationMs = track?.duration_ms || 1;

  const handleAction = (action: "play" | "pause" | "next" | "previous") => {
    controlPlayback({ action });
  };

  // Real-time smooth timer interpolation between 5s polling intervals
  const [currentProgressMs, setCurrentProgressMs] = useState(serverProgressMs);
  const lastSyncTimeRef = useRef(Date.now());
  const serverProgressRef = useRef(serverProgressMs);

  useEffect(() => {
    setCurrentProgressMs(serverProgressMs);
    serverProgressRef.current = serverProgressMs;
    lastSyncTimeRef.current = Date.now();
  }, [serverProgressMs]);

  useEffect(() => {
    if (!isPlaying) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastSyncTimeRef.current;
      const interpolated = Math.min(durationMs, serverProgressRef.current + elapsed);
      setCurrentProgressMs(interpolated);
    }, 200);

    return () => clearInterval(interval);
  }, [isPlaying, durationMs]);

  if (!activePlayback || !activePlayback.item || !activeTrack) return null;

  const progressPercent = Math.min(100, Math.max(0, Math.round((currentProgressMs / durationMs) * 100)));

  const DeviceIcon =
    activePlayback.device?.type === "Smartphone"
      ? Smartphone
      : activePlayback.device?.type === "Speaker"
      ? Speaker
      : Laptop;

  const albumArt =
    activeTrack.album?.images?.[0]?.url ||
    "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300";

  return (
    <div className="fixed bottom-3 sm:bottom-4 left-0 right-0 z-50 px-2.5 sm:px-6 lg:px-8 max-w-6xl mx-auto pointer-events-none">
      <Card className="liquid-glass-dock border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-2xl pointer-events-auto rounded-2xl sm:rounded-3xl overflow-hidden">
        <CardContent className="p-2.5 sm:p-3.5">
          <div className="flex items-center justify-between gap-3 sm:gap-4">
            {/* Left: Track Info & Album Art */}
            <div className="flex items-center gap-3 flex-1 min-w-0 sm:max-w-xs md:max-w-sm">
              <div className="relative h-11 w-11 sm:h-12 sm:w-12 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-muted/60 shadow-md group">
                <img
                  src={albumArt}
                  alt={activeTrack.name}
                  className={`h-full w-full object-cover ${isPlaying ? "scale-105" : "grayscale-30"} transition-all duration-300`}
                />
                {isPlaying && (
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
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
                <div className="flex items-center gap-1.5">
                  <h4
                    className="text-xs sm:text-sm font-semibold truncate leading-tight hover:text-primary transition-colors cursor-pointer text-foreground font-mono"
                    onClick={() => window.open(activeTrack.external_urls?.spotify || "#", "_blank")}
                  >
                    {activeTrack.name}
                  </h4>
                  <Badge
                    className={`text-[8px] sm:text-[9px] font-mono font-bold px-1.5 py-0 shrink-0 shadow-sm ${
                      isPlaying
                        ? "bg-primary text-primary-foreground border border-primary shadow-primary/25"
                        : "bg-white/10 text-muted-foreground border border-white/10"
                    }`}
                  >
                    {isPlaying ? "LIVE" : "PAUSED"}
                  </Badge>
                </div>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate font-mono mt-0.5">
                  {activeTrack.artists?.map((a) => a.name).join(", ")}
                </p>
              </div>
            </div>

            {/* Middle: Controls & Smooth Progress Bar */}
            <div className="flex flex-col items-center gap-1 shrink-0 sm:flex-1 max-w-[280px] sm:max-w-md">
              <div className="flex items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAction("previous");
                  }}
                  className="text-muted-foreground hover:text-foreground h-8 w-8 rounded-full flex items-center justify-center transition-all disabled:opacity-40 hover:bg-white/5 active:scale-75 active:text-primary cursor-pointer"
                  title="Previous Track"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAction(isPlaying ? "pause" : "play");
                  }}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 h-9 w-9 rounded-full shadow-[0_0_15px_rgba(184,187,38,0.3)] transition-transform active:scale-75 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  title={isPlaying ? "Pause Playback" : "Resume Playback"}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAction("next");
                  }}
                  className="text-muted-foreground hover:text-foreground h-8 w-8 rounded-full flex items-center justify-center transition-all disabled:opacity-40 hover:bg-white/5 active:scale-75 active:text-primary cursor-pointer"
                  title="Next Track"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              {/* Smooth Progress bar on tablet & desktop */}
              <div className="w-full hidden sm:flex items-center gap-2.5 text-[10px] font-mono text-muted-foreground">
                <span className="w-8 text-right font-semibold text-foreground/80">{formatTime(currentProgressMs)}</span>
                <div className="h-1.5 flex-1 bg-white/10 rounded-full overflow-hidden relative">
                  <div
                    className="h-full bg-primary transition-all duration-200 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span className="w-8">{formatTime(durationMs)}</span>
              </div>
            </div>

            {/* Right: Device & Volume info */}
            <div className="hidden md:flex items-center justify-end gap-3 sm:w-1/3 text-xs font-mono text-muted-foreground">
              {activePlayback.device && (
                <Tooltip>
                  <TooltipTrigger className="flex items-center gap-1.5 border border-white/10 px-2.5 py-1 rounded-xl bg-white/5 hover:border-primary/40 transition-colors">
                    <DeviceIcon className="h-3.5 w-3.5 text-primary" />
                    <span className="truncate max-w-[100px] lg:max-w-[140px] text-[11px]">{activePlayback.device.name}</span>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                    Streaming Device ({activePlayback.device.type || "Active Device"})
                  </TooltipContent>
                </Tooltip>
              )}
              {typeof activePlayback.device?.volume_percent === "number" && (
                <div className="flex items-center gap-1.5 text-[11px] shrink-0 font-semibold text-muted-foreground">
                  <Volume2 className="h-3.5 w-3.5 text-primary" />
                  <span>{activePlayback.device.volume_percent}%</span>
                </div>
              )}
            </div>
          </div>

          {/* Compact bottom progress indicator on mobile */}
          <div className="w-full sm:hidden pt-2">
            <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-200 rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

