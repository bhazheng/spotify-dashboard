"use client";

import React, { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Disc3, Album, Loader2, X, User, Clock, Trophy, ExternalLink } from "lucide-react";
import { getArtistDeepDive, ArtistDeepDiveData } from "@/lib/vault-db-artist-dive";
import { motion, AnimatePresence } from "motion/react";
import { ObsessionChart } from "@/components/obsession-chart";
import { useSession } from "next-auth/react";
import { DateRangeFilter } from "@/shared/types";

interface ArtistDeepDiveProps {
  artistName: string | null;
  isDataInDatabase: boolean;
  dateRange: DateRangeFilter | null;
  onClose: () => void;
}

export function ArtistDeepDive({ artistName, isDataInDatabase, dateRange, onClose }: ArtistDeepDiveProps) {
  const { data: session } = useSession();
  const [data, setData] = useState<ArtistDeepDiveData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isDataInDatabase || !artistName) return;

    let isMounted = true;

    // 1. Instant calculation from in-memory RAM (< 2ms, 0MB JSON serialization overhead)
    const renderInstant = async () => {
      try {
        const result = await getArtistDeepDive(
          artistName,
          dateRange?.start,
          dateRange?.end
        );

        if (isMounted) {
          setData(result);
          setIsLoading(false);
        }

        // 2. Non-blocking background API fetch to lightweight endpoint if image or genres are missing
        const accessToken = (session as any)?.accessToken;
        if (accessToken && (!result.imageUrl || !result.genres || result.genres.length === 0) && isMounted) {
          fetch(`/api/spotify/artist-image?artist=${encodeURIComponent(artistName)}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          })
            .then((res) => res.json())
            .then((details) => {
              if (isMounted && details && !details.error) {
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        imageUrl: details.imageUrl || prev.imageUrl,
                        genres: details.genres?.length > 0 ? details.genres : prev.genres,
                        followers: details.followers ?? prev.followers,
                        popularity: details.popularity ?? prev.popularity,
                        spotifyUri: details.spotifyUri || prev.spotifyUri,
                      }
                    : prev
                );
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        console.error("Failed to load artist deep dive:", err);
      }
    };

    renderInstant();

    return () => {
      isMounted = false;
    };
  }, [artistName, isDataInDatabase, dateRange, session]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!artistName) return null;

  const spotifyId = data?.spotifyUri ? data.spotifyUri.replace("spotify:artist:", "") : "";

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 pt-[8vh]">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/75 backdrop-blur-md cursor-pointer"
        />

        {/* Modal Content */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
          className="w-full max-w-4xl max-h-[88vh] overflow-y-auto custom-scrollbar relative z-10 liquid-glass rounded-2xl shadow-2xl border border-white/15 bg-[#1d2021]/95 text-foreground"
        >
          {/* Header Banner with Artist Avatar / Artwork */}
          <div className="sticky top-0 z-20 flex items-center justify-between p-4 sm:p-6 border-b border-white/10 bg-[#282828]/95 backdrop-blur-md">
            <div className="flex items-center gap-4 min-w-0">
              {/* Artist Avatar / Artwork */}
              <div className="relative h-14 w-14 sm:h-16 sm:w-16 rounded-xl overflow-hidden bg-black/40 border border-white/15 shrink-0 flex items-center justify-center shadow-lg">
                {data?.imageUrl ? (
                  <img
                    src={data.imageUrl}
                    alt={artistName}
                    className="h-full w-full object-cover transition-transform hover:scale-105 duration-300"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center bg-primary/10 text-primary">
                    <User className="h-7 w-7" />
                  </div>
                )}
              </div>

              {/* Title & Metadata Badges */}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-mono font-bold text-primary truncate">
                    {artistName}
                  </h2>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  {spotifyId ? (
                    <a
                      href={`https://open.spotify.com/artist/${spotifyId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 text-xs font-mono"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </div>

                {/* Genres & Stats Badges */}
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  {data?.genres?.slice(0, 3).map((genre) => (
                    <Badge
                      key={genre}
                      variant="outline"
                      className="text-[9px] font-mono capitalize border-primary/20 text-primary/80 bg-primary/5"
                    >
                      {genre}
                    </Badge>
                  ))}
                  {data?.followers ? (
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {data.followers.toLocaleString()} Spotify Followers
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground p-2 rounded-full hover:bg-white/5 transition-colors shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-4 sm:p-6 space-y-6">
            {/* Top Row Aggregate Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                  <Trophy className="h-3 w-3 text-primary" /> Total Plays
                </span>
                <p className="text-lg font-mono font-bold text-foreground">
                  {data?.totalPlays.toLocaleString() || 0} plays
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                  <Clock className="h-3 w-3 text-accent" /> Total Time Listened
                </span>
                <p className="text-lg font-mono font-bold text-foreground">
                  {data ? (data.totalMs / 3600000).toFixed(1) : 0} Hours
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1 col-span-2 sm:col-span-1">
                <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                  <Disc3 className="h-3 w-3 text-secondary" /> Unique Tracks
                </span>
                <p className="text-lg font-mono font-bold text-foreground">
                  {data?.topTracks.length || 0} tracks
                </p>
              </div>
            </div>

            {/* Obsession Velocity Chart */}
            <div className="rounded-xl overflow-hidden border border-white/5 bg-black/20">
              <ObsessionChart artistName={artistName} isDataInDatabase={isDataInDatabase} />
            </div>

            {/* Top Tracks & Top Albums Two-Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Most Played Tracks */}
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
                  <Disc3 className="h-4 w-4 text-secondary" />
                  <span>Most Played Tracks</span>
                </h4>

                <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto custom-scrollbar pr-1">
                  {!isLoading && data?.topTracks.length === 0 && (
                    <p className="text-xs font-mono text-muted-foreground py-4 text-center">
                      No tracks found in this time range.
                    </p>
                  )}
                  {data?.topTracks.map((track, idx) => (
                    <div
                      key={track.uri + idx}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 hover:border-secondary/30 transition-all group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[10px] font-mono text-muted-foreground w-4 text-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs sm:text-sm font-mono font-bold text-foreground truncate group-hover:text-secondary transition-colors">
                            {track.name}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end shrink-0 pl-2">
                        <span className="text-xs font-mono font-bold text-secondary">
                          {track.plays.toLocaleString()} plays
                        </span>
                        <span className="text-[9px] font-mono text-muted-foreground">
                          {(track.ms / 3600000).toFixed(1)} hours
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Most Played Albums */}
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
                  <Album className="h-4 w-4 text-accent" />
                  <span>Most Played Albums</span>
                </h4>

                <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto custom-scrollbar pr-1">
                  {!isLoading && data?.topAlbums.length === 0 && (
                    <p className="text-xs font-mono text-muted-foreground py-4 text-center">
                      No albums found in this time range.
                    </p>
                  )}
                  {data?.topAlbums.map((album, idx) => (
                    <div
                      key={album.name + idx}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 hover:border-accent/30 transition-all group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[10px] font-mono text-muted-foreground w-4 text-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs sm:text-sm font-mono font-bold text-foreground truncate group-hover:text-accent transition-colors">
                            {album.name}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end shrink-0 pl-2">
                        <span className="text-xs font-mono font-bold text-accent">
                          {album.plays.toLocaleString()} plays
                        </span>
                        <span className="text-[9px] font-mono text-muted-foreground">
                          {(album.ms / 3600000).toFixed(1)} hours
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
