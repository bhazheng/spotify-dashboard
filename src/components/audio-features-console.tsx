"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Activity, Zap, Smile, Volume2, Gauge, Flame, Sparkles, Loader2, HelpCircle, HeartPulse, Sliders } from "lucide-react";
import { useAudioFeatures } from "@/lib/api-hooks";
import { motion } from "motion/react";

// High-Precision SVG Taste Radar Polygon
function AudioTasteRadar({
  energy = 0.5,
  danceability = 0.5,
  valence = 0.5,
  acousticness = 0.5,
}: {
  energy: number;
  danceability: number;
  valence: number;
  acousticness: number;
}) {
  const size = 150;
  const center = size / 2;
  const maxR = 54;

  // 4 Axes: Top (Energy), Right (Danceability), Bottom (Valence), Left (Acousticness)
  const pTop = { x: center, y: center - energy * maxR };
  const pRight = { x: center + danceability * maxR, y: center };
  const pBottom = { x: center + valence * maxR, y: center };
  const pLeft = { x: center - acousticness * maxR, y: center };

  const polygonPath = `${pTop.x},${pTop.y} ${pRight.x},${pRight.y} ${pBottom.x},${pBottom.y} ${pLeft.x},${pLeft.y}`;

  return (
    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        {/* Concentric Calibration Rings */}
        <circle cx={center} cy={center} r={maxR} fill="none" stroke="currentColor" strokeWidth="1" className="text-white/10" />
        <circle cx={center} cy={center} r={maxR * 0.75} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" className="text-white/10" />
        <circle cx={center} cy={center} r={maxR * 0.5} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" className="text-white/10" />
        <circle cx={center} cy={center} r={maxR * 0.25} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" className="text-white/5" />

        {/* Cross Axes */}
        <line x1={center} y1={center - maxR} x2={center} y2={center + maxR} stroke="currentColor" strokeWidth="1" className="text-white/15" />
        <line x1={center - maxR} y1={center} x2={center + maxR} y2={center} stroke="currentColor" strokeWidth="1" className="text-white/15" />

        {/* Dynamic Luminous Taste Polygon */}
        <polygon
          points={polygonPath}
          className="fill-primary/25 stroke-primary transition-all duration-700 ease-out drop-shadow-[0_0_10px_rgba(184,187,38,0.45)]"
          strokeWidth="2"
        />

        {/* Glowing Vertices */}
        <circle cx={pTop.x} cy={pTop.y} r="3.5" className="fill-destructive drop-shadow-[0_0_6px_#fb4934] transition-all duration-700" />
        <circle cx={pRight.x} cy={pRight.y} r="3.5" className="fill-primary drop-shadow-[0_0_6px_#b8bb26] transition-all duration-700" />
        <circle cx={pBottom.x} cy={pBottom.y} r="3.5" className="fill-accent drop-shadow-[0_0_6px_#fe8019] transition-all duration-700" />
        <circle cx={pLeft.x} cy={pLeft.y} r="3.5" className="fill-secondary drop-shadow-[0_0_6px_#83a598] transition-all duration-700" />

        {/* Axis Labels */}
        <text x={center} y={center - maxR - 5} textAnchor="middle" className="text-[8px] font-mono fill-destructive uppercase font-bold">ENERGY</text>
        <text x={center + maxR + 6} y={center + 3} textAnchor="start" className="text-[8px] font-mono fill-primary uppercase font-bold">DANCE</text>
        <text x={center} y={center + maxR + 12} textAnchor="middle" className="text-[8px] font-mono fill-accent uppercase font-bold">VALENCE</text>
        <text x={center - maxR - 6} y={center + 3} textAnchor="end" className="text-[8px] font-mono fill-secondary uppercase font-bold">ACOUSTIC</text>
      </svg>
    </div>
  );
}

