"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Cell } from "recharts";
import { BarChart3, Clock, Disc3, Trophy, Flame } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface VelocityItem {
  month: string;
  value: number;
  plays: number;
  ms: number;
  topTrack: string;
}

interface MonthlyVelocityBarometerProps {
  dateRange?: DateRangeFilter | null;
}

export function MonthlyVelocityBarometer({ dateRange }: MonthlyVelocityBarometerProps) {
  const { data: rawVelocity, loading } = useVaultMetric<VelocityItem[]>("velocity", dateRange);
  const [metricMode, setMetricMode] = useState<"ms" | "plays">("ms");

  const data = useMemo(() => {
    if (!rawVelocity) return [];
    return rawVelocity.map(item => ({
      ...item,
      value: metricMode === "ms" ? Number((item.ms / 3600000).toFixed(1)) : item.plays
    }));
  }, [rawVelocity, metricMode]);

  const { peakItem, avgValue } = useMemo(() => {
    if (data.length === 0) return { peakItem: null, avgValue: 0 };
    let peak = data[0];
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      sum += d.value;
      if (d.value > peak.value) peak = d;
    }
    return {
      peakItem: peak,
      avgValue: Number((sum / data.length).toFixed(1))
    };
  }, [data]);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden [content-visibility:auto] [contain-intrinsic-size:350px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-primary flex items-center gap-2">
              <BarChart3 className="h-4 w-4" /> Listening Velocity & Peak Barometer
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Monthly volume progression, benchmark averages, and all-time peak periods.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {peakItem && (
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
                <Flame className="h-3 w-3" />
                <span>Peak: <strong>{peakItem.month}</strong> ({peakItem.value.toLocaleString()} {metricMode === "ms" ? "hrs" : "plays"})</span>
              </div>
            )}

            <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1 shrink-0">
              <button
                onClick={() => setMetricMode("ms")}
                className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 " + (metricMode === "ms" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}
              >
                <Clock className="h-3 w-3" /> Hours
              </button>
              <button
                onClick={() => setMetricMode("plays")}
                className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 " + (metricMode === "plays" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}
              >
                <Disc3 className="h-3 w-3" /> Plays
              </button>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6 relative z-10">
        <div className="h-[280px] w-full min-w-0">
          {loading ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
              Aggregating monthly listening velocity...
            </div>
          ) : data.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
              <BarChart data={data} margin={{ top: 15, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="barRegular" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fabd2f" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="#d79921" stopOpacity={0.4} />
                  </linearGradient>
                  <linearGradient id="barPeak" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fe8019" stopOpacity={1} />
                    <stop offset="100%" stopColor="#fb4934" stopOpacity={0.6} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis 
                  dataKey="month" 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                  axisLine={false}
                  tickLine={false}
                  minTickGap={25}
                />
                <YAxis 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine 
                  y={avgValue} 
                  stroke="#8ec07c" 
                  strokeDasharray="4 4" 
                  strokeWidth={1.5}
                  label={{
                    value: "Avg: " + avgValue + (metricMode === "ms" ? "h" : "p"),
                    fill: "#8ec07c",
                    fontSize: 9,
                    fontFamily: "monospace",
                    position: "insideTopRight"
                  }}
                />
                <Tooltip 
                  isAnimationActive={false}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      const isPeak = peakItem && d.month === peakItem.month;
                      return (
                        <div className="bg-black/90 border border-white/10 rounded-lg p-3 shadow-xl backdrop-blur-md text-xs font-mono space-y-1.5 pointer-events-none">
                          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1">
                            <span className="font-bold text-foreground">{d.month}</span>
                            {isPeak && (
                              <span className="text-[9px] bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold flex items-center gap-1">
                                <Trophy className="h-2.5 w-2.5" /> PEAK
                              </span>
                            )}
                          </div>
                          <div className="text-primary font-bold">
                            {metricMode === "ms" ? d.value + " Hours" : d.value.toLocaleString() + " Plays"}
                          </div>
                          <div className="text-[10px] text-muted-foreground pt-1 border-t border-white/5">
                            Top Anthem: <span className="text-foreground/80">{d.topTrack}</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {data.map((entry) => {
                    const isPeak = peakItem && entry.month === peakItem.month;
                    return (
                      <Cell 
                        key={entry.month} 
                        fill={isPeak ? "url(#barPeak)" : "url(#barRegular)"}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-mono text-muted-foreground">
              No listening data available for this range.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

