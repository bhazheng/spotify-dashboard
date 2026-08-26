"use client";

import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip } from "recharts";
import { Clock, Sparkles } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface GoldenHourData {
  radarData: Array<{ hour: string; fullHour: number; plays: number; ms: number }>;
  goldenHourInfo: { hourLabel: string; plays: number; hours: number; pct: number } | null;
}

interface CircularGoldenHourClockProps {
  dateRange?: DateRangeFilter | null;
}

export function CircularGoldenHourClock({ dateRange }: CircularGoldenHourClockProps) {
  const { data: rawGoldenHour, loading } = useVaultMetric<GoldenHourData>("golden-hour", dateRange);

  const { radarData, goldenHour } = useMemo(() => {
    if (!rawGoldenHour) {
      return { radarData: [], goldenHour: null };
    }
    return {
      radarData: rawGoldenHour.radarData,
      goldenHour: rawGoldenHour.goldenHourInfo,
    };
  }, [rawGoldenHour]);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden flex flex-col justify-between [content-visibility:auto] [contain-intrinsic-size:320px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-accent flex items-center gap-2">
              <Clock className="h-4 w-4" /> 24-Hour Polar Clock & Golden Hour
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Radial distribution showing your peak musical golden hour.
            </CardDescription>
          </div>
          {goldenHour && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Golden Hour: <strong>{goldenHour.hourLabel}</strong> ({goldenHour.pct}%)</span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-4 p-4 sm:p-6 flex-1 flex flex-col justify-center items-center">
        {loading ? (
          <div className="h-48 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Calibrating 24-hour polar clock on backend...
          </div>
        ) : (
          <div className="h-[220px] w-full max-w-[320px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
              <RadarChart data={radarData} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                <PolarGrid stroke="rgba(255,255,255,0.08)" />
                <PolarAngleAxis 
                  dataKey="hour" 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 8, fontFamily: 'monospace' }} 
                />
                <Tooltip
                  isAnimationActive={false}
                  contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '10px', fontFamily: 'monospace', pointerEvents: 'none' }}
                  itemStyle={{ color: '#fabd2f' }}
                />
                <Radar
                  name="Plays"
                  dataKey="plays"
                  stroke="#fabd2f"
                  fill="#fabd2f"
                  fillOpacity={0.4}
                  isAnimationActive={false}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

