"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Heart, UserCheck, ExternalLink, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSavedTracks, useFollowedArtists } from "@/lib/api-hooks";
import { motion } from "motion/react";

interface LibraryAndSavedProps {
  isDemo?: boolean;
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export function LibraryAndSaved({ isDemo }: LibraryAndSavedProps) {
  const { data: savedTracksData, isLoading: loadingSaved } = useSavedTracks(isDemo);
  const { data: followedArtistsData, isLoading: loadingArtists } = useFollowedArtists(isDemo);

  const savedTracks = savedTracksData?.items || [];
  const followedArtists = followedArtistsData?.artists?.items || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
      {/* Liked / Saved Songs Data Table */}
      <Card className="shadow-none border-none bg-transparent">
        <CardHeader className="p-0 pb-3 border-b border-border/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-destructive">
                <Heart className="h-4 w-4 fill-destructive" />
                <span>Liked Songs Collection</span>
                {loadingSaved && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                {savedTracksData?.total ? `${savedTracksData.total} songs in library` : "Saved library tracks"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 bg-destructive/5 text-destructive font-mono text-[9px] sm:text-[10px] rounded-sm">
              /v1/me/tracks
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-4 text-center">#</span>
              <span className="flex-1 min-w-0">Track</span>
              <span className="w-12 text-right shrink-0">Time</span>
            </div>
            {savedTracks.slice(0, 10).map((item, idx) => (
              <motion.div
                key={item.track?.id || idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group"
              >
                <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-destructive transition-colors shrink-0">
                  {idx + 1}
                </div>

                <div className="h-9 w-9 sm:h-10 sm:w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-sm">
                  <img
                    src={item.track?.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300"}
                    alt={item.track?.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <h4 className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-destructive transition-colors cursor-pointer" onClick={() => window.open(item.track?.external_urls?.spotify || "#", "_blank")}>
                      {item.track?.name}
                    </h4>
                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate font-mono mt-0.5">
                      {item.track?.artists?.map((a) => a.name).join(", ")}
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-3 shrink-0">
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1" onClick={() => window.open(item.track?.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Play on Spotify
                      </TooltipContent>
                    </Tooltip>
                    <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-12 text-right">
                      {formatDuration(item.track?.duration_ms || 0)}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Followed Artists Data Table */}
      <Card className="shadow-none border-none bg-transparent">
        <CardHeader className="p-0 pb-3 border-b border-border/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                <UserCheck className="h-4 w-4" />
                <span>Followed Artists</span>
                {loadingArtists && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                {followedArtistsData?.artists?.total ? `${followedArtistsData.artists.total} artists followed` : "Creators you follow"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-primary/40 bg-primary/5 text-primary font-mono text-[9px] sm:text-[10px] rounded-sm">
              /v1/me/following
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-4 text-center">#</span>
              <span className="flex-1 min-w-0">Artist</span>
              <span className="w-20 text-right shrink-0">Followers</span>
            </div>
            {followedArtists.slice(0, 10).map((artist, idx) => (
              <motion.div
                key={artist.id || idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group"
              >
                <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                  {idx + 1}
                </div>

                <div className="h-9 w-9 sm:h-10 sm:w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-sm">
                  <img
                    src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                    alt={artist.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <h4 className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-primary transition-colors cursor-pointer" onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}>
                      {artist.name}
                    </h4>
                    <p className="text-[10px] sm:text-xs font-mono text-muted-foreground capitalize truncate mt-0.5">
                      {artist.genres?.[0] || "Artist"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1" onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        View Artist Profile
                      </TooltipContent>
                    </Tooltip>
                    <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-20 text-right truncate">
                      {(artist.followers?.total || 0).toLocaleString()}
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
