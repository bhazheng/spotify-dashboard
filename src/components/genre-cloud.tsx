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
    badge: "border-primary/40 text-primary bg-primary/10 hover:bg-primary/20",
    bar: "bg-primary",
    text: "text-primary",
  },
  {
    badge: "border-secondary/40 text-secondary bg-secondary/10 hover:bg-secondary/20",
    bar: "bg-secondary",
    text: "text-secondary",
  },
  {
    badge: "border-accent/40 text-accent bg-accent/10 hover:bg-accent/20",
    bar: "bg-accent",
    text: "text-accent",
  },
  {
    badge: "border-destructive/40 text-destructive bg-destructive/10 hover:bg-destructive/20",
    bar: "bg-destructive",
    text: "text-destructive",
  },
  {
    badge: "border-[#fabd2f]/40 text-[#fabd2f] bg-[#fabd2f]/10 hover:bg-[#fabd2f]/20",
    bar: "bg-[#fabd2f]",
    text: "text-[#fabd2f]",
  },
  {
    badge: "border-[#d3869b]/40 text-[#d3869b] bg-[#d3869b]/10 hover:bg-[#d3869b]/20",
    bar: "bg-[#d3869b]",
    text: "text-[#d3869b]",
  },
  {
    badge: "border-white/15 text-foreground bg-white/5 hover:bg-white/10",
    bar: "bg-white/30",
    text: "text-foreground",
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
                  className={`relative px-2.5 py-1 text-[10px] font-mono rounded-lg transition-colors ${
                    active ? "text-accent font-bold" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="activeGenreTimeRange"
                      className="absolute inset-0 bg-accent/20 border border-accent/40 rounded-lg"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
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
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            {/* Top Row: Metric Stats & Spectrum Bar */}
            {dominantGenre && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* 1. Dominant Genre Card */}
                <div className="liquid-glass-card rounded-xl p-3.5 border border-white/10 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
                    <Sparkles className="h-5 w-5 animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] font-mono text-muted-foreground uppercase block font-semibold">
                      Primary Sound Anchor
                    </span>
                    <h4 className="text-sm font-bold font-mono text-foreground capitalize truncate">
                      {dominantGenre.name}
                    </h4>
                    <span className="text-[10px] font-mono text-primary font-bold">
                      {dominantGenre.percent}% of active catalog
                    </span>
                  </div>
                </div>

                {/* 2. Genre Diversity Index */}
                <div className="liquid-glass-card rounded-xl p-3.5 border border-white/10 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-secondary/15 border border-secondary/30 flex items-center justify-center text-secondary shrink-0">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] font-mono text-muted-foreground uppercase block font-semibold">
                      Genre Diversity Index
                    </span>
                    <h4 className="text-sm font-bold font-mono text-foreground truncate">
                      {totalGenreCount} Unique Clusters
                    </h4>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      Extracted across {artists.length} artists
                    </span>
                  </div>
                </div>

                {/* 3. Top Spectrum Visualizer */}
                <div className="liquid-glass-card rounded-xl p-3.5 border border-white/10 flex flex-col justify-center space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-muted-foreground uppercase font-semibold flex items-center gap-1">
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

            {/* Genre Pills Cloud */}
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
                        variant="outline"
                        className={`font-mono transition-all cursor-default text-xs py-1.5 px-3 rounded-xl flex items-center gap-2 backdrop-blur-md border ${color.badge} ${
                          isTopThree ? "font-bold tracking-tight shadow-md" : "font-normal opacity-90"
                        }`}
                      >
                        {isTopThree && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-black/40 border border-white/10 text-accent">
                            #{idx + 1}
                          </span>
                        )}
                        <span className="capitalize">{item.name}</span>
                        <span className="text-[9px] opacity-85 font-mono font-bold bg-black/30 px-1.5 py-0.5 rounded-md border border-white/10">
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
