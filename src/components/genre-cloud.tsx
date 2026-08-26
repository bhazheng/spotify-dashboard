"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tags, Sparkles, Loader2, PieChart, Layers, Disc3 } from "lucide-react";
import { useTopArtists } from "@/lib/api-hooks";
import { motion, AnimatePresence } from "motion/react";

type TimeRange = "short_term" | "medium_term" | "long_term";

const TIME_RANGES: { id: TimeRange; label: string }[] = [
  { id: "short_term", label: "4 Weeks" },
  { id: "medium_term", label: "6 Months" },
  { id: "long_term", label: "All Time" },
];

const PALETTE_COLORS = [
  {
    badge: "bg-[#fabd2f] text-black border-[#fabd2f] shadow-sm shadow-amber-950/30",
    bar: "bg-[#fabd2f]",
    text: "text-[#fabd2f]",
  },
  {
    badge: "bg-[#8ec07c] text-black border-[#8ec07c] shadow-sm shadow-emerald-950/30",
    bar: "bg-[#8ec07c]",
    text: "text-[#8ec07c]",
  },
  {
    badge: "bg-[#fe8019] text-white border-[#fe8019] shadow-sm shadow-orange-950/30",
    bar: "bg-[#fe8019]",
    text: "text-[#fe8019]",
  },
  {
    badge: "bg-[#b8bb26] text-black border-[#b8bb26] shadow-sm shadow-lime-950/30",
    bar: "bg-[#b8bb26]",
    text: "text-[#b8bb26]",
  },
  {
    badge: "bg-[#d3869b] text-black border-[#d3869b] shadow-sm shadow-purple-950/30",
    bar: "bg-[#d3869b]",
    text: "text-[#d3869b]",
  },
  {
    badge: "bg-[#83a598] text-black border-[#83a598] shadow-sm shadow-blue-950/30",
    bar: "bg-[#83a598]",
    text: "text-[#83a598]",
  },
  {
    badge: "bg-[#fb4934] text-white border-[#fb4934] shadow-sm shadow-rose-950/30",
    bar: "bg-[#fb4934]",
    text: "text-[#fb4934]",
  },
];

export function GenreCloud() {
  const [timeRange, setTimeRange] = useState<TimeRange>("medium_term");
  const { data: artists = [], isLoading } = useTopArtists(timeRange);

  // Compute and rank genre frequencies and percentages
  const { genreStats, totalGenreCount, dominantGenre } = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;

    artists.forEach((artist) => {
      artist.genres?.forEach((genre) => {
        const clean = genre.toLowerCase().trim();
        counts[clean] = (counts[clean] || 0) + 1;
        total += 1;
      });
    });

    const sorted = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
      }));

    return {
      genreStats: sorted.slice(0, 18),
      totalGenreCount: Object.keys(counts).length,
      dominantGenre: sorted[0] || null,
    };
  }, [artists]);

  const topFive = genreStats.slice(0, 5);

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl overflow-hidden">
      <CardHeader className="p-0 pb-4 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Tags className="h-4 w-4 text-accent" />
              <span>Top Genres & Sound Spectrum</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Frequency breakdown & categorical distribution across your top {artists.length} artists
            </CardDescription>
          </div>

          {/* Time Range Filter */}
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
      </CardHeader>

      <CardContent className="p-0 pt-4 space-y-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={timeRange}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            {/* Top Spectrum Summary Hero Row */}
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
                    {dominantGenre.percent}% of primary artist catalog
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-secondary" />
                    Subgenre Diversity
                  </span>
                  <p className="text-sm sm:text-base font-mono font-bold text-secondary">
                    {totalGenreCount} Distinct Styles
                  </p>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Across {artists.length} mapped creators
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-muted-foreground uppercase flex items-center gap-1">
                      <PieChart className="h-3 w-3 text-accent" />
                      Top Spectrum Share
                    </span>
                    <span className="text-accent font-bold">
                      Top 5: {topFive.reduce((acc, g) => acc + g.percent, 0)}%
                    </span>
                  </div>

                  {/* Multi-segmented distribution bar */}
                  <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden flex shadow-inner">
                    {topFive.map((g, idx) => {
                      const color = PALETTE_COLORS[idx % PALETTE_COLORS.length];
                      return (
                        <div
                          key={g.name}
                          style={{ width: `${Math.max(4, g.percent)}%` }}
                          className={`h-full ${color.bar} transition-all duration-500`}
                          title={`${g.name}: ${g.percent}%`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto text-[9px] font-mono text-muted-foreground pt-0.5 truncate">
                    {topFive.map((g, idx) => {
                      const color = PALETTE_COLORS[idx % PALETTE_COLORS.length];
                      return (
                        <span key={g.name} className="flex items-center gap-1 shrink-0">
                          <span className={`h-1.5 w-1.5 rounded-full ${color.bar}`} />
                          <span className="capitalize">{g.name}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Genre Pills Cloud (Solid Filled Gruvbox Style) */}
            {genreStats.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {genreStats.map((item, idx) => {
                  const color = PALETTE_COLORS[idx % PALETTE_COLORS.length];
                  const isTopThree = idx < 3;

                  return (
                    <motion.div
                      key={item.name}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.2, delay: idx * 0.015 }}
                    >
                      <Badge
                        className={`font-mono transition-all cursor-default text-xs py-1.5 px-3 rounded-xl flex items-center gap-2 border font-bold ${color.badge} ${
                          isTopThree ? "shadow-md scale-105" : "opacity-95"
                        }`}
                      >
                        {isTopThree && (
                          <span className="text-[8px] font-bold px-1.5 py-0.2 rounded-md bg-black/40 text-white">
                            #{idx + 1}
                          </span>
                        )}
                        <span className="capitalize">{item.name}</span>
                        <span className="text-[9px] font-mono font-bold bg-black/20 text-current px-1.5 py-0.5 rounded-md">
                          {item.count}x • {item.percent}%
                        </span>
                      </Badge>
                    </motion.div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center space-y-2">
                <Disc3 className="h-8 w-8 mx-auto text-muted-foreground animate-spin" />
                <p className="text-xs font-mono text-muted-foreground">
                  Analyzing artist sound frequencies and generating genre spectrum...
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
