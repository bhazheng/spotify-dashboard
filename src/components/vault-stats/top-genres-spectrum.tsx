"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tags, Sparkles, Loader2, Disc3, Clock, Layers, PieChart } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";
import { motion, AnimatePresence } from "motion/react";

interface GenreData {
  genresList: Array<{
    name: string;
    plays: number;
    hours: number;
    percentage: number;
    topArtists: string[];
  }>;
  totalGenresMapped: number;
  dominantGenre: {
    name: string;
    plays: number;
    hours: number;
    percentage: number;
    topArtists: string[];
  } | null;
  totalPlays: number;
  totalHours: number;
}

const GENRE_PALETTE = [
  "#fabd2f", // Gold
  "#8ec07c", // Aqua
  "#fe8019", // Orange
  "#b8bb26", // Lime
  "#d3869b", // Purple
  "#83a598", // Blue
  "#fb4934", // Red
  "#928374", // Gray
];

export function VaultTopGenresSpectrum({ dateRange }: { dateRange?: DateRangeFilter | null }) {
  const [metricMode, setMetricMode] = useState<"plays" | "hours">("hours");
  const { data: rawGenres, loading } = useVaultMetric<GenreData>("genres", dateRange);

  const { genresList, dominantGenre, totalGenresMapped } = useMemo(() => {
    if (!rawGenres) {
      return { genresList: [], dominantGenre: null, totalGenresMapped: 0 };
    }
    return rawGenres;
  }, [rawGenres]);

  const chartData = useMemo(() => {
    return genresList.slice(0, 8).map((g, idx) => ({
      name: g.name,
      value: metricMode === "hours" ? g.hours : g.plays,
      formatted: metricMode === "hours" ? `${g.hours} hrs` : `${g.plays.toLocaleString()} plays`,
      topArtists: g.topArtists.join(", "),
      color: GENRE_PALETTE[idx % GENRE_PALETTE.length],
    }));
  }, [genresList, metricMode]);

  const topFive = genresList.slice(0, 5);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden [content-visibility:auto] [contain-intrinsic-size:380px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-primary flex items-center gap-2">
              <Tags className="h-4 w-4 text-accent" /> Top Genres & Sound Spectrum
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Categorical frequency breakdown, dominant sound anchors, and volume distribution.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dominantGenre && (
              <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Anchor: <strong>{dominantGenre.name}</strong> ({dominantGenre.percentage}%)</span>
              </div>
            )}

            {/* Hours vs Plays Toggle Switcher (Solid Filled Style) */}
            <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1 shrink-0">
              <button
                onClick={() => setMetricMode("hours")}
                className={`px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 ${
                  metricMode === "hours"
                    ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
              >
                <Clock className="h-3 w-3" /> Hours
              </button>
              <button
                onClick={() => setMetricMode("plays")}
                className={`px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 ${
                  metricMode === "plays"
                    ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
              >
                <Disc3 className="h-3 w-3" /> Plays
              </button>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 p-4 sm:p-6 space-y-5">
        {loading ? (
          <div className="h-48 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Aggregating historical sound spectrum categories on backend...
          </div>
        ) : genresList.length > 0 ? (
          <>
            {/* Top Spectrum Hero Summary Cards */}
            {dominantGenre && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Dominant Sound Anchor
                  </span>
                  <p className="text-sm sm:text-base font-mono font-bold capitalize text-primary truncate">
                    {dominantGenre.name}
                  </p>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {dominantGenre.hours}h • {dominantGenre.percentage}% share
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-secondary" />
                    Genre Breadth
                  </span>
                  <p className="text-sm sm:text-base font-mono font-bold text-secondary">
                    {totalGenresMapped} Distinct Styles
                  </p>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Catalog sound diversity
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-muted-foreground uppercase flex items-center gap-1">
                      <PieChart className="h-3 w-3 text-accent" />
                      Top 5 Share
                    </span>
                    <span className="text-accent font-bold">
                      {topFive.reduce((acc, g) => acc + g.percentage, 0)}%
                    </span>
                  </div>

                  {/* Multi-segmented distribution bar */}
                  <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden flex shadow-inner">
                    {topFive.map((g, idx) => (
                      <div
                        key={g.name}
                        style={{ width: `${Math.max(4, g.percentage)}%`, backgroundColor: GENRE_PALETTE[idx % GENRE_PALETTE.length] }}
                        className="h-full transition-all duration-500"
                        title={`${g.name}: ${g.percentage}%`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto text-[9px] font-mono text-muted-foreground pt-0.5 truncate custom-scrollbar">
                    {topFive.map((g, idx) => (
                      <span key={g.name} className="flex items-center gap-1 shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: GENRE_PALETTE[idx % GENRE_PALETTE.length] }} />
                        <span className="capitalize">{g.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Distribution Bar Chart */}
            <div className="h-[220px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                  <XAxis type="number" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fill: 'rgba(255,255,255,0.7)', fontSize: 10, fontFamily: 'monospace' }} axisLine={false} tickLine={false} width={130} />
                  <Tooltip
                    isAnimationActive={false}
                    formatter={(val: any, name: any, item: any) => [item.payload.formatted, "Volume"]}
                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px', backdropFilter: 'blur(10px)', pointerEvents: 'none' }}
                    itemStyle={{ fontFamily: 'monospace', color: '#fabd2f' }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Genre Pills Cloud */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5">
              {genresList.map((item, idx) => {
                const color = GENRE_PALETTE[idx % GENRE_PALETTE.length];
                const isTopThree = idx < 3;

                return (
                  <Badge
                    key={item.name}
                    className={`font-mono transition-all cursor-default text-xs py-1.5 px-3 rounded-xl flex items-center gap-2 border font-bold ${
                      isTopThree ? "shadow-md scale-105" : "opacity-95"
                    }`}
                    style={{
                      backgroundColor: color,
                      color: idx === 2 || idx === 6 ? "#ffffff" : "#000000",
                      borderColor: color,
                    }}
                  >
                    {isTopThree && (
                      <span className="text-[8px] font-bold px-1.5 py-0.2 rounded-md bg-black/40 text-white">
                        #{idx + 1}
                      </span>
                    )}
                    <span className="capitalize">{item.name}</span>
                    <span className="text-[9px] font-mono font-bold bg-black/20 text-current px-1.5 py-0.5 rounded-md">
                      {metricMode === "hours" ? `${item.hours}h` : `${item.plays.toLocaleString()}x`} • {item.percentage}%
                    </span>
                  </Badge>
                );
              })}
            </div>
          </>
        ) : (
          <div className="h-36 flex items-center justify-center text-xs font-mono text-muted-foreground">
            No genre sound spectrum data available for this time range.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
