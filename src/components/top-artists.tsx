"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Users, ExternalLink, Loader2 } from "lucide-react";
import { useTopArtists } from "@/lib/api-hooks";

interface TopArtistsProps {
  isDemo?: boolean;
}

export function TopArtists({ isDemo }: TopArtistsProps) {
  const [timeRange, setTimeRange] = useState<"short_term" | "medium_term" | "long_term">("medium_term");
  const { data: artists = [], isLoading } = useTopArtists(timeRange, isDemo);

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-mono flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              <span>Top Artists</span>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
            </CardTitle>
            <CardDescription className="text-xs font-mono">
              Frequency ranking across your listening history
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
        {artists.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-sm font-mono text-muted-foreground">
            No top artists found for this period.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {artists.map((artist, idx) => (
              <div
                key={artist.id}
                className="flex items-center gap-3.5 p-3 rounded-lg bg-background/60 border border-border hover:border-primary/50 transition-colors group"
              >
                <div className="relative font-mono font-bold text-sm text-muted-foreground w-5 text-center">
                  #{idx + 1}
                </div>

                {/* Artist Image */}
                <div className="h-14 w-14 rounded-full overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop&q=80"}
                    alt={artist.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>

                {/* Artist Details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="font-semibold text-sm truncate group-hover:text-primary transition-colors">
                      {artist.name}
                    </h4>
                    <a
                      href={artist.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <div className="flex flex-wrap gap-1 mt-1">
                    {artist.genres?.slice(0, 2).map((genre) => (
                      <Badge
                        key={genre}
                        variant="secondary"
                        className="text-[10px] py-0 px-1.5 font-mono bg-muted text-muted-foreground"
                      >
                        {genre}
                      </Badge>
                    ))}
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground">
                      Pop: {artist.popularity}%
                    </span>
                    <Progress
                      value={artist.popularity}
                      className="h-1 bg-muted [&>div]:bg-primary"
                    />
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
