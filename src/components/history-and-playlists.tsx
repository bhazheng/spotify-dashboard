"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { History, ListMusic, ExternalLink, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRecentlyPlayed, usePlaylists } from "@/lib/api-hooks";
import { motion } from "motion/react";

interface HistoryAndPlaylistsProps {
  isDemo?: boolean;
}

function timeAgo(dateString: string) {
  const diff = Date.now() - new Date(dateString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function HistoryAndPlaylists({ isDemo }: HistoryAndPlaylistsProps) {
  const { data: recentTracks = [], isLoading: loadingRecent } = useRecentlyPlayed(isDemo);
  const { data: playlists = [], isLoading: loadingPlaylists } = usePlaylists(isDemo);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      {/* Recently Played History Grid */}
      <Card className="border-border/80 bg-card shadow-sm">
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
                <History className="h-4 w-4 text-accent" />
                <span>Recently Played</span>
                {loadingRecent && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                Recent track playback timeline
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
              /v1/me/player/recently-played
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {recentTracks.slice(0, 6).map((item, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border border-border/80 hover:border-accent/40 transition-colors group"
              >
                <div className="h-9 w-9 rounded-md overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={item.track?.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                    alt={item.track?.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="font-semibold text-xs truncate group-hover:text-accent transition-colors leading-tight">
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
                      {timeAgo(item.played_at)}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* User Playlists Grid */}
      <Card className="border-border/80 bg-card shadow-sm">
        <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
                <ListMusic className="h-4 w-4 text-primary" />
                <span>Your Playlists</span>
                {loadingPlaylists && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                Curated collections & library mixtapes
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-mono text-[9px] sm:text-[10px]">
              /v1/me/playlists
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {playlists.slice(0, 6).map((playlist: any, idx) => (
              <motion.div
                key={playlist.id || idx}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-background/50 border border-border/80 hover:border-primary/40 transition-colors group"
              >
                <div className="h-9 w-9 rounded-md overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={playlist.images?.[0]?.url || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300"}
                    alt={playlist.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="font-semibold text-xs truncate group-hover:text-primary transition-colors leading-tight">
                      {playlist.name}
                    </h4>
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5" onClick={() => window.open(playlist.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Open Playlist on Spotify
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <p className="text-[10px] text-muted-foreground truncate font-mono">
                      {playlist.owner?.display_name || "Spotify"}
                    </p>
                    <span className="text-[9px] font-mono text-muted-foreground/80 shrink-0">
                      {playlist.tracks?.total || 0} tracks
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
