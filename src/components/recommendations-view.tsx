"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Compass, Sparkles, ExternalLink, Play, Clock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useRecommendations, useTopTracks } from "@/lib/api-hooks";

interface RecommendationsViewProps {
  isDemo?: boolean;
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export function RecommendationsView({ isDemo }: RecommendationsViewProps) {
  const { data: topTracks = [] } = useTopTracks("short_term", isDemo);
  const seedIds = topTracks.slice(0, 5).map((t) => t.id).filter(Boolean);

  const { data: recommendationsData, isLoading } = useRecommendations(seedIds, isDemo);
  const recommendedTracks = recommendationsData?.tracks || [];

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg font-mono flex items-center gap-2">
              <Compass className="h-5 w-5 text-accent" />
              <span>Smart Recommendations</span>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
            </CardTitle>
            <CardDescription className="text-xs font-mono">
              Algorithmic track discovery seeded by your current top rotation
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-accent/40 text-accent font-mono text-[10px]">
            /v1/recommendations
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        {recommendedTracks.length === 0 && !isLoading ? (
          <div className="text-center py-8 text-sm font-mono text-muted-foreground">
            No recommendations generated yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {recommendedTracks.slice(0, 8).map((track: any) => (
              <div
                key={track.id}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-border/80 hover:border-accent/40 transition-colors group"
              >
                <div className="h-12 w-12 rounded overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300"}
                    alt={track.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h5 className="font-semibold text-xs truncate group-hover:text-accent transition-colors">
                      {track.name}
                    </h5>
                    <a
                      href={track.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate font-mono">
                    {track.artists?.map((a: any) => a.name).join(", ")}
                  </p>
                  <p className="text-[10px] text-muted-foreground/80 font-mono mt-0.5">
                    {formatDuration(track.duration_ms || 0)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
