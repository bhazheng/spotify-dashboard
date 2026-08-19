"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, ExternalLink, Flame, Loader2 } from "lucide-react";
import { useTopArtists } from "@/lib/api-hooks";
import { motion, AnimatePresence } from "motion/react";

interface TopArtistsProps {
  isDemo?: boolean;
}

export function TopArtists({ isDemo }: TopArtistsProps) {
  const [timeRange, setTimeRange] = useState<"short_term" | "medium_term" | "long_term">("medium_term");
  const { data: artists = [], isLoading } = useTopArtists(timeRange, isDemo);

  return (
    <Card className="border-border/80 bg-card">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2">
              <User className="h-4 w-4 text-secondary" />
              <span>Top Artists</span>
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground ml-1.5" />}
            </CardTitle>
            <CardDescription className="text-xs font-mono">
              Your most listened to musical creators
            </CardDescription>
          </div>

          <Tabs
            value={timeRange}
            onValueChange={(val) => setTimeRange(val as any)}
            className="w-full sm:w-auto"
          >
            <TabsList className="grid grid-cols-3 bg-muted/60 h-8 p-1 font-mono text-[11px]">
              <TabsTrigger value="short_term" className="text-[11px] px-2 py-1">
                4 Weeks
              </TabsTrigger>
              <TabsTrigger value="medium_term" className="text-[11px] px-2 py-1">
                6 Months
              </TabsTrigger>
              <TabsTrigger value="long_term" className="text-[11px] px-2 py-1">
                All Time
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent>
        <AnimatePresence mode="wait">
          <motion.div
            key={timeRange}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-2 sm:grid-cols-3 gap-3"
          >
            {artists.map((artist, idx) => (
              <motion.div
                key={artist.id || idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.025 }}
                className="flex flex-col items-center p-3 rounded-lg bg-background/50 border border-border/80 hover:border-secondary/40 transition-colors group relative text-center"
              >
                <div className="absolute top-2 left-2 text-[10px] font-mono font-bold text-muted-foreground group-hover:text-secondary transition-colors">
                  #{idx + 1}
                </div>

                <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden shrink-0 border border-border bg-muted/80 my-1 shadow-sm">
                  <img
                    src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                    alt={artist.name}
                    className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                </div>

                <div className="w-full mt-2">
                  <div className="flex items-center justify-center gap-1">
                    <h4 className="font-semibold text-xs truncate group-hover:text-secondary transition-colors max-w-[110px]">
                      {artist.name}
                    </h4>
                    <a
                      href={artist.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <p className="text-[10px] font-mono text-muted-foreground truncate capitalize mt-0.5">
                    {artist.genres?.[0] || "Artist"}
                  </p>

                  <div className="flex items-center justify-center gap-1 text-[10px] font-mono text-muted-foreground/80 mt-1">
                    <Flame className="h-3 w-3 text-accent" />
                    <span>{artist.popularity} Pop</span>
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
