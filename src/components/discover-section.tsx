"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Flame, Sparkles, ExternalLink, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFeaturedPlaylists, useNewReleases } from "@/lib/api-hooks";
import { motion } from "motion/react";

interface DiscoverSectionProps {
  isDemo?: boolean;
}

export function DiscoverSection({ isDemo }: DiscoverSectionProps) {
  const { data: featured, isLoading: loadingFeatured } = useFeaturedPlaylists(isDemo);
  const { data: newReleases, isLoading: loadingReleases } = useNewReleases(isDemo);

  const featuredPlaylists = featured?.playlists?.items || [];
  const albums = newReleases?.albums?.items || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
      {/* 1. New Album Releases Data Table */}
      <Card className="shadow-none border-none bg-transparent">
        <CardHeader className="p-0 pb-3 border-b border-border/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-destructive">
                <Flame className="h-4 w-4" />
                <span>New Album Drops</span>
                {loadingReleases && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                Latest album and EP releases across global catalog
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 bg-destructive/5 text-destructive font-mono text-[9px] sm:text-[10px] rounded-sm">
              /v1/browse/new-releases
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-4 text-center">#</span>
              <span className="flex-1 min-w-0">Album</span>
              <span className="w-24 text-right shrink-0">Released</span>
            </div>
            {albums.slice(0, 10).map((album: any, idx: number) => (
              <motion.div
                key={album.id || idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group"
              >
                <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-destructive transition-colors shrink-0">
                  {idx + 1}
                </div>

                <div className="h-10 w-10 sm:h-12 sm:w-12 overflow-hidden shrink-0 bg-muted/80 relative rounded-sm">
                  <img
                    src={album.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                    alt={album.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <h5 className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-destructive transition-colors cursor-pointer" onClick={() => window.open(album.external_urls?.spotify || "#", "_blank")}>
                      {album.name}
                    </h5>
                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate font-mono mt-0.5">
                      {album.artists?.map((a: any) => a.name).join(", ")}
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-3 shrink-0">
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1" onClick={() => window.open(album.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Open Album on Spotify
                      </TooltipContent>
                    </Tooltip>
                    <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground w-24 text-right truncate">
                      {album.release_date || "New"}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2. Featured Playlists Data Table */}
      <Card className="shadow-none border-none bg-transparent">
        <CardHeader className="p-0 pb-3 border-b border-border/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                <Sparkles className="h-4 w-4" />
                <span>Featured Playlists</span>
                {loadingFeatured && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono truncate max-w-[200px] sm:max-w-xs">
                {featured?.message || "Curated editorial selections from Spotify"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-accent/40 bg-accent/5 text-accent font-mono text-[9px] sm:text-[10px] rounded-sm">
              /v1/browse/featured-playlists
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-4 text-center">#</span>
              <span className="flex-1 min-w-0">Playlist</span>
              <span className="w-16 text-right shrink-0">Tracks</span>
            </div>
            {featuredPlaylists.slice(0, 10).map((pl: any, idx: number) => (
              <motion.div
                key={pl.id || idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group"
              >
                <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent transition-colors shrink-0">
                  {idx + 1}
                </div>

                <div className="h-10 w-10 sm:h-12 sm:w-12 overflow-hidden shrink-0 bg-muted/80 relative rounded-sm">
                  <img
                    src={pl.images?.[0]?.url || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300"}
                    alt={pl.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <h5 className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-accent transition-colors cursor-pointer" onClick={() => window.open(pl.external_urls?.spotify || "#", "_blank")}>
                      {pl.name}
                    </h5>
                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate font-mono mt-0.5">
                      By {pl.owner?.display_name || "Spotify"}
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-3 shrink-0">
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1" onClick={() => window.open(pl.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Open Playlist on Spotify
                      </TooltipContent>
                    </Tooltip>
                    <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right">
                      {pl.tracks?.total ? `${pl.tracks.total}` : "-"}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
