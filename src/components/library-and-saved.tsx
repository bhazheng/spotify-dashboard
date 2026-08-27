"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Heart, UserCheck, ExternalLink, Loader2, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSavedTracks, useFollowedArtists } from "@/lib/api-hooks";
import { useAudioPreview } from "@/lib/audio-preview-context";
import { motion } from "motion/react";

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  return `${min}:${sec < 10 ? "0" : ""}${sec}`;
}

export function LibraryAndSaved() {
  const { data: savedTracksData, isLoading: loadingSaved } = useSavedTracks();
  const { data: followedArtistsData, isLoading: loadingArtists } = useFollowedArtists();
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  const savedTracks = savedTracksData?.items || [];
  const followedArtists = followedArtistsData?.artists?.items || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
      {/* Liked / Saved Songs Data Table */}
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
        <CardHeader className="p-0 pb-3 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-destructive">
                <Heart className="h-4 w-4 fill-destructive" />
                <span>Liked Songs Collection</span>
                {loadingSaved && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
                {savedTracksData?.total ? `${savedTracksData.total} saved tracks` : "Saved library tracks"}
              </CardDescription>
            </div>
            <Badge className="bg-[#fb4934] text-white border border-[#fb4934] font-mono text-[8px] font-bold px-1.5 py-0 shadow-sm">
              /v1/me/tracks
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
            <span className="w-4 text-center">#</span>
            <span className="flex-1 min-w-0">Track & Artist</span>
            <span className="w-12 text-right shrink-0">Time</span>
          </div>

          <div className="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
            {savedTracks.length === 0 && !loadingSaved ? (
              <div className="py-12 text-center space-y-2 text-muted-foreground font-mono text-xs">
                <p className="font-bold text-foreground">No liked songs found in library.</p>
                <p className="text-[10px] text-muted-foreground/70">
                  Like any song on Spotify to see your personal collection appear here.
                </p>
              </div>
            ) : (
              savedTracks.map((item, idx) => {
                const track = item.track;
                const isThisPlaying = isPlaying && playingTrackId === track?.id;
                const previewUrl = (track as { preview_url?: string | null })?.preview_url || undefined;
                const albumCover =
                  track?.album?.images?.[0]?.url ||
                  "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300";

                return (
                  <motion.div
                    key={`${track?.id || "saved"}-${idx}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2, delay: idx * 0.015 }}
                    className={`flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group ${
                      isThisPlaying ? "bg-destructive/15 border border-destructive/40" : ""
                    }`}
                  >
                    <div className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-destructive transition-colors shrink-0">
                      {idx + 1}
                    </div>

                    <div
                      className="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm cursor-pointer"
                      onClick={() => track?.id && toggleTrack(track.id, previewUrl)}
                    >
                      <img
                        src={albumCover}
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
                            <span className="w-0.5 bg-destructive animate-eq-1" />
                            <span className="w-0.5 bg-destructive animate-eq-2" />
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
                            isThisPlaying ? "text-destructive font-bold" : "text-foreground group-hover:text-destructive"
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
                        <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-12 text-right">
                          {formatDuration(track?.duration_ms || 0)}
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

      {/* Followed Artists Data Table */}
      <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg overflow-hidden">
        <CardHeader className="p-0 pb-3 border-b border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                <UserCheck className="h-4 w-4" />
                <span>Followed Artists</span>
                {loadingArtists && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
              </CardTitle>
              <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
                {followedArtistsData?.artists?.total ? `${followedArtistsData.artists.total} creators followed` : "Creators you follow"}
              </CardDescription>
            </div>
            <Badge className="bg-primary text-primary-foreground border border-primary font-mono text-[8px] font-bold px-1.5 py-0 shadow-sm shadow-primary/25">
              /v1/me/following
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 pt-3">
          <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
            <span className="w-4 text-center">#</span>
            <span className="flex-1 min-w-0">Artist</span>
            <span className="w-20 text-right shrink-0">Followers</span>
          </div>

          <div className="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
            {followedArtists.map((artist, idx: number) => {
              const artistImage =
                artist?.images?.[0]?.url ||
                "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300";
              const artistName = artist?.name || "Artist";
              const genresList = (artist as { genres?: string[] }).genres?.[0] || "Artist";
              const followersCount = (artist as { followers?: { total?: number } }).followers?.total || 0;
              const spotifyUrl = (artist as { external_urls?: { spotify: string } }).external_urls?.spotify || "#";

              return (
                <motion.div
                  key={(artist as { id?: string }).id || idx}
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
                      src={artistImage}
                      alt={artistName}
                      className="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                    <div className="flex flex-col min-w-0">
                      <h4
                        className="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-primary transition-colors cursor-pointer text-foreground"
                        onClick={() => window.open(spotifyUrl, "_blank")}
                      >
                        {artistName}
                      </h4>
                      <p className="text-[10px] sm:text-xs font-mono text-muted-foreground capitalize truncate mt-0.5">
                        {genresList}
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
                          View Artist Profile
                        </TooltipContent>
                      </Tooltip>
                      <span className="text-[10px] sm:text-xs font-mono text-muted-foreground w-20 text-right">
                        {followersCount.toLocaleString()}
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

