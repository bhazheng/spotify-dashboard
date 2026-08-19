"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Activity, Zap, Smile, Volume2, Gauge, Flame, Sparkles, Loader2, HelpCircle, HeartPulse } from "lucide-react";
import { useAudioFeatures } from "@/lib/api-hooks";
import { motion } from "motion/react";

interface AudioFeaturesBentoProps {
  isDemo?: boolean;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

// High-Precision SVG Taste Radar Component with Acrylic Luminous Mesh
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
  const size = 130;
  const center = size / 2;
  const maxR = 46;

  // 4 Axes: Top (Energy), Right (Danceability), Bottom (Valence), Left (Acousticness)
  const pTop = { x: center, y: center - energy * maxR };
  const pRight = { x: center + danceability * maxR, y: center };
  const pBottom = { x: center, y: center + valence * maxR };
  const pLeft = { x: center - acousticness * maxR, y: center };

  const polygonPath = `${pTop.x},${pTop.y} ${pRight.x},${pRight.y} ${pBottom.x},${pBottom.y} ${pLeft.x},${pLeft.y}`;

  return (
    <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        {/* Radar Background Rings */}
        <circle cx={center} cy={center} r={maxR} fill="none" stroke="currentColor" strokeWidth="1" className="text-white/10" />
        <circle cx={center} cy={center} r={maxR * 0.66} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" className="text-white/10" />
        <circle cx={center} cy={center} r={maxR * 0.33} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" className="text-white/5" />

        {/* Cross Axes */}
        <line x1={center} y1={center - maxR} x2={center} y2={center + maxR} stroke="currentColor" strokeWidth="1" className="text-white/15" />
        <line x1={center - maxR} y1={center} x2={center + maxR} y2={center} stroke="currentColor" strokeWidth="1" className="text-white/15" />

        {/* Dynamic Luminous Taste Polygon */}
        <polygon
          points={polygonPath}
          className="fill-primary/20 stroke-primary transition-all duration-700 ease-out drop-shadow-[0_0_8px_rgba(184,187,38,0.4)]"
          strokeWidth="2"
        />

        {/* Glowing Vertices */}
        <circle cx={pTop.x} cy={pTop.y} r="3" className="fill-destructive drop-shadow-[0_0_6px_#fb4934] transition-all duration-700" />
        <circle cx={pRight.x} cy={pRight.y} r="3" className="fill-primary drop-shadow-[0_0_6px_#b8bb26] transition-all duration-700" />
        <circle cx={pBottom.x} cy={pBottom.y} r="3" className="fill-accent drop-shadow-[0_0_6px_#fe8019] transition-all duration-700" />
        <circle cx={pLeft.x} cy={pLeft.y} r="3" className="fill-secondary drop-shadow-[0_0_6px_#83a598] transition-all duration-700" />

        {/* Axis Labels */}
        <text x={center} y={center - maxR - 4} textAnchor="middle" className="text-[7.5px] font-mono fill-destructive uppercase font-bold">NRG</text>
        <text x={center + maxR + 5} y={center + 2.5} textAnchor="start" className="text-[7.5px] font-mono fill-primary uppercase font-bold">DNC</text>
        <text x={center} y={center + maxR + 10} textAnchor="middle" className="text-[7.5px] font-mono fill-accent uppercase font-bold">VAL</text>
        <text x={center - maxR - 5} y={center + 2.5} textAnchor="end" className="text-[7.5px] font-mono fill-secondary uppercase font-bold">ACS</text>
      </svg>
    </div>
  );
}

