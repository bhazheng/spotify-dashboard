"use client";

import React, { useEffect, useState, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Disc3,
  Loader2,
  X,
  Clock,
  Trophy,
  ExternalLink,
  Play,
  Pause,
  Volume2,
  Calendar,
  Sparkles,
  Music,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { useSession } from "next-auth/react";
import { DateRangeFilter } from "@/shared/types";
import { honoClient } from "@/lib/hono-client";

interface AlbumDeepDiveProps {
  selectedAlbum: { name: string; artist: string; id?: string } | null;
  isDataInDatabase: boolean;
  dateRange: DateRangeFilter | null;
  onClose: () => void;
}

export function AlbumDeepDive({ selectedAlbum, isDataInDatabase, dateRange, onClose }: AlbumDeepDiveProps) {
  const { data: session } = useSession();
  const [data, setData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Audio Preview State
  const [playingTrackUri, setPlayingTrackUri] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isDataInDatabase || !selectedAlbum) return;

    let isMounted = true;

    // High-Speed Primary Key ID / URI Server API Query
    const fetchAlbumData = async () => {
      setIsLoading(true);
      try {
        const userObj = session?.user as Record<string, unknown> | undefined;
        const userId = (userObj?.id as string) || session?.user?.email || undefined;
        const res = await honoClient.api.vault["album-dive"].$get({
          query: {
            albumName: selectedAlbum.name,
            artistName: selectedAlbum.artist,
            id: selectedAlbum.id || undefined,
            userId,
          },
        });
        if (res.ok) {
          const result = await res.json();
          if (isMounted) {
            setData(result);
            setIsLoading(false);
          }

          // Auto-Enrichment from Spotify Web API if album image is missing in database
          const accessToken = (session as any)?.accessToken;
          const cleanId = (selectedAlbum.id || result?.spotifyUri || "").replace("spotify:album:", "").trim();

          const needsEnrichment =
            !result.spotifyUri ||
            result.spotifyUri.startsWith("local:") ||
            !result.imageUrl;

          if (needsEnrichment && isMounted) {
            const endpoint = cleanId && cleanId.length === 22 && !cleanId.startsWith("local:")
              ? `/api/spotify/album-preview?id=${encodeURIComponent(cleanId)}`
              : `/api/spotify/album-preview?album=${encodeURIComponent(selectedAlbum.name)}&artist=${encodeURIComponent(selectedAlbum.artist)}`;

            fetch(endpoint, accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {})
              .then((r) => r.json())
              .then((apiData) => {
                if (isMounted && apiData && !apiData.error) {
                  setData((prev: any) =>
                    prev
                      ? {
                          ...prev,
                          imageUrl: prev.imageUrl || apiData.imageUrl,
                          releaseDate: (prev.releaseDate && prev.releaseDate !== "Unknown") ? prev.releaseDate : (apiData.releaseDate || prev.releaseDate),
                          spotifyUri: (apiData.spotifyUri && !apiData.spotifyUri.startsWith("local:")) ? apiData.spotifyUri : (prev.spotifyUri || apiData.spotifyUri),
                        }
                      : prev
                  );
                }
              })
              .catch(() => {});
          }
        }
      } catch (err) {
        console.error("Failed to load server album deep dive:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchAlbumData();

    return () => {
      isMounted = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current = null;
      }
      setPlayingTrackUri(null);
    };
  }, [selectedAlbum, isDataInDatabase, dateRange, session]);

  const playPreview = (url?: string, trackName?: string) => {
    if (!url) return;

    if (playingTrackUri === trackName && audioRef.current) {
      audioRef.current.pause();
      setPlayingTrackUri(null);
      return;
    }

    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.volume = 0.7;
      audioRef.current.onended = () => setPlayingTrackUri(null);
      audioRef.current.onerror = () => setPlayingTrackUri(null);
    }

    audioRef.current.src = url;
    audioRef.current.play().then(() => {
      setPlayingTrackUri(trackName || null);
    }).catch(() => {
      setPlayingTrackUri(null);
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Spotify IFrame Controller State
  const embedContainerRef = useRef<HTMLDivElement>(null);
  const spotifyEmbedControllerRef = useRef<any>(null);
  const [iFrameAPI, setIFrameAPI] = useState<any>(undefined);
  const [playerLoaded, setPlayerLoaded] = useState(false);

  const spotifyAlbumId = data?.spotifyUri ? data.spotifyUri.replace("spotify:album:", "") : (selectedAlbum?.id?.replace("spotify:album:", "") || "");

  // Load Spotify IFrame API Script
  useEffect(() => {
    if (typeof window === "undefined") return;

    const win = window as any;
    if (win.SpotifyIframeApi) {
      setIFrameAPI(win.SpotifyIframeApi);
      return;
    }

    win.onSpotifyIframeApiReady = (SpotifyIframeApi: any) => {
      win.SpotifyIframeApi = SpotifyIframeApi;
      setIFrameAPI(SpotifyIframeApi);
    };

    if (!document.getElementById("spotify-iframe-api")) {
      const script = document.createElement("script");
      script.id = "spotify-iframe-api";
      script.src = "https://open.spotify.com/embed/iframe-api/v1";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // Initialize and Update Controller
  useEffect(() => {
    if (!iFrameAPI || !spotifyAlbumId) return;

    const spotifyUri = `spotify:album:${spotifyAlbumId}`;

    if (spotifyEmbedControllerRef.current) {
      spotifyEmbedControllerRef.current.loadUri(spotifyUri);
      return;
    }

    const element = embedContainerRef.current;
    if (!element) return;

    const options = {
      width: "100%",
      height: "152",
      uri: spotifyUri,
    };

    iFrameAPI.createController(element, options, (spotifyEmbedController: any) => {
      spotifyEmbedController.addListener("ready", () => {
        setPlayerLoaded(true);
      });

      spotifyEmbedControllerRef.current = spotifyEmbedController;
    });

    return () => {
      if (spotifyEmbedControllerRef.current) {
        spotifyEmbedControllerRef.current.destroy?.();
        spotifyEmbedControllerRef.current = null;
      }
    };
  }, [iFrameAPI, spotifyAlbumId]);

  if (!selectedAlbum) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 pt-[8vh]">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/80 backdrop-blur-md cursor-pointer"
        />

        {/* Modal Content */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
          className="w-full max-w-3xl max-h-[88vh] overflow-y-auto custom-scrollbar relative z-10 liquid-glass rounded-2xl shadow-2xl border border-white/15 bg-[#1d2021]/95 text-foreground"
        >
          {/* Header */}
          <div className="sticky top-0 z-20 flex items-center justify-between p-4 sm:p-6 border-b border-white/10 bg-[#282828]/95 backdrop-blur-md">
            <div className="flex items-center gap-4 min-w-0">
              {/* Vinyl Cover Frame */}
              <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden bg-black/50 border border-white/15 shrink-0 flex items-center justify-center shadow-lg group">
                {data?.imageUrl ? (
                  <img
                    src={data.imageUrl}
                    alt={selectedAlbum.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Disc3 className="h-8 w-8 text-accent/50 animate-spin-slow" />
                )}
              </div>

              {/* Title & Artist */}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-mono font-bold text-accent truncate">
                    {selectedAlbum.name}
                  </h2>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>

                <p className="text-xs sm:text-sm font-mono text-muted-foreground truncate mt-0.5">
                  {selectedAlbum.artist}
                </p>

                <span className="text-[10px] font-mono text-muted-foreground block mt-1">
                  First Logged: {data?.firstPlayed} • Latest: {data?.lastPlayed}
                </span>
              </div>
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground h-9 w-9 shrink-0 rounded-full"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Spotify Embed Player for Album */}
          {spotifyAlbumId && (
            <div className="bg-black/40 border-b border-white/10 p-3 sm:px-6">
              <div className="rounded-xl overflow-hidden shadow-inner border border-white/5 min-h-[152px] bg-black/60 relative">
                <iframe
                  key={spotifyAlbumId}
                  src={`https://open.spotify.com/embed/album/${spotifyAlbumId}?utm_source=generator&theme=0`}
                  width="100%"
                  height="152"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  className="rounded-xl relative z-10 w-full"
                  title={`Spotify Embed Player - ${selectedAlbum.name}`}
                />
              </div>
            </div>
          )}

          {/* Body Content */}
          <div className="p-4 sm:p-6 space-y-6">
            {data ? (
              <>
                {/* 3 Metric Cards */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                      <Trophy className="h-3 w-3 text-accent" /> Total Streams
                    </span>
                    <p className="text-lg font-mono font-bold text-foreground">
                      {data.totalPlays.toLocaleString()} plays
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                      <Clock className="h-3 w-3 text-primary" /> Total Time
                    </span>
                    <p className="text-lg font-mono font-bold text-foreground">
                      {(data.totalMs / 3600000).toFixed(1)} Hours
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                      <Music className="h-3 w-3 text-secondary" /> Unique Tracks
                    </span>
                    <p className="text-lg font-mono font-bold text-foreground">
                      {(data.tracklist || []).length} songs
                    </p>
                  </div>
                </div>

                {/* Monthly Album Progression Chart */}
                {((data.monthlyProgression || data.monthlyTimeline || []).length > 0) && (
                  <div className="p-4 rounded-xl bg-black/20 border border-white/5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-accent" /> Monthly Album Listening Progression
                      </span>
                    </div>

                    <div className="h-40 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                        <AreaChart data={data.monthlyProgression || data.monthlyTimeline || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="gradAlbum" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#8ec07c" stopOpacity={0.5} />
                              <stop offset="95%" stopColor="#8ec07c" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                          <XAxis
                            dataKey="month"
                            tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            isAnimationActive={false}
                            contentStyle={{
                              backgroundColor: "rgba(0,0,0,0.85)",
                              borderColor: "rgba(255,255,255,0.1)",
                              borderRadius: "8px",
                              fontSize: "10px",
                              fontFamily: "monospace",
                              pointerEvents: "none",
                            }}
                            itemStyle={{ color: "#8ec07c" }}
                          />
                          <Area
                            type="monotone"
                            dataKey="plays"
                            name="Monthly Plays"
                            stroke="#8ec07c"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#gradAlbum)"
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Album Tracklist Ranking */}
                <div className="space-y-3">
                  <h4 className="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
                    <Disc3 className="h-4 w-4 text-accent" />
                    <span>Album Tracklist Breakdown</span>
                  </h4>

                  <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto custom-scrollbar pr-1">
                    {data.tracklist.map((track: any, idx: number) => (
                      <div
                        key={track.name + idx}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 hover:border-accent/30 transition-all group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-[10px] font-mono text-muted-foreground w-4 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs sm:text-sm font-mono font-bold text-foreground truncate group-hover:text-accent transition-colors">
                              {track.name}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 pl-2">
                          <div className="flex flex-col items-end">
                            <span className="text-xs font-mono font-bold text-accent">
                              {track.plays.toLocaleString()} plays
                            </span>
                            <span className="text-[9px] font-mono text-muted-foreground">
                              {(track.ms / 3600000).toFixed(1)}h
                            </span>
                          </div>

                          {track.audioPreviewUrl && (
                            <button
                              onClick={() => playPreview(track.audioPreviewUrl, track.name)}
                              className="w-7 h-7 rounded-lg bg-accent text-accent-foreground shadow-sm shadow-accent/25 hover:bg-accent/90 flex items-center justify-center transition-all"
                            >
                              {playingTrackUri === track.name ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5 ml-0.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}


