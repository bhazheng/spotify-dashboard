"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tags, Sparkles, Loader2, PieChart, Layers } from "lucide-react";
import { useLiveGenres } from "@/lib/api-hooks";
import { ApiErrorCard } from "@/components/ui/api-error-card";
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
  const { data: genresResult, isLoading, error, refetch } = useLiveGenres(timeRange);

  const genres = genresResult?.genres || [];
  const totalGenreCount = genresResult?.totalGenres || 0;
  const dominantGenre = genres[0] || null;

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl overflow-hidden">
      <CardHeader className="p-0 pb-4 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Tags className="h-4 w-4 text-primary" />
              <span>Sound Palette &amp; Genre Spectrum</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Micro-genres computed by server from your top artists rotation.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dominantGenre && (
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary font-mono text-[9px] px-2 py-0.5 hidden md:inline-flex capitalize">
                <Sparkles className="h-3 w-3 mr-1" /> Dominant: {dominantGenre.name}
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

      <CardContent className="p-0 pt-6 space-y-6">
        {error ? (
          <ApiErrorCard
            statusCode={(error as any)?.statusCode || 500}
            error={(error as any)?.details?.error || "Genre Computation Failed"}
            message={(error as any)?.details?.message || error.message}
            endpoint={`/api/spotify/genres?time_range=${timeRange}`}
            onRetry={() => refetch()}
          />
        ) : (
          <>
            {/* Top Dominant Genre Horizontal Spectrum Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-foreground">
                  <Layers className="h-3.5 w-3.5 text-primary" /> Primary Spectrum Distribution
                </span>
                <span>{totalGenreCount} Unique Micro-genres</span>
              </div>

              {/* Segmented Stacked Spectrum Bar */}
              <div className="h-3 w-full rounded-full overflow-hidden bg-black/40 border border-white/10 flex p-0.5 gap-0.5">
                {genres.slice(0, 7).map((genre: any, idx: number) => {
                  const color = PALETTE_COLORS[idx % PALETTE_COLORS.length];
                  return (
                    <motion.div
                      key={genre.name}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(5, genre.pct)}%` }}
                      transition={{ duration: 0.5, delay: idx * 0.05 }}
                      className={`h-full rounded-sm ${color.bar}`}
                      title={`${genre.name}: ${genre.pct}%`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Dynamic Micro-Genre Pill Cloud */}
            <div className="space-y-3">
              <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                <PieChart className="h-3 w-3 text-accent" /> Active Sub-genres &amp; Tags
              </span>

              <div className="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto custom-scrollbar p-1">
                <AnimatePresence mode="popLayout">
                  {genres.map((genre: any, idx: number) => {
                    const color = PALETTE_COLORS[idx % PALETTE_COLORS.length];

                    return (
                      <motion.div
                        key={genre.name}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.2, delay: idx * 0.01 }}
                      >
                        <Badge
                          className={`text-[10px] font-mono capitalize px-2.5 py-1 rounded-lg border font-bold shadow-sm transition-all hover:scale-105 cursor-default ${color.badge}`}
                        >
                          <span>{genre.name}</span>
                          <span className="ml-1.5 opacity-75 text-[8px] font-normal">
                            {genre.count}
                          </span>
                        </Badge>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {!isLoading && genres.length === 0 && (
                  <div className="w-full py-8 text-center text-xs font-mono text-muted-foreground">
                    No genre tags recorded in this time range.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
