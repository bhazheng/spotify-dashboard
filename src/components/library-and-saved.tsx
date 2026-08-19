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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      {/* Liked / Saved Songs Grid */}
      <Card className="border-border/80 bg-card shadow-sm">
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
                <Heart className="h-4 w-4 text-destructive fill-destructive" />
                <span>Liked Songs Collection</span>
                {loadingSaved && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                {savedTracksData?.total ? `${savedTracksData.total} songs in library` : "Saved library tracks"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 bg-destructive/10 text-destructive font-mono text-[9px] sm:text-[10px]">
              /v1/me/tracks
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {savedTracks.slice(0, 6).map((item, idx) => (
              <motion.div
                key={item.track?.id || idx}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border border-border/80 hover:border-destructive/40 transition-colors group"
              >
                <div className="h-9 w-9 rounded-md overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={item.track?.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300"}
                    alt={item.track?.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="font-semibold text-xs truncate group-hover:text-destructive transition-colors leading-tight">
                      {item.track?.name}
                    </h4>
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5" onClick={() => window.open(item.track?.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Play on Spotify
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <p className="text-[10px] text-muted-foreground truncate font-mono">
                      {item.track?.artists?.map((a) => a.name).join(", ")}
                    </p>
                    <span className="text-[9px] font-mono text-muted-foreground/80 shrink-0">
                      {formatDuration(item.track?.duration_ms || 0)}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Followed Artists Grid */}
      <Card className="border-border/80 bg-card shadow-sm">
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                <span>Followed Artists</span>
                {loadingArtists && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                {followedArtistsData?.artists?.total ? `${followedArtistsData.artists.total} artists followed` : "Creators you follow"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-mono text-[9px] sm:text-[10px]">
              /v1/me/following
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {followedArtists.slice(0, 6).map((artist, idx) => (
              <motion.div
                key={artist.id || idx}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border border-border/80 hover:border-primary/40 transition-colors group"
              >
                <div className="h-10 w-10 rounded-full overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                    alt={artist.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="font-semibold text-xs truncate group-hover:text-primary transition-colors leading-tight">
                      {artist.name}
                    </h4>
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5" onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        View Artist Profile
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground capitalize truncate mt-0.5">
                    {artist.genres?.[0] || "Artist"}
                  </p>
                  <p className="text-[9px] font-mono text-muted-foreground/80">
                    {(artist.followers?.total || 0).toLocaleString()} followers
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
