"use client";

import React, { useEffect, useState } from "react";
import { ObsessionChart } from "@/components/obsession-chart";
import { motion, AnimatePresence } from "motion/react";
import { X, ExternalLink, Disc3, Clock, Trophy, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useSession } from "next-auth/react";
import { DateRangeFilter } from "@/shared/types";
import { honoClient } from "@/lib/hono-client";

interface ArtistDeepDiveProps {
  artistName: string | null;
  isDataInDatabase: boolean;
  dateRange: DateRangeFilter | null;
  onClose: () => void;
}

export function ArtistDeepDive({ artistName, isDataInDatabase, dateRange, onClose }: ArtistDeepDiveProps) {
  const { data: session } = useSession();
  const [data, setData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isDataInDatabase || !artistName) return;

    let isMounted = true;

    // Pure Server API GET Call (Zero Client Extraction)
    const fetchArtistData = async () => {
      setIsLoading(true);
      try {
        const userObj = session?.user as Record<string, unknown> | undefined;
        const userId = (userObj?.id as string) || session?.user?.email || undefined;
        const res = await honoClient.api.vault["artist-dive"].$get({
          query: { artistName, userId },
        });

        let currentData: any = null;
        if (res.ok) {
          currentData = await res.json();
          if (isMounted) {
            setData(currentData);
            setIsLoading(false);
          }
        }

        // Background Auto-Enrichment for missing artist photo, followers, genres, or real Spotify URI
        const accessToken = (session as any)?.accessToken;
        const initialUri = currentData?.spotifyUri || "";
        const cleanId = initialUri.replace("spotify:artist:", "").trim();

        const needsEnrichment =
          !initialUri ||
          initialUri.startsWith("local:") ||
          cleanId.length !== 22 ||
          !currentData?.imageUrl ||
          !currentData?.followers ||
          !currentData?.genres?.length;

        if (needsEnrichment && isMounted) {
          const endpoint = cleanId && cleanId.length === 22 && !cleanId.startsWith("local:")
            ? `/api/spotify/artist-image?id=${encodeURIComponent(cleanId)}`
            : `/api/spotify/artist-image?artist=${encodeURIComponent(artistName)}`;

          const apiRes = await fetch(endpoint, accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {});
          if (apiRes.ok && isMounted) {
            const apiData = await apiRes.json();
            if (apiData && !apiData.error) {
              setData((prev: any) => ({
                ...(prev || currentData || {}),
                id: apiData.id || prev?.id,
                imageUrl: apiData.imageUrl || prev?.imageUrl,
                genres: (prev?.genres && prev.genres.length > 0) ? prev.genres : (apiData.genres || prev?.genres),
                followers: apiData.followers || prev?.followers,
                spotifyUri: (apiData.spotifyUri && !apiData.spotifyUri.startsWith("local:")) ? apiData.spotifyUri : (prev?.spotifyUri || apiData.spotifyUri),
              }));
            }
          }
        }
      } catch (err) {
        console.error("Failed to load server artist deep dive:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchArtistData();

    return () => {
      isMounted = false;
    };
  }, [artistName, isDataInDatabase, dateRange, session]);

  if (!artistName) return null;

  const rawUri = data?.spotifyUri || "";
  const cleanId = rawUri.replace("spotify:artist:", "").trim();
  const spotifyArtistId =
    cleanId && cleanId.length === 22 && !cleanId.startsWith("local:") ? cleanId : (data?.id && data.id.length === 22 ? data.id : null);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-hidden">
        {/* Backdrop blur */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="w-full max-w-4xl max-h-[90vh] overflow-y-auto custom-scrollbar relative z-10 liquid-glass rounded-2xl shadow-2xl border border-white/15 bg-[#1d2021]/95 text-foreground"
        >
          {/* Header */}
          <div className="sticky top-0 z-20 flex items-center justify-between p-4 sm:p-6 border-b border-white/10 bg-[#282828]/95 backdrop-blur-md">
            <div className="flex items-center gap-4 min-w-0">
              {/* Artist Avatar Frame */}
              <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-full overflow-hidden bg-black/50 border border-white/15 shrink-0 flex items-center justify-center shadow-lg group">
                {data?.imageUrl ? (
                  <img
                    src={data.imageUrl}
                    alt={artistName}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Disc3 className="h-8 w-8 text-primary/50 animate-spin-slow" />
                )}
              </div>

              {/* Title & Followers */}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-2xl font-mono font-bold text-primary truncate">
                    {artistName}
                  </h2>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  {spotifyArtistId ? (
                    <a
                      href={`https://open.spotify.com/artist/${spotifyArtistId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 text-xs font-mono"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </div>

                {/* Genres & Stats Badges */}
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {data?.genres?.slice(0, 3).map((genre: string) => (
                    <Badge
                      key={genre}
                      className="text-[9px] font-mono capitalize bg-primary text-primary-foreground font-bold border-primary px-2 py-0.5"
                    >
                      {genre}
                    </Badge>
                  ))}
                  {data?.followers ? (
                    <Badge className="bg-white/5 border-white/10 text-muted-foreground font-mono text-[9px] px-2 py-0.5">
                      {data.followers.toLocaleString()} Spotify Followers
                    </Badge>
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

          {/* Spotify Embed Player for Artist */}
          {spotifyArtistId && (
            <div className="bg-black/40 border-b border-white/10 p-3 sm:px-6">
              <div className="rounded-xl overflow-hidden shadow-inner border border-white/5 min-h-[152px] bg-black/60 relative">
                <iframe
                  key={spotifyArtistId}
                  src={`https://open.spotify.com/embed/artist/${spotifyArtistId}?utm_source=generator&theme=0`}
                  width="100%"
                  height="152"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  className="rounded-xl relative z-10 w-full"
                  title={`Spotify Embed Player - ${artistName}`}
                />
              </div>
            </div>
          )}

          <div className="p-4 sm:p-6 space-y-6">
            {/* Top Row Aggregate Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                  <Trophy className="h-3 w-3 text-primary" /> Total Plays
                </span>
                <p className="text-lg font-mono font-bold text-foreground">
                  {data?.totalPlays?.toLocaleString() || 0} plays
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
                  {data?.topTracks?.length || 0} tracks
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
                  {!isLoading && (!data?.topTracks || data.topTracks.length === 0) && (
                    <p className="text-xs font-mono text-muted-foreground py-4 text-center">
                      No tracks found in this time range.
                    </p>
                  )}
                  {data?.topTracks?.map((track: any, idx: number) => (
                    <div
                      key={track.name + idx}
                      className="p-2.5 rounded-lg bg-black/20 border border-white/5 flex items-center justify-between hover:bg-white/5 transition-colors gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs text-muted-foreground/60 w-4 text-center">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-foreground truncate">
                            {track.name}
                          </p>
                          <p className="font-mono text-[9px] text-muted-foreground">
                            {(track.ms / 3600000).toFixed(1)} hrs listened
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-primary shrink-0">
                        {track.plays?.toLocaleString() || 0} plays
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Albums by Plays */}
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
                  <Disc3 className="h-4 w-4 text-accent" />
                  <span>Top Albums</span>
                </h4>

                <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto custom-scrollbar pr-1">
                  {!isLoading && (!data?.topAlbums || data.topAlbums.length === 0) && (
                    <p className="text-xs font-mono text-muted-foreground py-4 text-center">
                      No albums found in this time range.
                    </p>
                  )}
                  {data?.topAlbums?.map((album: any, idx: number) => (
                    <div
                      key={album.name + idx}
                      className="p-2.5 rounded-lg bg-black/20 border border-white/5 flex items-center justify-between hover:bg-white/5 transition-colors gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs text-muted-foreground/60 w-4 text-center">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-foreground truncate">
                            {album.name}
                          </p>
                          <p className="font-mono text-[9px] text-muted-foreground">
                            {(album.ms / 3600000).toFixed(1)} hrs listened
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-accent shrink-0">
                        {album.plays?.toLocaleString() || 0} plays
                      </span>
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
