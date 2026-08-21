"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { Clock, Disc3, Timer } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface DurationData {
  chartData: Array<{ name: string; count: number; hours: number; color: string }>;
  avgDurationSec: number;
  shortestTrack: { name: string; artist: string; duration: string } | null;
  longestTrack: { name: string; artist: string; duration: string } | null;
}

interface TrackDurationSpectrumProps {
  dateRange?: DateRangeFilter | null;
}

export function TrackDurationSpectrum({ dateRange }: TrackDurationSpectrumProps) {
  const { data: rawDuration, loading } = useVaultMetric<DurationData>("duration", dateRange);
  const [metricMode, setMetricMode] = useState<"plays" | "hours">("plays");

  const { chartData, avgDurationSec, shortestTrack, longestTrack } = useMemo(() => {
    if (!rawDuration) {
      return { chartData: [], avgDurationSec: 0, shortestTrack: null, longestTrack: null };
    }
    return rawDuration;
  }, [rawDuration]);

  const formatAvg = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${String(s).padStart(2, "0")}s`;
  };

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden flex flex-col justify-between [content-visibility:auto] [contain-intrinsic-size:320px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-secondary flex items-center gap-2">
              <Timer className="h-4 w-4" /> Track Duration Spectrum
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Distribution of song lengths from bite-sized tracks to epic marathons.
            </CardDescription>
          </div>

          <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1 shrink-0">
            <button
              onClick={() => setMetricMode("plays")}
              className={`px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 ${metricMode === "plays" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
            >
              <Disc3 className="h-3 w-3" /> Plays
            </button>
            <button
              onClick={() => setMetricMode("hours")}
              className={`px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 ${metricMode === "hours" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
            >
              <Clock className="h-3 w-3" /> Hours
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
        {loading ? (
          <div className="h-48 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Analyzing song duration spectrum on backend...
          </div>
        ) : (
          <>
            <div className="h-[200px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis 
                    dataKey="name" 
                    tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 10, fontFamily: 'monospace' }} 
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip 
                    isAnimationActive={false}
                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px', backdropFilter: 'blur(10px)', pointerEvents: 'none' }}
                    itemStyle={{ fontFamily: 'monospace' }}
                  />
                  <Bar dataKey={metricMode === "plays" ? "count" : "hours"} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-white/5 text-[10px] font-mono">
              <div className="p-2 rounded bg-black/20 border border-white/5">
                <span className="text-muted-foreground text-[9px] block">Average Song Length</span>
                <strong className="text-foreground text-xs">{formatAvg(avgDurationSec)}</strong>
              </div>
              {shortestTrack && (
                <div className="p-2 rounded bg-black/20 border border-white/5 truncate">
                  <span className="text-muted-foreground text-[9px] block">Shortest ({shortestTrack.duration})</span>
                  <strong className="text-foreground truncate block">{shortestTrack.name}</strong>
                </div>
              )}
              {longestTrack && (
                <div className="p-2 rounded bg-black/20 border border-white/5 truncate">
                  <span className="text-muted-foreground text-[9px] block">Longest ({longestTrack.duration})</span>
                  <strong className="text-foreground truncate block">{longestTrack.name}</strong>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
