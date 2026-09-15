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
  CheckCircle2,
  Laptop,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { useSession } from "next-auth/react";
import { DateRangeFilter } from "@/shared/types";
import { honoClient } from "@/lib/hono-client";

interface TrackDeepDiveProps {
  selectedTrack: { name: string; artist: string; uri?: string } | null;
  isDataInDatabase: boolean;
  dateRange: DateRangeFilter | null;
  onClose: () => void;
}

export function TrackDeepDive({ selectedTrack, isDataInDatabase, dateRange, onClose }: TrackDeepDiveProps) {
  const { data: session } = useSession();
  const [data, setData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Audio Preview State
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isDataInDatabase || !selectedTrack) return;

    let isMounted = true;

    // High-Speed Primary Key ID / URI Server API Query
    const fetchTrackData = async () => {
      setIsLoading(true);
      try {
        const userObj = session?.user as Record<string, unknown> | undefined;
        const userId = (userObj?.id as string) || session?.user?.email || undefined;
        const res = await honoClient.api.vault["track-dive"].$get({
          query: {
            trackName: selectedTrack.name,
            artistName: selectedTrack.artist,
            uri: selectedTrack.uri,
            id: selectedTrack.uri,
            userId,
          },
        });

        let currentData: any = null;
        if (res.ok) {
          currentData = await res.json();
          if (isMounted) {
            setData(currentData);
            setIsLoading(false);
          }
        }

        // Auto-Enrichment from Spotify Web API if image or preview URL or real Spotify URI is missing
        const accessToken = (session as any)?.accessToken;
        const initialUri = selectedTrack.uri || currentData?.spotifyUri || "";
        const cleanId = initialUri.replace("spotify:track:", "").trim();

        const needsEnrichment =
          !initialUri ||
          initialUri.startsWith("local:") ||
          cleanId.length !== 22 ||
          !currentData?.albumImageUrl ||
          !currentData?.audioPreviewUrl;

        if (needsEnrichment && isMounted) {
          const endpoint = cleanId && cleanId.length === 22 && !cleanId.startsWith("local:")
            ? `/api/spotify/track-preview?id=${encodeURIComponent(cleanId)}`
            : `/api/spotify/track-preview?track=${encodeURIComponent(selectedTrack.name)}&artist=${encodeURIComponent(selectedTrack.artist)}`;

          const apiRes = await fetch(endpoint, accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {});
          if (apiRes.ok && isMounted) {
            const apiData = await apiRes.json();
            if (apiData && !apiData.error) {
              setData((prev: any) => ({
                ...(prev || currentData || {}),
                id: apiData.id || prev?.id,
                albumImageUrl: apiData.albumImageUrl || prev?.albumImageUrl,
                audioPreviewUrl: apiData.audioPreviewUrl || prev?.audioPreviewUrl,
                albumName: (prev?.albumName && prev.albumName !== "Unknown Album") ? prev.albumName : (apiData.albumName || prev?.albumName),
                spotifyUri: (apiData.spotifyUri && !apiData.spotifyUri.startsWith("local:")) ? apiData.spotifyUri : (prev?.spotifyUri || apiData.spotifyUri),
              }));
            }
          }
        }
      } catch (err) {
        console.error("Failed to load server track deep dive:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchTrackData();

    return () => {
      isMounted = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.ontimeupdate = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current = null;
      }
      setIsPlaying(false);
      setAudioProgress(0);
    };
  }, [selectedTrack, isDataInDatabase, dateRange, session]);

  // Audio Playback Handler
  const toggleAudio = () => {
    if (!data?.audioPreviewUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio(data.audioPreviewUrl);
      audioRef.current.volume = 0.7;

      audioRef.current.ontimeupdate = () => {
        if (audioRef.current) {
          const pct = (audioRef.current.currentTime / (audioRef.current.duration || 30)) * 100;
          setAudioProgress(pct);
        }
      };

      audioRef.current.onended = () => {
        setIsPlaying(false);
        setAudioProgress(0);
      };

      audioRef.current.onerror = () => {
        setIsPlaying(false);
        setAudioProgress(0);
      };
    }

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Derive clean 22-character Spotify track ID for Embed Player and Direct Link
  const rawUri = data?.spotifyUri || selectedTrack?.uri || "";
  const cleanId = rawUri.replace("spotify:track:", "").trim();
  const spotifyTrackId =
    cleanId && cleanId.length === 22 && !cleanId.startsWith("local:") ? cleanId : (data?.id && data.id.length === 22 ? data.id : null);

  // Spotify IFrame Controller State
  const embedContainerRef = useRef<HTMLDivElement>(null);
  const spotifyEmbedControllerRef = useRef<any>(null);
  const [iFrameAPI, setIFrameAPI] = useState<any>(undefined);
  const [playerLoaded, setPlayerLoaded] = useState(false);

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
    if (!iFrameAPI || !spotifyTrackId) return;

    const spotifyUri = `spotify:track:${spotifyTrackId}`;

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
  }, [iFrameAPI, spotifyTrackId]);

  if (!selectedTrack) return null;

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
              {/* Album Art Frame */}
              <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden bg-black/50 border border-white/15 shrink-0 flex items-center justify-center shadow-lg group">
                {data?.albumImageUrl ? (
                  <img
                    src={data.albumImageUrl}
                    alt={selectedTrack.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <Disc3 className="h-8 w-8 text-accent/50 animate-spin-slow" />
                )}

                {/* Play Button Overlay if Preview is available */}
                {data?.audioPreviewUrl && (
                  <button
                    onClick={toggleAudio}
                    className="absolute inset-0 bg-black/50 hover:bg-black/60 transition-colors flex items-center justify-center text-accent"
                  >
                    {isPlaying ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 ml-0.5" />}
                  </button>
                )}
              </div>

              {/* Title & Artist */}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-mono font-bold text-accent truncate">
                    {selectedTrack.name}
                  </h2>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>

                <p className="text-xs sm:text-sm font-mono text-muted-foreground truncate mt-0.5">
                  {selectedTrack.artist} {data?.albumName ? `• ${data.albumName}` : ""}
                </p>

                {/* Spotify Link Pill */}
                {spotifyTrackId && (
                  <a
                    href={`https://open.spotify.com/track/${spotifyTrackId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[9px] font-mono bg-accent text-accent-foreground font-bold shadow-sm shadow-accent/25 border border-accent px-2.5 py-0.5 rounded-md hover:bg-accent/90 transition-colors mt-2"
                  >
                    <span>Open in Spotify</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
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

          {/* Spotify Embed Player */}
          {spotifyTrackId ? (
            <div className="bg-black/40 border-b border-white/10 p-3 sm:px-6">
              <div className="rounded-xl overflow-hidden shadow-inner border border-white/5 min-h-[152px] bg-black/60 relative">
                <iframe
                  key={spotifyTrackId}
                  src={`https://open.spotify.com/embed/track/${spotifyTrackId}?utm_source=generator&theme=0`}
                  width="100%"
                  height="152"
                  frameBorder="0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  className="rounded-xl relative z-10 w-full"
                  title={`Spotify Embed Player - ${selectedTrack.name}`}
                />
              </div>
            </div>
          ) : data?.audioPreviewUrl ? (
            <div className="bg-black/40 border-b border-white/5 p-3 px-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  onClick={toggleAudio}
                  className="h-8 px-3 rounded-lg bg-accent text-accent-foreground font-mono text-xs font-bold shadow-sm shadow-accent/25 hover:bg-accent/90 transition-all"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5 mr-1.5" /> Pause Preview
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 mr-1.5" /> Play 30s Preview
                    </>
                  )}
                </Button>

                <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                  <Volume2 className="h-3.5 w-3.5 text-accent" />
                  <span>30-second Official Spotify Audio Snippet</span>
                </div>
              </div>

              {/* Progress Track */}
              <div className="w-32 bg-white/10 h-1.5 rounded-full overflow-hidden hidden sm:block">
                <div
                  className="bg-accent h-full rounded-full transition-all duration-200"
                  style={{ width: `${audioProgress}%` }}
                />
              </div>
            </div>
          ) : null}

          {/* Body Content */}
          <div className="p-4 sm:p-6 space-y-6">
            {data ? (
              <>
                {/* 4 Stat Metric Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" /> Completion Rate
                    </span>
                    <p className="text-lg font-mono font-bold text-foreground">
                      {100 - data.skipRate}%
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-1">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                      <Laptop className="h-3 w-3 text-secondary" /> Top Platform
                    </span>
                    <p className="text-xs font-mono font-bold text-foreground truncate mt-1">
                      {data.topPlatform}
                    </p>
                  </div>
                </div>

                {/* Timeline Obsession Curve Chart */}
                {((data.progressionTimeline || data.monthlyTimeline || []).length > 0) && (
                  <div className="p-4 rounded-xl bg-black/20 border border-white/5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-accent" /> Monthly Listening Progression
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        First: {data.firstPlayed} • Latest: {data.lastPlayed}
                      </span>
                    </div>

                    <div className="h-44 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                        <AreaChart data={data.progressionTimeline || data.monthlyTimeline || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="gradTrack" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#fabd2f" stopOpacity={0.5} />
                              <stop offset="95%" stopColor="#fabd2f" stopOpacity={0} />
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
                            itemStyle={{ color: "#fabd2f" }}
                          />
                          <Area
                            type="monotone"
                            dataKey="plays"
                            name="Monthly Plays"
                            stroke="#fabd2f"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#gradTrack)"
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}


