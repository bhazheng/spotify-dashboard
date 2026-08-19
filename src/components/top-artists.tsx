"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, ExternalLink, Flame, Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTopArtists } from "@/lib/api-hooks";
import { motion, AnimatePresence } from "motion/react";

interface TopArtistsProps {
  isDemo?: boolean;
}

export function TopArtists({ isDemo }: TopArtistsProps) {
  const [timeRange, setTimeRange] = useState<"short_term" | "medium_term" | "long_term">("medium_term");
  const { data: artists = [], isLoading } = useTopArtists(timeRange, isDemo);

  return (
    <Card className="shadow-none border-none bg-transparent">
      <CardHeader className="p-0 pb-3 border-b border-border/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-secondary">
              <User className="h-4 w-4" />
              <span>Top Artists</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono">
              Most listened musical creators
            </CardDescription>
          </div>

          <Tabs
            value={timeRange}
            onValueChange={(val) => setTimeRange(val as any)}
            className="w-full sm:w-auto"
          >
            <TabsList className="grid grid-cols-3 bg-muted/40 h-7 p-0.5 font-mono text-[10px] rounded-sm">
              <TabsTrigger value="short_term" className="text-[10px] px-1 sm:px-2 py-0.5 rounded-sm data-[state=active]:bg-background/40 data-[state=active]:shadow-none">
                4 Weeks
              </TabsTrigger>
              <TabsTrigger value="medium_term" className="text-[10px] px-1 sm:px-2 py-0.5 rounded-sm data-[state=active]:bg-background/40 data-[state=active]:shadow-none">
                6 Months
              </TabsTrigger>
              <TabsTrigger value="long_term" className="text-[10px] px-1 sm:px-2 py-0.5 rounded-sm data-[state=active]:bg-background/40 data-[state=active]:shadow-none">
                All Time
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={timeRange}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col"
          >
            <div className="flex items-center gap-2 sm:gap-3 px-1 sm:px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-3 sm:w-4 text-center hidden xs:inline-block">#</span>
              <span className="flex-1 min-w-0">Artist</span>
              <span className="w-12 sm:w-16 text-right shrink-0">Pop</span>
            </div>

            {artists.slice(0, 10).map((artist, idx) => (
              <motion.div
                key={artist.id || idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25, delay: idx * 0.015 }}
                className="flex items-center gap-2 sm:gap-3 py-2.5 px-1 sm:px-2 border-b border-border/10 liquid-glass-row group"
              >
                <div className="w-3 sm:w-4 text-center font-mono text-[10px] sm:text-xs text-muted-foreground group-hover:text-secondary transition-colors shrink-0 hidden xs:inline-block">
                  {idx + 1}
                </div>

                <div className="h-10 w-10 sm:h-12 sm:w-12 overflow-hidden shrink-0 bg-muted/80 relative rounded-sm">
                  <img
                    src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                    alt={artist.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  {/* Subtle inner border for sharp CLI look */}
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-2 sm:gap-4">
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-mono text-[11px] sm:text-sm font-semibold truncate group-hover:text-secondary transition-colors cursor-pointer" onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}>
                        {artist.name}
                      </h4>
                    </div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground truncate font-mono mt-0.5 capitalize">
                      {artist.genres?.[0] || "Artist"}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-3 shrink-0">
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-0.5 sm:p-1" onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        View Artist Profile
                      </TooltipContent>
                    </Tooltip>
                    <div className="flex items-center justify-end gap-1 sm:gap-1.5 w-10 sm:w-16">
                      <Flame className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-accent opacity-70 group-hover:opacity-100 transition-opacity hidden xs:inline-block" />
                      <span className="text-[9px] sm:text-xs font-mono text-muted-foreground group-hover:text-accent transition-colors">
                        {artist.popularity}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