export function AudioFeaturesBento({ isDemo }: AudioFeaturesBentoProps) {
  const { data, isLoading } = useAudioFeatures(isDemo);

  if (!data) return null;

  const metrics = [
    {
      label: "Energy",
      value: `${Math.round(data.energy * 100)}%`,
      raw: data.energy * 100,
      icon: Zap,
      desc: "Loudness & acoustic intensity",
      tooltip: "Measures perceptual intensity and dynamic activity. Energetic tracks feel fast, loud, and impactful.",
      progressColor: "[&>div]:bg-destructive",
      accentText: "text-destructive",
    },
    {
      label: "Danceability",
      value: `${Math.round(data.danceability * 100)}%`,
      raw: data.danceability * 100,
      icon: Activity,
      desc: "Rhythm regularity & beat stability",
      tooltip: "Describes how suitable a track is for dancing based on tempo, rhythm stability, beat strength, and regularity.",
      progressColor: "[&>div]:bg-primary",
      accentText: "text-primary",
    },
    {
      label: "Valence (Mood)",
      value: `${Math.round(data.valence * 100)}%`,
      raw: data.valence * 100,
      icon: Smile,
      desc: "Musical positiveness & euphoria",
      tooltip: "Measures musical cheerfulness. High valence conveys joy and euphoria; low valence conveys melancholy.",
      progressColor: "[&>div]:bg-accent",
      accentText: "text-accent",
    },
    {
      label: "Acousticness",
      value: `${Math.round(data.acousticness * 100)}%`,
      raw: data.acousticness * 100,
      icon: Volume2,
      desc: "Pure acoustic instrument ratio",
      tooltip: "Confidence score representing whether the track uses physical acoustic instruments rather than synthesizers.",
      progressColor: "[&>div]:bg-secondary",
      accentText: "text-secondary",
    },
  ];

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm sm:text-base font-mono font-bold flex items-center gap-2 tracking-tight text-foreground">
            <Gauge className="h-4 w-4 text-accent" />
            <span>Audio Features & Taste Profile</span>
            {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
          </h3>
          <p className="text-[11px] font-mono text-muted-foreground">
            Extracted audio telemetry computed across your listening history
          </p>
        </div>
        <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px] uppercase">
          Bento Grid
        </Badge>
      </div>

      <motion.div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* KPI 1: Taste Radar & Mood Signature */}
        <motion.div variants={itemVariants} className="md:col-span-2 lg:col-span-2 flex">
          <Card className="liquid-glass-card w-full border border-white/10 rounded-2xl flex flex-col justify-between p-4 sm:p-5 hover:border-primary/40 transition-colors">
            <CardHeader className="p-0 pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    <span>Taste Signature Radar</span>
                  </CardTitle>
                  <div className="text-base sm:text-xl font-mono font-bold text-foreground mt-1">
                    {data.topFeaturesSummary.mood}
                  </div>
                </div>
                <Badge className="bg-white/5 border-white/10 text-muted-foreground text-[9px] font-mono">
                  4-Axis SVG
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-0 pt-2">
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
                <div className="space-y-3 flex-1 min-w-0">
                  <div>
                    <span className="text-[9px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                      <HeartPulse className="h-3 w-3 text-primary animate-pulse" />
                      Average Tempo (BPM)
                    </span>
                    <p className="text-base sm:text-lg font-mono font-bold text-primary mt-0.5">
                      {data.tempo} <span className="text-[10px] text-muted-foreground">BPM</span>
                    </p>
                  </div>
                  <div>
                    <span className="text-[9px] font-mono text-muted-foreground uppercase">
                      High Valence Peak
                    </span>
                    <p className="text-xs font-mono font-semibold text-accent truncate mt-0.5">
                      {data.topFeaturesSummary.happiest}
                    </p>
                  </div>
                </div>

                {/* Radar SVG */}
                <AudioTasteRadar
                  energy={data.energy}
                  danceability={data.danceability}
                  valence={data.valence}
                  acousticness={data.acousticness}
                />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* KPI 2: Peak Energy Track */}
        <motion.div variants={itemVariants} className="flex">
          <Card className="liquid-glass-card w-full border border-white/10 rounded-2xl flex flex-col justify-between p-4 hover:border-destructive/40 transition-colors">
            <CardHeader className="p-0 pb-2">
              <CardTitle className="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Flame className="h-3.5 w-3.5 text-destructive" />
                <span>Peak Energy Track</span>
              </CardTitle>
              <div className="text-xs sm:text-sm font-semibold font-mono text-foreground truncate mt-1">
                {data.topFeaturesSummary.mostEnergetic}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                Highest acoustic velocity and momentum in your current catalog rotation.
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* KPI 3: Instrumental Ratio */}
        <motion.div variants={itemVariants} className="flex">
          <Card className="liquid-glass-card w-full border border-white/10 rounded-2xl flex flex-col justify-between p-4 hover:border-secondary/40 transition-colors">
            <CardHeader className="p-0 pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-[10px] font-mono text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                  <Volume2 className="h-3.5 w-3.5 text-secondary" />
                  <span>Instrumental Ratio</span>
                </CardTitle>
                <span className="text-xs font-mono font-bold text-secondary">
                  {Math.round(data.instrumentalness * 100)}%
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-0 space-y-2">
              <Progress
                value={data.instrumentalness * 100}
                className="h-1.5 bg-white/10 [&>div]:bg-secondary"
              />
              <p className="text-[9px] font-mono text-muted-foreground">
                Vocal vs non-vocal track dominance ratio
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* 4 Feature Breakdown Bars with Tooltips */}
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <motion.div key={m.label} variants={itemVariants} className="flex">
              <Card className="liquid-glass-card w-full border border-white/10 rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between hover:border-white/20 transition-colors">
                <div>
                  <div className="flex items-center justify-between pb-2">
                    <Tooltip>
                      <TooltipTrigger className="text-[11px] font-mono text-muted-foreground flex items-center gap-1.5 cursor-help group text-left">
                        <Icon className={`h-3.5 w-3.5 ${m.accentText}`} />
                        <span className="group-hover:text-foreground transition-colors">{m.label}</span>
                        <HelpCircle className="h-2.5 w-2.5 opacity-40 group-hover:opacity-100" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-white/10 max-w-[220px] text-[10px] font-mono p-2">
                        {m.tooltip}
                      </TooltipContent>
                    </Tooltip>
                    <span className={`font-mono font-bold text-xs ${m.accentText}`}>{m.value}</span>
                  </div>
                  <Progress
                    value={m.raw}
                    className={`h-1.5 bg-white/10 ${m.progressColor}`}
                  />
                </div>
                <p className="text-[9px] font-mono text-muted-foreground mt-2">
                  {m.desc}
                </p>
              </Card>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
