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
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
        <CardHeader className="p-0 pb-3 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-destructive">
                <Flame className="h-4 w-4" />
                <span>New Album Drops</span>
                {loadingReleases && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
                Latest album and EP releases across global catalog
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 bg-destructive/5 text-destructive font-mono text-[9px] sm:text-[10px]">
              /v1/browse/new-releases
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
            <span className="w-4 text-center">#</span>
            <span className="flex-1 min-w-0">Album & Artist</span>
            <span className="w-24 text-right shrink-0">Released</span>
          </div>

          <div className="max-h-[490px] overflow-y-auto pr-1 gruvbox-scrollbar mt-1 space-y-1">
            {albums.map((album, idx: number) => {
              const albumCover =
                album?.images?.[0]?.url ||
                "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300";
              const albumName = album?.name || "Album";
              const artistsList = (album as { artists?: { name: string }[] }).artists?.map((a) => a.name).join(", ") || "Artist";
              const releaseDate = (album as { release_date?: string }).release_date || "New";
              const spotifyUrl = (album as { external_urls?: { spotify: string } }).external_urls?.spotify || "#";

              return (
                <motion.div
                  key={(album as { id?: string }).id || idx}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: idx * 0.015 }}
                  className="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group"
                >
                  <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-destructive transition-colors shrink-0">
                    {idx + 1}
                  </div>

                  <div className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm">
                    <img
                      src={albumCover}
                      alt={albumName}
                      className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                    <div className="flex flex-col min-w-0">
                      <h5
                        className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-destructive transition-colors cursor-pointer text-foreground"
                        onClick={() => window.open(spotifyUrl, "_blank")}
                      >
                        {albumName}
                      </h5>
                      <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                        {artistsList}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Tooltip>
                        <TooltipTrigger
                          className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                          onClick={() => window.open(spotifyUrl, "_blank")}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </TooltipTrigger>
                        <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                          Open Album on Spotify
                        </TooltipContent>
                      </Tooltip>
                      <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground w-24 text-right truncate">
                        {releaseDate}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 2. Featured Playlists Data Table */}
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
        <CardHeader className="p-0 pb-3 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                <Sparkles className="h-4 w-4" />
                <span>Featured Playlists</span>
                {loadingFeatured && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono text-muted-foreground truncate max-w-[200px] sm:max-w-xs mt-0.5">
                {featured?.message || "Curated editorial selections from Spotify"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-accent/40 bg-accent/5 text-accent font-mono text-[9px] sm:text-[10px]">
              /v1/browse/featured-playlists
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
            <span className="w-4 text-center">#</span>
            <span className="flex-1 min-w-0">Playlist</span>
            <span className="w-16 text-right shrink-0">Tracks</span>
          </div>

          <div className="max-h-[490px] overflow-y-auto pr-1 gruvbox-scrollbar mt-1 space-y-1">
            {featuredPlaylists.map((pl, idx: number) => {
              const playlistCover =
                pl?.images?.[0]?.url ||
                "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300";
              const ownerName = (pl as { owner?: { display_name?: string } }).owner?.display_name || "Spotify";
              const spotifyUrl = (pl as { external_urls?: { spotify: string } }).external_urls?.spotify || "#";

              return (
                <motion.div
                  key={(pl as { id?: string }).id || idx}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: idx * 0.015 }}
                  className="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group"
                >
                  <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent transition-colors shrink-0">
                    {idx + 1}
                  </div>

                  <div className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm">
                    <img
                      src={playlistCover}
                      alt={pl?.name || "Playlist"}
                      className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                    <div className="flex flex-col min-w-0">
                      <h5
                        className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-accent transition-colors cursor-pointer text-foreground"
                        onClick={() => window.open(spotifyUrl, "_blank")}
                      >
                        {pl?.name}
                      </h5>
                      <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                        By {ownerName}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Tooltip>
                        <TooltipTrigger
                          className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                          onClick={() => window.open(spotifyUrl, "_blank")}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </TooltipTrigger>
                        <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                          Open Playlist on Spotify
                        </TooltipContent>
                      </Tooltip>
                      <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right">
                        {pl?.tracks?.total ? `${pl.tracks.total}` : "-"}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
