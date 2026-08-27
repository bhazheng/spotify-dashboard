"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { History, ListMusic, ExternalLink, Loader2, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRecentlyPlayed, usePlaylists } from "@/lib/api-hooks";
import { useAudioPreview } from "@/lib/audio-preview-context";
import { motion } from "motion/react";

function timeAgo(dateString: string) {
  const diff = Date.now() - new Date(dateString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function HistoryAndPlaylists() {
  const { data: recentTracks = [], isLoading: loadingRecent } = useRecentlyPlayed();
  const { data: playlists = [], isLoading: loadingPlaylists } = usePlaylists();
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  const validPlaylists = Array.isArray(playlists) ? playlists.filter(Boolean) : [];
  const validRecentTracks = Array.isArray(recentTracks) ? recentTracks.filter(item => item && item.track) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
      {/* Recently Played History Data Table */}
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
        <CardHeader className="p-0 pb-3 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                <History className="h-4 w-4" />
                <span>Recently Played</span>
                {loadingRecent && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
                Playback timeline (Click art for audio preview)
              </CardDescription>
            </div>
            <Badge className="bg-primary text-primary-foreground border border-primary font-mono text-[8px] font-bold px-1.5 py-0 shadow-sm shadow-primary/25">
              /v1/me/player/recently-played
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
            <span className="w-4 text-center">#</span>
            <span className="flex-1 min-w-0">Track & Artist</span>
            <span className="w-16 text-right shrink-0">Played</span>
          </div>

          <div className="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
            {validRecentTracks.length === 0 && !loadingRecent ? (
              <div className="py-12 text-center space-y-2 text-muted-foreground font-mono text-xs">
                <p className="font-bold text-foreground">No recent streams recorded.</p>
                <p className="text-[10px] text-muted-foreground/70">
                  Play any song on your Spotify app to see your live listening history appear here.
                </p>
              </div>
            ) : (
              validRecentTracks.map((item, idx) => {
                const track = item.track;
                const isThisPlaying = isPlaying && playingTrackId === track?.id;
                const previewUrl = (track as { preview_url?: string | null })?.preview_url || undefined;
                const coverUrl =
                  track?.album?.images?.[0]?.url ||
                  "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300";

                return (
                  <motion.div
                    key={`${track?.id || "track"}-${item.played_at || idx}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: idx * 0.015 }}
                    className={`flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group ${
                      isThisPlaying ? "bg-accent/15 border border-accent/40" : ""
                    }`}
                  >
                    <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent transition-colors shrink-0">
                      {idx + 1}
                    </div>

                    <div
                      className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm cursor-pointer"
                      onClick={() => track?.id && toggleTrack(track.id, previewUrl)}
                    >
                      <img
                        src={coverUrl}
                        alt={track?.name}
                        className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                      />
                      <div
                        className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                          isThisPlaying ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        {isThisPlaying ? (
                          <div className="flex items-end gap-0.5 h-3">
                            <span className="w-0.5 bg-accent animate-eq-1" />
                            <span className="w-0.5 bg-accent animate-eq-2" />
                          </div>
                        ) : (
                          <Play className="h-3.5 w-3.5 text-white fill-white ml-0.5" />
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                      <div className="flex flex-col min-w-0">
                        <h4
                          className={`font-mono text-xs sm:text-sm font-medium truncate cursor-pointer transition-colors ${
                            isThisPlaying ? "text-accent font-bold" : "text-foreground group-hover:text-accent"
                          }`}
                          onClick={() => track?.id && toggleTrack(track.id, previewUrl)}
                        >
                          {track?.name}
                        </h4>
                        <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                          {track?.artists?.map((a) => a.name).join(", ")}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Tooltip>
                          <TooltipTrigger
                            className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                            onClick={() => window.open(track?.external_urls?.spotify || "#", "_blank")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </TooltipTrigger>
                          <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                            Play on Spotify
                          </TooltipContent>
                        </Tooltip>
                        <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right truncate">
                          {timeAgo(item.played_at)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* User Playlists Data Table */}
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
        <CardHeader className="p-0 pb-3 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                <ListMusic className="h-4 w-4" />
                <span>Your Playlists</span>
                {loadingPlaylists && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
                Curated collections & library mixtapes
              </CardDescription>
            </div>
            <Badge className="bg-primary text-primary-foreground border border-primary font-mono text-[8px] font-bold px-1.5 py-0 shadow-sm shadow-primary/25">
              /v1/me/playlists
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
            <span className="w-4 text-center">#</span>
            <span className="flex-1 min-w-0">Playlist Name</span>
            <span className="w-16 text-right shrink-0">Tracks</span>
          </div>

          <div className="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
            {validPlaylists.length === 0 && !loadingPlaylists ? (
              <div className="py-12 text-center space-y-2 text-muted-foreground font-mono text-xs">
                <p className="font-bold text-foreground">No playlists found in your library.</p>
                <p className="text-[10px] text-muted-foreground/70">
                  Create or follow a playlist on Spotify to see it listed here.
                </p>
              </div>
            ) : (
              validPlaylists.map((playlist: any, idx: number) => {
                const playlistCover =
                  playlist?.images?.[0]?.url ||
                  "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300";
                const ownerName = playlist?.owner?.display_name || "Spotify";
                const spotifyUrl = playlist?.external_urls?.spotify || "#";

                return (
                  <motion.div
                    key={playlist?.id || idx}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: idx * 0.015 }}
                    className="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group"
                  >
                    <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                      {idx + 1}
                    </div>

                    <div className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm">
                      <img
                        src={playlistCover}
                        alt={playlist?.name || "Playlist"}
                        className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                      <div className="flex flex-col min-w-0">
                        <h4
                          className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-primary transition-colors cursor-pointer text-foreground"
                          onClick={() => window.open(spotifyUrl, "_blank")}
                        >
                          {playlist?.name || "Untitled Playlist"}
                        </h4>
                        <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                          {ownerName}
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
                            Open on Spotify
                          </TooltipContent>
                        </Tooltip>
                        <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right">
                          {playlist?.tracks?.total || 0}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
