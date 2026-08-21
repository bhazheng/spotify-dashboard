"use client";

import React, { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, Loader2 } from "lucide-react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

interface ObsessionChartProps {
  artistName: string;
  isDataInDatabase: boolean;
}

export function ObsessionChart({ artistName, isDataInDatabase }: ObsessionChartProps) {
  const [chartData, setChartData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isDataInDatabase || !artistName) return;

    let isMounted = true;

    const processData = async () => {
      setIsLoading(true);
      try {
        // High-speed RAM calculation (< 2ms) bypassing slow IndexedDB cursor
        const allPlays = await getAllValidPlaysFromDB();
        const targetArtistLower = artistName.toLowerCase();
        const monthlyCounts: Record<string, number> = {};

        for (let i = 0; i < allPlays.length; i++) {
          const p = allPlays[i];
          if (p.ms_played >= 25000 && p.master_metadata_album_artist_name?.toLowerCase() === targetArtistLower) {
            const ym = p.ts.slice(0, 7);
            monthlyCounts[ym] = (monthlyCounts[ym] || 0) + 1;
          }
        }

        const sorted = Object.keys(monthlyCounts)
          .sort()
          .map((key) => {
            const [yyyy, mm] = key.split("-");
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const label = `${monthNames[parseInt(mm, 10) - 1]} '${yyyy.substring(2)}`;

            return {
              rawDate: key,
              dateLabel: label,
              plays: monthlyCounts[key],
            };
          });

        if (isMounted) {
          setChartData(sorted);
        }
      } catch (err) {
        console.error("ObsessionChart error:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    processData();

    return () => {
      isMounted = false;
    };
  }, [isDataInDatabase, artistName]);

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
          <Activity className="h-4 w-4" />
          <span>Obsession Timeline: {artistName}</span>
          {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground ml-1" />}
        </CardTitle>
        <CardDescription className="text-[10px] sm:text-[11px] font-mono">
          Monthly listening volume. Peaks indicate heavy obsession phases.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0 pt-4 pb-4">
        {isLoading && chartData.length === 0 ? (
          <div className="h-[200px] flex flex-col items-center justify-center gap-2">
            <Loader2 className="h-5 w-5 text-primary animate-spin" />
            <p className="text-[10px] font-mono text-muted-foreground">Plotting obsession curve...</p>
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-[120px] flex items-center justify-center text-xs font-mono text-muted-foreground">
            No monthly play history recorded for this artist.
          </div>
        ) : (
          <div className="h-[200px] w-full min-w-0 pr-4">
            <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="obsessionGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fabd2f" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#fabd2f" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  isAnimationActive={false}
                  contentStyle={{
                    backgroundColor: "rgba(0,0,0,0.85)",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderRadius: "8px",
                    fontSize: "11px",
                    fontFamily: "monospace",
                    pointerEvents: "none",
                  }}
                  itemStyle={{ color: "#fabd2f" }}
                />
                <Area
                  type="monotone"
                  dataKey="plays"
                  name="Plays"
                  stroke="#fabd2f"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#obsessionGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
