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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
      {/* Recently Played History Data Table */}
      <Card className="shadow-none border-none bg-transparent">
        <CardHeader className="p-0 pb-3 border-b border-border/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                <History className="h-4 w-4" />
                <span>Recently Played</span>
                {loadingRecent && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                Recent track playback timeline
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-accent/40 bg-accent/5 text-accent font-mono text-[9px] sm:text-[10px] rounded-sm">
              /v1/me/player/recently-played
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20">
              <span className="w-4 text-center">#</span>
              <span className="flex-1 min-w-0">Track</span>
              <span className="w-16 text-right shrink-0">Played</span>
            </div>
            {recentTracks.slice(0, 10).map((item, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: idx * 0.015 }}
                className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group"
              >
                <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent transition-colors shrink-0">
                  {idx + 1}
                </div>

                <div className="h-9 w-9 sm:h-10 sm:w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-sm">
                  <img
                    src={item.track?.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                    alt={item.track?.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <h4 className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-accent transition-colors cursor-pointer" onClick={() => window.open(item.track?.external_urls?.spotify || "#", "_blank")}>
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
                    <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right truncate">
                      {timeAgo(item.played_at)}
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* User Playlists Data Table */}
      <Card className="shadow-none border-none bg-transparent">
        <CardHeader className="p-0 pb-3 border-b border-border/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                <ListMusic className="h-4 w-4" />
                <span>Your Playlists</span>
                {loadingPlaylists && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono">
                Curated collections & library mixtapes
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-primary/40 bg-primary/5 text-primary font-mono text-[9px] sm:text-[10px] rounded-sm">
              /v1/me/playlists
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
            {playlists.slice(0, 10).map((playlist: any, idx) => (
              <motion.div
                key={playlist.id || idx}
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
                    src={playlist.images?.[0]?.url || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300"}
                    alt={playlist.name}
                    className="h-full w-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                  />
                  <div className="absolute inset-0 border border-border/20 pointer-events-none rounded-sm"></div>
                </div>

                <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                  <div className="flex flex-col min-w-0">
                    <h4 className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-primary transition-colors cursor-pointer" onClick={() => window.open(playlist.external_urls?.spotify || "#", "_blank")}>
                      {playlist.name}
                    </h4>
                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate font-mono mt-0.5">
                      {playlist.owner?.display_name || "Spotify"}
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-3 shrink-0">
                    <Tooltip>
                      <TooltipTrigger className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1" onClick={() => window.open(playlist.external_urls?.spotify || "#", "_blank")}>
                        <ExternalLink className="h-3 w-3 sm:h-4 sm:w-4" />
                      </TooltipTrigger>
                      <TooltipContent className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
                        Open Playlist on Spotify
                      </TooltipContent>
                    </Tooltip>
                    <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right">
                      {playlist.tracks?.total || 0}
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
