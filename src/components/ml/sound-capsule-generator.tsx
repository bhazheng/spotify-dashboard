"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Radio, Disc3, Sparkles, Loader2, Play, ExternalLink } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { SoundCapsule } from "@/server/ml/sound-capsule-service";
import { DateRangeFilter } from "@/shared/types";

export function SoundCapsuleGenerator({
  isDataInDatabase,
  dateRange,
  onSelectTrack,
}: {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
  onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
}) {
  const [selectedEra, setSelectedEra] = useState<string>("ALL");

  const { data: capsule, loading: isProcessing } = useServerMLModel<SoundCapsule>(
    "capsule",
    isDataInDatabase,
    dateRange,
    selectedEra === "ALL" ? undefined : { targetPeriod: selectedEra }
  );

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden group">
      <CardHeader className="pb-4 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono text-accent flex items-center gap-2">
              <Radio className="h-5 w-5 text-accent" />
              <span>Time-Travel Sound Capsule Generator</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Temporal AI Capsule
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Isolates the definitive acoustic atmosphere of your life during specific chronological eras.
            </CardDescription>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
            {["ALL", "2024", "2023", "2022", "2021", "2020"].map((era) => (
              <button
                key={era}
                onClick={() => setSelectedEra(era)}
                className={`text-[10px] font-mono px-3 py-1 rounded-md transition-all ${
                  selectedEra === era
                    ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary"
                    : "bg-black/30 text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent"
                }`}
              >
                {era === "ALL" ? "Full Era" : era}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isProcessing && !capsule ? (
          <div className="h-[240px] flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-7 w-7 text-accent animate-spin" />
            <span className="text-xs font-mono text-muted-foreground animate-pulse">
              Synthesizing temporal audio atmosphere and capsule anthems...
            </span>
          </div>
        ) : capsule ? (
          <>
            {/* Capsule Overview Hero */}
            <div className="p-4 sm:p-5 rounded-xl bg-black/30 border border-accent/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent" />
                  <h4 className="text-base font-mono font-bold text-foreground truncate">
                    {capsule.periodLabel}
                  </h4>
                </div>
                <p className="text-xs font-mono text-muted-foreground">
                  {capsule.eraDescription}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[10px] font-mono text-accent font-bold">
                    Vibe: {capsule.vibeTheme}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4 text-right shrink-0">
                <div>
                  <span className="block text-[10px] font-mono text-muted-foreground">Total Time</span>
                  <span className="text-base font-mono font-bold text-foreground">{capsule.totalHours}h</span>
                </div>
                <div>
                  <span className="block text-[10px] font-mono text-muted-foreground">Streams</span>
                  <span className="text-base font-mono font-bold text-foreground">{capsule.totalStreams.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Capsule Tracks Grid */}
            <div className="space-y-3">
              <h5 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                Definitive Capsule Tracks ({capsule.capsuleTracks.length}):
              </h5>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
                {capsule.capsuleTracks.map((track, idx) => {
                  const spotifyId = track.uri ? track.uri.replace("spotify:track:", "") : "";

                  return (
                    <div
                      key={track.name + track.artist + idx}
                      onClick={() => onSelectTrack?.({ name: track.name, artist: track.artist, uri: track.uri })}
                      className="p-3 rounded-xl bg-black/25 border border-white/5 hover:border-accent/40 hover:bg-white/5 transition-all flex items-center justify-between gap-3 group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-lg bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative">
                          {track.imageUrl ? (
                            <img
                              src={track.imageUrl}
                              alt={track.name}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <Disc3 className="h-5 w-5 text-accent/50" />
                          )}
                          <span className="absolute top-0.5 left-0.5 bg-black/80 px-1 rounded text-[8px] font-mono font-bold text-accent">
                            #{idx + 1}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <h6 className="font-mono text-xs font-bold text-foreground truncate group-hover:text-accent transition-colors">
                            {track.name}
                          </h6>
                          <p className="font-mono text-[10px] text-muted-foreground truncate">
                            {track.artist}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {track.plays}x
                        </span>
                        {spotifyId ? (
                          <a
                            href={`https://open.spotify.com/track/${spotifyId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="h-7 w-7 rounded-lg bg-white/5 hover:bg-accent hover:text-accent-foreground text-muted-foreground flex items-center justify-center transition-colors"
                          >
                            <Play className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
