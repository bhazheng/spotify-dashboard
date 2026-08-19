"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Flame, Sparkles, ExternalLink, Disc, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFeaturedPlaylists, useNewReleases } from "@/lib/api-hooks";

interface DiscoverSectionProps {
  isDemo?: boolean;
}

export function DiscoverSection({ isDemo }: DiscoverSectionProps) {
  const { data: featured, isLoading: loadingFeatured } = useFeaturedPlaylists(isDemo);
  const { data: newReleases, isLoading: loadingReleases } = useNewReleases(isDemo);

  const featuredPlaylists = featured?.playlists?.items || [];
  const albums = newReleases?.albums?.items || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      {/* 1. New Album Releases (/v1/browse/new-releases) */}
      <Card className="border-border/80 bg-card shadow-sm">
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
                <Flame className="h-4 w-4 text-destructive" />
                <span>New Album Drops</span>
                {loadingReleases && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                Latest album and EP releases across global catalog
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 bg-destructive/10 text-destructive font-mono text-[9px] sm:text-[10px]">
              /v1/browse/new-releases
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {albums.slice(0, 4).map((album: any, idx: number) => (
              <div
                key={album.id || idx}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border border-border/80 hover:border-destructive/40 transition-colors group"
              >
                <div className="h-10 w-10 rounded-md overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={album.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                    alt={album.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h5 className="font-semibold text-xs truncate group-hover:text-destructive transition-colors leading-tight">
                      {album.name}
                    </h5>
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5" onClick={() => window.open(album.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Open Album on Spotify
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                    {album.artists?.map((a: any) => a.name).join(", ")}
                  </p>
                  <p className="text-[9px] text-muted-foreground/80 font-mono">
                    {album.release_date ? `Released ${album.release_date}` : "New Release"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2. Featured Playlists (/v1/browse/featured-playlists) */}
      <Card className="border-border/80 bg-card shadow-sm">
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent" />
                <span>Featured Playlists</span>
                {loadingFeatured && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono truncate max-w-[200px] sm:max-w-xs">
                {featured?.message || "Curated editorial selections from Spotify"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
              /v1/browse/featured-playlists
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {featuredPlaylists.slice(0, 4).map((pl: any, idx: number) => (
              <div
                key={pl.id || idx}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border border-border/80 hover:border-accent/40 transition-colors group"
              >
                <div className="h-10 w-10 rounded-md overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={pl.images?.[0]?.url || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300"}
                    alt={pl.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h5 className="font-semibold text-xs truncate group-hover:text-accent transition-colors leading-tight">
                      {pl.name}
                    </h5>
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5" onClick={() => window.open(pl.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Open Playlist on Spotify
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                    {pl.tracks?.total ? `${pl.tracks.total} tracks` : "Curated Playlist"}
                  </p>
                  <p className="text-[9px] text-muted-foreground/80 font-mono truncate">
                    By {pl.owner?.display_name || "Spotify"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
