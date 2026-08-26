"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, Sparkles, Loader2, Zap, Heart, Music, Compass } from "lucide-react";
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip } from "recharts";
import { useLiveTelemetry } from "@/lib/api-hooks";
import { ApiErrorCard } from "@/components/ui/api-error-card";

type TimeRange = "short_term" | "medium_term" | "long_term";

const TIME_RANGES: { id: TimeRange; label: string }[] = [
  { id: "short_term", label: "4 Weeks" },
  { id: "medium_term", label: "6 Months" },
  { id: "long_term", label: "All Time" },
];

export function LiveTasteRadar() {
  const [timeRange, setTimeRange] = useState<TimeRange>("medium_term");
  const { data: telemetry, isLoading, error, refetch } = useLiveTelemetry(timeRange);

  const radarData = telemetry?.radarData || [];
  const dominantVector = telemetry?.dominantVector || null;
  const acousticDNA = telemetry?.acousticDNA || null;

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl overflow-hidden">
      <CardHeader className="p-0 pb-4 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Activity className="h-4 w-4 text-primary" />
              <span>Live Audio Taste Radar &amp; Telemetry</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              6-Point Acoustic character polygon modeled on server in real-time.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dominantVector && (
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary font-mono text-[9px] px-2 py-0.5 hidden md:inline-flex">
                <Sparkles className="h-3 w-3 mr-1" /> Dominant: {dominantVector.subject} ({dominantVector.value}%)
              </Badge>
            )}

            {/* Time Range Filter (Solid Filled Style) */}
            <div className="flex items-center p-1 bg-white/5 border border-white/10 rounded-xl shrink-0">
              {TIME_RANGES.map((t) => {
                const active = timeRange === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTimeRange(t.id)}
                    className={`relative px-3 py-1 text-[10px] font-mono rounded-lg transition-all ${
                      active
                        ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-6">
        {error ? (
          <ApiErrorCard
            statusCode={(error as any)?.statusCode || 500}
            error={(error as any)?.details?.error || "Telemetry Computation Failed"}
            message={(error as any)?.details?.message || error.message}
            endpoint={`/api/spotify/telemetry?time_range=${timeRange}`}
            onRetry={() => refetch()}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Radar Polygon Visualizer (Left 7 Cols) */}
            <div className="lg:col-span-7 h-[280px] w-full min-w-0 flex items-center justify-center">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 text-xs font-mono text-muted-foreground animate-pulse">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <span>Computing server acoustic polygon telemetry...</span>
                </div>
              ) : radarData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                  <RadarChart data={radarData} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
                    <PolarGrid stroke="rgba(255,255,255,0.1)" />
                    <PolarAngleAxis
                      dataKey="subject"
                      tick={{ fill: "#fabd2f", fontSize: 10, fontFamily: "monospace", fontWeight: "bold" }}
                    />
                    <Tooltip
                      isAnimationActive={false}
                      formatter={(val: any) => [`${val}%`, "Acoustic Index"]}
                      contentStyle={{
                        backgroundColor: "rgba(0,0,0,0.85)",
                        borderColor: "rgba(250,189,47,0.3)",
                        borderRadius: "8px",
                        fontSize: "11px",
                        fontFamily: "monospace",
                        color: "#fabd2f",
                      }}
                    />
                    <Radar
                      name="Live Taste Profile"
                      dataKey="value"
                      stroke="#fabd2f"
                      fill="#fabd2f"
                      fillOpacity={0.35}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-xs font-mono text-muted-foreground text-center">
                  No playback recorded for this timeframe. Stream a few tracks to build your acoustic radar.
                </div>
              )}
            </div>

            {/* Telemetry Metric Cards (Right 5 Cols) */}
            <div className="lg:col-span-5 space-y-3">
              <h4 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                Server Acoustic Profile Index:
              </h4>

              {acousticDNA && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                      <Zap className="h-3 w-3 text-primary" /> Energy Index
                    </span>
                    <p className="text-base font-mono font-bold text-primary">
                      {acousticDNA.energyScore}%
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                      <Music className="h-3 w-3 text-secondary" /> Danceability
                    </span>
                    <p className="text-base font-mono font-bold text-secondary">
                      {acousticDNA.danceabilityScore}%
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                      <Heart className="h-3 w-3 text-accent" /> Positivity
                    </span>
                    <p className="text-base font-mono font-bold text-accent">
                      {acousticDNA.valenceScore}%
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                      <Compass className="h-3 w-3 text-[#d3869b]" /> Mainstream Pop
                    </span>
                    <p className="text-base font-mono font-bold text-[#d3869b]">
                      {acousticDNA.popularityScore}%
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
