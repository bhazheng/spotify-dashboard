"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Disc3, ExternalLink, Clock, Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useTopTracks } from "@/lib/api-hooks";
import { motion, AnimatePresence } from "motion/react";

interface TopTracksProps {
  isDemo?: boolean;
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export function TopTracks({ isDemo }: TopTracksProps) {
  const [timeRange, setTimeRange] = useState<"short_term" | "medium_term" | "long_term">("medium_term");
  const { data: tracks = [], isLoading } = useTopTracks(timeRange, isDemo);

  return (
    <Card className="border-border/80 bg-card">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-primary" />
              <span>Top Tracks</span>
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground ml-1.5" />}
            </CardTitle>
            <CardDescription className="text-xs font-mono">
              Your most frequently played songs across listening windows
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
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-2.5"
          >
            {tracks.map((track, idx) => (
              <motion.div
                key={track.id || idx}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.03 }}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-border/80 hover:border-primary/40 transition-colors group"
              >
                <div className="w-5 text-center font-mono text-xs font-bold text-muted-foreground group-hover:text-primary transition-colors">
                  {idx + 1}
                </div>

                <div className="h-11 w-11 rounded overflow-hidden shrink-0 border border-border bg-muted/80">
                  <img
                    src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                    alt={track.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-xs truncate group-hover:text-primary transition-colors">
                      {track.name}
                    </h4>
                    <a
                      href={track.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate font-mono">
                    {track.artists?.map((a) => a.name).join(", ")}
                  </p>
                </div>

                <div className="hidden sm:flex flex-col items-end gap-1 shrink-0 w-24">
                  <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    <span>{formatDuration(track.duration_ms || 0)}</span>
                  </div>
                  <div className="w-full flex items-center gap-1.5">
                    <Progress
                      value={track.popularity || 0}
                      className="h-1 bg-muted [&>div]:bg-primary"
                    />
                    <span className="text-[9px] font-mono text-muted-foreground w-4 text-right">
                      {track.popularity}
                    </span>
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
