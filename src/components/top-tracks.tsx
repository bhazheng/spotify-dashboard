"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Disc3, Clock, ExternalLink, Loader2 } from "lucide-react";
import { useTopTracks } from "@/lib/api-hooks";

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
    <Card className="border-border bg-card">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-mono flex items-center gap-2">
              <Disc3 className="h-5 w-5 text-secondary" />
              <span>Top Tracks</span>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
            </CardTitle>
            <CardDescription className="text-xs font-mono">
              Most streamed tracks with audio popularity index
            </CardDescription>
          </div>

          <Tabs
            value={timeRange}
            onValueChange={(v) => setTimeRange(v as any)}
            className="w-full sm:w-auto"
          >
            <TabsList className="grid grid-cols-3 bg-muted border border-border">
              <TabsTrigger value="short_term" className="text-[11px] font-mono">
                4 Weeks
              </TabsTrigger>
              <TabsTrigger value="medium_term" className="text-[11px] font-mono">
                6 Months
              </TabsTrigger>
              <TabsTrigger value="long_term" className="text-[11px] font-mono">
                All Time
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent>
        {tracks.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-sm font-mono text-muted-foreground">
            No top tracks found for this period.
          </div>
        ) : (
          <div className="space-y-2.5">
            {tracks.map((track, idx) => (
              <div
                key={track.id}
                className="flex items-center gap-3.5 p-2.5 rounded-lg bg-background/60 border border-border hover:border-secondary/50 transition-colors group"
              >
                <div className="font-mono font-bold text-sm text-muted-foreground w-6 text-center">
                  #{idx + 1}
                </div>

                {/* Album Art */}
                <div className="h-12 w-12 rounded overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300&auto=format&fit=crop&q=80"}
                    alt={track.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                {/* Track Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm truncate group-hover:text-secondary transition-colors">
                      {track.name}
                    </h4>
                    <a
                      href={track.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <p className="text-xs text-muted-foreground truncate">
                    {track.artists?.map((a) => a.name).join(", ")} •{" "}
                    <span className="opacity-80">{track.album?.name}</span>
                  </p>
                </div>

                {/* Stats: Popularity & Duration */}
                <div className="hidden sm:flex items-center gap-4 text-right shrink-0">
                  <div className="w-20">
                    <div className="text-[10px] font-mono text-muted-foreground mb-1">
                      Pop: {track.popularity}%
                    </div>
                    <Progress
                      value={track.popularity}
                      className="h-1 bg-muted [&>div]:bg-secondary"
                    />
                  </div>

                  <div className="flex items-center gap-1 text-xs font-mono text-muted-foreground w-12 justify-end">
                    <Clock className="h-3 w-3" />
                    <span>{formatDuration(track.duration_ms)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
