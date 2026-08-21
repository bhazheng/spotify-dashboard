"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Disc3, Play, Sparkles, Sliders, ArrowDown, Activity, Loader2 } from "lucide-react";
import { generateHarmoniousDJSet, HarmoniousMix } from "@/lib/ml/harmonic-dj";

interface HarmoniousDJMixerProps {
  isDataInDatabase: boolean;
}

export function HarmoniousDJMixer({ isDataInDatabase }: HarmoniousDJMixerProps) {
  const [mix, setMix] = useState<HarmoniousMix | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [mood, setMood] = useState<"energy_rise" | "smooth_chill" | "high_peak">("energy_rise");

  const generateMix = async (selectedMood: "energy_rise" | "smooth_chill" | "high_peak") => {
    setIsLoading(true);
    try {
      const res = await generateHarmoniousDJSet(8, selectedMood);
      setMix(res);
    } catch (err) {
      console.error("DJ set generation failed", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isDataInDatabase) return;
    generateMix(mood);
  }, [isDataInDatabase]);

  const handleMoodChange = (newMood: "energy_rise" | "smooth_chill" | "high_peak") => {
    setMood(newMood);
    generateMix(newMood);
  };

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <Disc3 className="h-5 w-5 text-primary animate-spin" style={{ animationDuration: "6s" }} />
              <span>Smart Harmonious DJ & Transition Pathfinding</span>
              <Badge variant="outline" className="text-[9px] font-mono border-primary/30 text-primary">
                Camelot & BPM Optimization
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono text-muted-foreground mt-1">
              Computes harmonic key compatibility (Camelot wheel) and smooth BPM delta transitions over your library.
            </CardDescription>
          </div>

          {mix && (
            <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
              <Badge className="bg-primary/10 text-primary border-primary/30">
                {mix.totalDurationMin} Mins Set
              </Badge>
              <Badge variant="outline">
                Avg {mix.averageBpm} BPM
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {/* Mood Selector Mode */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-primary" />
            <span className="text-xs font-mono text-muted-foreground uppercase">Flow Strategy:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleMoodChange("energy_rise")}
              className={`px-3 py-1 text-xs font-mono rounded-lg transition-colors border ${
                mood === "energy_rise"
                  ? "bg-primary text-primary-foreground border-primary font-bold"
                  : "bg-black/20 text-muted-foreground border-white/5 hover:text-foreground"
              }`}
            >
              📈 Progressive Energy Build
            </button>
            <button
              onClick={() => handleMoodChange("smooth_chill")}
              className={`px-3 py-1 text-xs font-mono rounded-lg transition-colors border ${
                mood === "smooth_chill"
                  ? "bg-secondary text-secondary-foreground border-secondary font-bold"
                  : "bg-black/20 text-muted-foreground border-white/5 hover:text-foreground"
              }`}
            >
              🍃 Seamless Chill BPM
            </button>
            <button
              onClick={() => handleMoodChange("high_peak")}
              className={`px-3 py-1 text-xs font-mono rounded-lg transition-colors border ${
                mood === "high_peak"
                  ? "bg-accent text-accent-foreground border-accent font-bold"
                  : "bg-black/20 text-muted-foreground border-white/5 hover:text-foreground"
              }`}
            >
              🔥 Constant High Intensity
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Solving harmonic Hamiltonian path...</p>
          </div>
        ) : mix && mix.tracks.length > 0 ? (
          <div className="space-y-3">
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
              Curated Seamless Transition Chain:
            </span>

            <div className="space-y-2">
              {mix.tracks.map((track, idx) => {
                const nextTrack = mix.tracks[idx + 1];
                const transition = mix.transitions[idx];

                return (
                  <React.Fragment key={track.id + idx}>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-black/20 border border-white/5 hover:border-white/20 transition-all">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-7 w-7 rounded-md bg-white/5 border border-white/10 flex items-center justify-center font-mono text-xs font-bold text-primary">
                          {idx + 1}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-mono text-xs sm:text-sm font-bold text-foreground truncate">
                            {track.name}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground truncate">
                            {track.artist}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className="text-[10px] font-mono border-white/10">
                          {track.estimatedBpm} BPM
                        </Badge>
                        <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px] font-mono">
                          Key: {track.harmonicKey}
                        </Badge>
                        <Badge className="bg-white/5 text-muted-foreground text-[10px] font-mono hidden sm:inline-block">
                          ⚡ {track.energyLevel}%
                        </Badge>
                      </div>
                    </div>

                    {transition && (
                      <div className="flex items-center justify-center gap-2 py-0.5 text-[9px] font-mono text-muted-foreground">
                        <ArrowDown className="h-3 w-3 text-primary animate-pulse" />
                        <span className="bg-black/30 px-2 py-0.5 rounded border border-white/5">
                          Transition: Δ {transition.bpmDelta > 0 ? `+${transition.bpmDelta}` : transition.bpmDelta} BPM • {transition.harmonicCompatibility.replace("_", " ")}
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
