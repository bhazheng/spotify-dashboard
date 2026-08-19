"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Activity, Zap, Smile, Volume2, Gauge, Flame, Sparkles, Loader2 } from "lucide-react";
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
      staggerChildren: 0.08,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: "easeOut" as const,
    },
  },
};

export function AudioFeaturesBento({ isDemo }: AudioFeaturesBentoProps) {
  const { data, isLoading } = useAudioFeatures(isDemo);

  if (!data) return null;

  const metrics = [
    {
      label: "Energy",
      value: `${Math.round(data.energy * 100)}%`,
      raw: data.energy * 100,
      icon: Zap,
      desc: "Loudness & intensity profile",
      progressColor: "[&>div]:bg-destructive",
      accentText: "text-destructive",
    },
    {
      label: "Danceability",
      value: `${Math.round(data.danceability * 100)}%`,
      raw: data.danceability * 100,
      icon: Activity,
      desc: "Rhythm regularity & tempo stability",
      progressColor: "[&>div]:bg-primary",
      accentText: "text-primary",
    },
    {
      label: "Valence (Mood)",
      value: `${Math.round(data.valence * 100)}%`,
      raw: data.valence * 100,
      icon: Smile,
      desc: "Musical positiveness & cheerful vibes",
      progressColor: "[&>div]:bg-accent",
      accentText: "text-accent",
    },
    {
      label: "Acousticness",
      value: `${Math.round(data.acousticness * 100)}%`,
      raw: data.acousticness * 100,
      icon: Volume2,
      desc: "Natural vs electronic instrument ratio",
      progressColor: "[&>div]:bg-secondary",
      accentText: "text-secondary",
    },
  ];

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base sm:text-lg font-mono font-bold flex items-center gap-2 tracking-tight">
            <Gauge className="h-4 w-4 text-accent" />
            <span>Audio Features & Taste Profile</span>
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground ml-1.5" />}
          </h3>
          <p className="text-xs font-mono text-muted-foreground">
            Computed from your top tracks across the Spotify Web API
          </p>
        </div>
        <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[10px] uppercase">
          Bento Grid
        </Badge>
      </div>

      <motion.div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* KPI 1: Overall Mood Signature */}
        <motion.div variants={itemVariants} className="md:col-span-2 lg:col-span-2 flex">
          <Card className="w-full border-border/80 bg-card flex flex-col justify-between shadow-sm hover:border-primary/40 transition-colors">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span>Overall Taste Signature</span>
              </CardTitle>
              <div className="text-xl sm:text-2xl font-mono font-bold text-foreground mt-1">
                {data.topFeaturesSummary.mood}
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border/60">
                <div>
                  <span className="text-[10px] font-mono text-muted-foreground uppercase">
                    Avg Tempo (BPM)
                  </span>
                  <p className="text-base sm:text-lg font-mono font-semibold text-primary">
                    {data.tempo} <span className="text-xs text-muted-foreground">BPM</span>
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-mono text-muted-foreground uppercase">
                    High Valence Peak
                  </span>
                  <p className="text-xs font-mono font-semibold text-accent truncate mt-0.5">
                    {data.topFeaturesSummary.happiest}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* KPI 2: Energy Peak */}
        <motion.div variants={itemVariants} className="flex">
          <Card className="w-full border-border/80 bg-card flex flex-col justify-between shadow-sm hover:border-destructive/40 transition-colors">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Flame className="h-3.5 w-3.5 text-destructive" />
                <span>Peak Energy Track</span>
              </CardTitle>
              <div className="text-sm sm:text-base font-semibold text-foreground truncate mt-1">
                {data.topFeaturesSummary.mostEnergetic}
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">
                Highest acoustic velocity in your current listening rotation.
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* KPI 3: Instrumental Ratio */}
        <motion.div variants={itemVariants} className="flex">
          <Card className="w-full border-border/80 bg-card flex flex-col justify-between shadow-sm hover:border-secondary/40 transition-colors">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Volume2 className="h-3.5 w-3.5 text-secondary" />
                <span>Instrumental Ratio</span>
              </CardTitle>
              <div className="text-xl sm:text-2xl font-mono font-bold text-secondary mt-1">
                {Math.round(data.instrumentalness * 100)}%
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <Progress
                value={data.instrumentalness * 100}
                className="h-1 bg-muted [&>div]:bg-secondary"
              />
              <p className="text-[10px] font-mono text-muted-foreground">
                Vocal vs non-vocal track dominance
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* 4 Feature Breakdown Bars */}
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <motion.div key={m.label} variants={itemVariants} className="flex">
              <Card className="w-full border-border/80 bg-card shadow-sm hover:border-primary/40 transition-colors">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-muted-foreground flex items-center gap-1.5">
                      <Icon className={`h-3.5 w-3.5 ${m.accentText}`} />
                      {m.label}
                    </span>
                    <span className={`font-mono font-bold text-sm ${m.accentText}`}>{m.value}</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Progress
                    value={m.raw}
                    className={`h-1.5 bg-muted ${m.progressColor}`}
                  />
                  <p className="text-[10px] font-mono text-muted-foreground">
                    {m.desc}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
