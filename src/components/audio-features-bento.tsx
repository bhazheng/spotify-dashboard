"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Activity, Zap, Smile, Volume2, Gauge, Flame, Sparkles, Loader2 } from "lucide-react";
import { useAudioFeatures } from "@/lib/api-hooks";

interface AudioFeaturesBentoProps {
  isDemo?: boolean;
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
      desc: "Fast, loud, noisy intensity",
      progressColor: "[&>div]:bg-destructive",
    },
    {
      label: "Danceability",
      value: `${Math.round(data.danceability * 100)}%`,
      raw: data.danceability * 100,
      icon: Activity,
      desc: "Rhythm regularity & beat strength",
      progressColor: "[&>div]:bg-primary",
    },
    {
      label: "Valence (Mood)",
      value: `${Math.round(data.valence * 100)}%`,
      raw: data.valence * 100,
      icon: Smile,
      desc: "Musical positiveness & cheerfulness",
      progressColor: "[&>div]:bg-accent",
    },
    {
      label: "Acousticness",
      value: `${Math.round(data.acousticness * 100)}%`,
      raw: data.acousticness * 100,
      icon: Volume2,
      desc: "Confidence that track is acoustic",
      progressColor: "[&>div]:bg-secondary",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-mono font-bold flex items-center gap-2">
            <Gauge className="h-5 w-5 text-accent" />
            <span>Audio Features & Taste Profile</span>
            {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
          </h3>
          <p className="text-xs font-mono text-muted-foreground">
            Extracted via Spotify Web API /v1/audio-features
          </p>
        </div>
        <Badge variant="outline" className="border-accent/40 text-accent font-mono text-xs">
          Bento Analysis
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Summary Bento Banner */}
        <Card className="md:col-span-2 lg:col-span-2 border-border bg-card/80 flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-accent" />
              <span>Overall Taste Signature</span>
            </CardTitle>
            <div className="text-2xl font-mono font-bold text-foreground mt-1">
              {data.topFeaturesSummary.mood}
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border/60">
              <div>
                <span className="text-[10px] font-mono text-muted-foreground uppercase">
                  Avg Tempo (BPM)
                </span>
                <p className="text-lg font-mono font-semibold text-primary">
                  {data.tempo} <span className="text-xs">BPM</span>
                </p>
              </div>
              <div>
                <span className="text-[10px] font-mono text-muted-foreground uppercase">
                  High Valence Peak
                </span>
                <p className="text-xs font-mono font-semibold text-accent truncate">
                  {data.topFeaturesSummary.happiest}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* KPI 2: Energy Peak */}
        <Card className="border-border bg-card flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-destructive" />
              <span>Peak Energy Track</span>
            </CardTitle>
            <div className="text-base font-semibold text-foreground truncate mt-1">
              {data.topFeaturesSummary.mostEnergetic}
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs font-mono text-muted-foreground">
              Highest acoustic velocity in your current listening rotation.
            </p>
          </CardContent>
        </Card>

        {/* KPI 3: Instrumental Ratio */}
        <Card className="border-border bg-card flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-1.5">
              <Volume2 className="h-4 w-4 text-secondary" />
              <span>Instrumental Ratio</span>
            </CardTitle>
            <div className="text-2xl font-mono font-bold text-secondary mt-1">
              {Math.round(data.instrumentalness * 100)}%
            </div>
          </CardHeader>
          <CardContent>
            <Progress
              value={data.instrumentalness * 100}
              className="h-1 bg-muted [&>div]:bg-secondary"
            />
          </CardContent>
        </Card>

        {/* 4 Feature Breakdown Bars */}
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <Card key={m.label} className="border-border bg-card">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </span>
                  <span className="font-mono font-bold text-sm">{m.value}</span>
                </div>
              </CardHeader>
              <CardContent>
                <Progress
                  value={m.raw}
                  className={`h-1.5 bg-muted ${m.progressColor}`}
                />
                <p className="text-[11px] font-mono text-muted-foreground mt-2">
                  {m.desc}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