export function AudioFeaturesConsole() {
  const { data, isLoading } = useAudioFeatures();

  if (!data) {
    return (
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-6 shadow-xl flex items-center justify-center min-h-[200px]">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-xs font-mono text-muted-foreground">
            Calibrating acoustic velocity radar & telemetry channels...
          </p>
        </div>
      </Card>
    );
  }

  const channels = [
    {
      label: "Energy Velocity",
      code: "NRG",
      value: `${Math.round(data.energy * 100)}%`,
      raw: data.energy * 100,
      icon: Zap,
      desc: "Loudness, tempo velocity and perceived acoustic intensity.",
      tooltip: "Perceptual intensity and dynamic noise profile. High values feel fast, loud, and noisy.",
      colorClass: "[&>div]:bg-destructive",
      textClass: "text-destructive",
      badgeClass: "border-destructive/40 text-destructive bg-destructive/10",
    },
    {
      label: "Danceability Index",
      code: "DNC",
      value: `${Math.round(data.danceability * 100)}%`,
      raw: data.danceability * 100,
      icon: Activity,
      desc: "Rhythm regularity, beat strength, and tempo consistency.",
      tooltip: "Describes how suitable a track is for dancing based on tempo, rhythm stability, beat strength, and regularity.",
      colorClass: "[&>div]:bg-primary",
      textClass: "text-primary",
      badgeClass: "border-primary/40 text-primary bg-primary/10",
    },
    {
      label: "Valence (Mood)",
      code: "VAL",
      value: `${Math.round(data.valence * 100)}%`,
      raw: data.valence * 100,
      icon: Smile,
      desc: "Musical cheerfulness, positiveness and euphoria score.",
      tooltip: "Measures the musical positiveness conveyed by tracks. High valence sounds happy; low valence sounds melancholic.",
      colorClass: "[&>div]:bg-accent",
      textClass: "text-accent",
      badgeClass: "border-accent/40 text-accent bg-accent/10",
    },
    {
      label: "Acoustic Ratio",
      code: "ACS",
      value: `${Math.round(data.acousticness * 100)}%`,
      raw: data.acousticness * 100,
      icon: Volume2,
      desc: "Confidence measure of physical vs synthesized instruments.",
      tooltip: "Confidence score representing whether the track uses physical acoustic instruments rather than synthesizers.",
      colorClass: "[&>div]:bg-secondary",
      textClass: "text-secondary",
      badgeClass: "border-secondary/40 text-secondary bg-secondary/10",
    },
    {
      label: "Instrumental Dominance",
      code: "INS",
      value: `${Math.round(data.instrumentalness * 100)}%`,
      raw: data.instrumentalness * 100,
      icon: Sliders,
      desc: "Ratio of pure instrumental passages without lead vocals.",
      tooltip: "Predicts whether a track contains no vocals. Tracks closer to 100% are pure instrumental arrangements.",
      colorClass: "[&>div]:bg-[#fabd2f]",
      textClass: "text-[#fabd2f]",
      badgeClass: "border-[#fabd2f]/40 text-[#fabd2f] bg-[#fabd2f]/10",
    },
  ];

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl">
      <CardHeader className="p-0 pb-4 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-foreground">
              <Gauge className="h-4 w-4 text-accent" />
              <span>Audio Features & Studio Telemetry Console</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Multi-channel DSP telemetry computed across your Spotify catalog (/v1/audio-features)
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
            Telemetry Console
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left Console Pane: Radar Scope & Master Readout (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center p-4 rounded-xl bg-white/5 border border-white/10 space-y-4">
            <div className="flex items-center justify-between w-full border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent" />
                <span className="font-mono text-xs font-bold text-foreground uppercase tracking-wider">
                  Taste Profile Scope
                </span>
              </div>
              <Badge className="bg-primary/20 text-primary border-primary/40 font-mono text-[9px]">
                {data.topFeaturesSummary.mood}
              </Badge>
            </div>

            {/* Radar Scope */}
            <AudioTasteRadar
              energy={data.energy}
              danceability={data.danceability}
              valence={data.valence}
              acousticness={data.acousticness}
            />

            {/* Scope Readout Cards */}
            <div className="grid grid-cols-2 gap-2.5 w-full pt-1">
              <div className="p-2.5 rounded-lg bg-black/20 border border-white/10">
                <span className="text-[9px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                  <HeartPulse className="h-3 w-3 text-primary animate-pulse" />
                  Average Tempo
                </span>
                <p className="text-sm sm:text-base font-mono font-bold text-primary mt-0.5">
                  {data.tempo} <span className="text-[10px] text-muted-foreground">BPM</span>
                </p>
              </div>

              <div className="p-2.5 rounded-lg bg-black/20 border border-white/10">
                <span className="text-[9px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                  <Flame className="h-3 w-3 text-destructive" />
                  Peak Velocity
                </span>
                <p className="text-xs font-mono font-semibold text-foreground truncate mt-0.5" title={data.topFeaturesSummary.mostEnergetic}>
                  {data.topFeaturesSummary.mostEnergetic}
                </p>
              </div>
            </div>
          </div>

          {/* Right Console Pane: High-Precision Channel Strip Meters (7 Cols) */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="flex items-center justify-between pb-1 border-b border-white/5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold">
                Channel Telemetry Bus
              </span>
              <span className="text-[10px] font-mono text-muted-foreground">
                Calibration: 0% — 100%
              </span>
            </div>

            <div className="space-y-3">
              {channels.map((ch, idx) => {
                const Icon = ch.icon;
                return (
                  <motion.div
                    key={ch.code}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.03 }}
                    className="p-3 rounded-xl bg-white/5 border border-white/10 hover:border-white/20 transition-all space-y-2 liquid-glass-row"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${ch.badgeClass}`}>
                          {ch.code}
                        </span>
                        <Tooltip>
                          <TooltipTrigger className="flex items-center gap-1.5 text-xs font-mono font-semibold text-foreground hover:text-primary transition-colors cursor-help">
                            <Icon className={`h-3.5 w-3.5 ${ch.textClass}`} />
                            <span className="truncate">{ch.label}</span>
                            <HelpCircle className="h-2.5 w-2.5 opacity-40 hover:opacity-100" />
                          </TooltipTrigger>
                          <TooltipContent className="bg-popover text-popover-foreground border-white/10 max-w-xs text-[10px] font-mono p-2">
                            {ch.tooltip}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <span className={`font-mono font-bold text-xs ${ch.textClass} shrink-0`}>
                        {ch.value}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <Progress
                        value={ch.raw}
                        className={`h-2 bg-black/40 rounded-full ${ch.colorClass}`}
                      />
                      <div className="flex justify-between items-center text-[9px] font-mono text-muted-foreground pt-0.5">
                        <span className="truncate max-w-[85%]">{ch.desc}</span>
                        <span className="font-semibold">{Math.round(ch.raw)}/100</span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
