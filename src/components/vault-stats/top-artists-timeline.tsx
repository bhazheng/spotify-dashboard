"use client";

import React, { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { TrendingUp, Clock, Disc3, Sparkles } from "lucide-react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

interface TopArtistsTimelineProps {
  topArtists: Array<{ name: string; plays: number; ms: number }>;
  dateRange?: { start: number; end: number } | null;
}

const ARTIST_COLORS = [
  "#fabd2f", // Yellow
  "#8ec07c", // Aqua
  "#fe8019", // Orange
  "#b8bb26", // Green
  "#d3869b", // Purple
];

export function TopArtistsTimeline({ topArtists, dateRange }: TopArtistsTimelineProps) {
  const [timelineData, setTimelineData] = useState<any[]>([]);
  const [metricMode, setMetricMode] = useState<"plays" | "ms">("ms");
  const [loading, setLoading] = useState(true);

  const top5Names = useMemo(() => {
    return topArtists.slice(0, 5).map(a => a.name);
  }, [topArtists]);

  useEffect(() => {
    if (top5Names.length === 0) return;
    let isMounted = true;

    const buildTimeline = async () => {
      setLoading(true);
      try {
        let plays = await getAllValidPlaysFromDB();
        if (dateRange) {
          plays = plays.filter(p => {
            const time = new Date(p.ts).getTime();
            return time >= dateRange.start && time <= dateRange.end;
          });
        }

        const top5Set = new Set(top5Names);
        const monthlyStats: Record<string, Record<string, { plays: number; ms: number }>> = {};

        plays.forEach(p => {
          if (!top5Set.has(p.master_metadata_album_artist_name)) return;
          if (p.ms_played < 10000) return; // filter accidental clicks

          const d = new Date(p.ts);
          if (isNaN(d.getTime())) return;
          const ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");

          if (!monthlyStats[ym]) {
            monthlyStats[ym] = {};
            top5Names.forEach(name => {
              monthlyStats[ym][name] = { plays: 0, ms: 0 };
            });
          }

          const artistName = p.master_metadata_album_artist_name;
          monthlyStats[ym][artistName].plays += 1;
          monthlyStats[ym][artistName].ms += p.ms_played;
        });

        const sortedMonths = Object.keys(monthlyStats).sort();
        const formatted = sortedMonths.map(month => {
          const row: any = { month };
          top5Names.forEach(name => {
            const stats = monthlyStats[month][name] || { plays: 0, ms: 0 };
            row[name] = metricMode === "plays" 
              ? stats.plays 
              : Number((stats.ms / 3600000).toFixed(1));
          });
          return row;
        });

        if (isMounted) {
          setTimelineData(formatted);
        }
      } catch (err) {
        console.error("Timeline construction failed:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    buildTimeline();
    return () => { isMounted = false; };
  }, [top5Names, dateRange, metricMode]);

  if (top5Names.length === 0) return null;

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-primary flex items-center gap-2">
              <TrendingUp className="h-4 w-4" /> Top 5 Artists Streamgraph
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Historical timeline showing listening dominance month-over-month.
            </CardDescription>
          </div>

          <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1 shrink-0">
            <button
              onClick={() => setMetricMode("ms")}
              className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-colors flex items-center gap-1.5 " + (metricMode === "ms" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground hover:text-foreground")}
            >
              <Clock className="h-3 w-3" /> Hours
            </button>
            <button
              onClick={() => setMetricMode("plays")}
              className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-colors flex items-center gap-1.5 " + (metricMode === "plays" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground hover:text-foreground")}
            >
              <Disc3 className="h-3 w-3" /> Plays
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6 relative z-10">
        <div className="h-[280px] w-full">
          {loading ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
              Aggregating monthly artist streams...
            </div>
          ) : timelineData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  {top5Names.map((name, idx) => (
                    <linearGradient key={name} id={"gradArtist" + idx} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={ARTIST_COLORS[idx % ARTIST_COLORS.length]} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={ARTIST_COLORS[idx % ARTIST_COLORS.length]} stopOpacity={0} />
                    </linearGradient>
                  ))}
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
                <Tooltip 
                  contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px', backdropFilter: 'blur(10px)' }}
                  itemStyle={{ fontFamily: 'monospace' }}
                  labelStyle={{ color: 'rgba(255,255,255,0.6)', marginBottom: '4px', fontWeight: 'bold' }}
                />
                <Legend 
                  wrapperStyle={{ fontSize: '10px', fontFamily: 'monospace', paddingTop: '8px' }}
                />
                {top5Names.map((name, idx) => (
                  <Area
                    key={name}
                    type="monotone"
                    dataKey={name}
                    name={name}
                    stroke={ARTIST_COLORS[idx % ARTIST_COLORS.length]}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill={"url(#gradArtist" + idx + ")"}
                    activeDot={{ r: 4, stroke: "#000", strokeWidth: 2 }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-mono text-muted-foreground">
              No timeline data available for this range.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
