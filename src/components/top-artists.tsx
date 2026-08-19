"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { User, ExternalLink, Flame, Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTopArtists } from "@/lib/api-hooks";
import { motion, AnimatePresence } from "motion/react";

interface TopArtistsProps {
  isDemo?: boolean;
}

type TimeRange = "short_term" | "medium_term" | "long_term";

const TIME_RANGES: { id: TimeRange; label: string }[] = [
  { id: "short_term", label: "4 Weeks" },
  { id: "medium_term", label: "6 Months" },
  { id: "long_term", label: "All Time" },
];

export function TopArtists({ isDemo }: TopArtistsProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>("medium_term");
  const { data: artists = [], isLoading } = useTopArtists(timeRange, isDemo);

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl overflow-hidden p-4 sm:p-5">
      <CardHeader className="p-0 pb-4 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-secondary">
              <User className="h-4 w-4" />
              <span>Top Artists</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Most listened musical creators and bands
            </CardDescription>
          </div>

          {/* Liquid Acrylic Time Range Switcher */}
          <div className="flex items-center p-1 bg-white/5 border border-white/10 rounded-xl">
            {TIME_RANGES.map((t) => {
              const active = timeRange === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTimeRange(t.id)}
                  className={`relative px-2.5 py-1 text-[10px] font-mono rounded-lg transition-colors ${
                    active ? "text-secondary font-bold" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="activeTopArtistRange"
                      className="absolute inset-0 bg-secondary/20 border border-secondary/40 rounded-lg"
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

      <CardContent className="p-0 pt-3">
        <div className="flex items-center gap-2 sm:gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
          <span className="w-4 text-center">#</span>
          <span className="flex-1 min-w-0">Artist & Genre</span>
          <span className="w-16 text-right shrink-0">Popularity</span>
        </div>

        <div className="max-h-[490px] overflow-y-auto pr-1 gruvbox-scrollbar mt-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={timeRange}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col space-y-1"
            >
              {artists.map((artist, idx) => {
                const artistImage =
                  artist.images?.[0]?.url ||
                  "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300";

                return (
                  <motion.div
                    key={artist.id || idx}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: idx * 0.015 }}
                    className="flex items-center gap-2.5 sm:gap-3 py-2 px-2 rounded-xl liquid-glass-row group"
                  >
                    <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-secondary transition-colors shrink-0">
                      {idx + 1}
                    </div>

                    <div className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-xl border border-white/10 shadow-sm">
                      <img
                        src={artistImage}
                        alt={artist.name}
                        className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                      <div className="flex flex-col min-w-0">
                        <h4
                          className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-secondary transition-colors cursor-pointer text-foreground"
                          onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}
                        >
                          {artist.name}
                        </h4>
                        <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5 capitalize">
                          {artist.genres?.[0] || "Artist"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Tooltip>
                          <TooltipTrigger
                            className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                            onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </TooltipTrigger>
                          <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                            View Artist Profile
                          </TooltipContent>
                        </Tooltip>
                        <div className="flex items-center justify-end gap-1.5 w-14">
                          <Flame className="h-3 w-3 text-accent" />
                          <span className="text-[11px] font-mono font-bold text-accent">
                            {artist.popularity}
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </CardContent>
    </Card>
  );
}
