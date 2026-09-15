"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { Navbar } from "@/components/navbar";
import { VaultUploader, VaultStats } from "@/components/vault-uploader";

const VaultEnrichmentEngine = dynamic(() => import("@/components/vault-enrichment-engine").then(m => m.VaultEnrichmentEngine), { ssr: false });

import { getVaultInitialData } from "@/lib/vault-db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trophy, Clock, CalendarDays, Disc3, User, Loader2, Calendar, Trash2, LogIn, ShieldCheck, Database, RefreshCw } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { motion, AnimatePresence } from "motion/react";
import { useSession, signIn } from "next-auth/react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { useCurrentUser } from "@/lib/api-hooks";
import { honoClient } from "@/lib/hono-client";
import { ArtistRowItem } from "@/components/artist-row-item";
import { TrackRowItem } from "@/components/track-row-item";

// Dynamic code splitting for modal deep dives (Loads JS only when user clicks an artist/album/track)
const ArtistDeepDive = dynamic(() => import("@/components/artist-deep-dive").then(m => m.ArtistDeepDive), { ssr: false });
const TrackDeepDive = dynamic(() => import("@/components/track-deep-dive").then(m => m.TrackDeepDive), { ssr: false });
const AlbumDeepDive = dynamic(() => import("@/components/album-deep-dive").then(m => m.AlbumDeepDive), { ssr: false });
const MLSelector = dynamic(() => import("@/components/ml").then(m => m.MLSelector), { ssr: false });
const ProgressiveVaultAnalytics = dynamic(() => import("@/components/vault-stats").then(m => m.ProgressiveVaultAnalytics), { ssr: false });

const VAULT_STORAGE_KEY = "spotify_vault_cached_session";

export default function VaultPage() {
  const { data: session, status } = useSession();
  const isLoggedIn = !!session?.user;
  const isLoadingSession = status === "loading";
  const { data: currentUserProfile } = useCurrentUser();
  const userId = (session?.user as any)?.id || session?.user?.email || null;

  // Helper to compute available years from date strings
  const computeYears = (firstDate: string, lastDate: string): number[] => {
    const startYr = firstDate && firstDate !== "Unknown" ? new Date(firstDate).getFullYear() : new Date().getFullYear();
    const endYr = lastDate && lastDate !== "Unknown" ? new Date(lastDate).getFullYear() : new Date().getFullYear();
    const years: number[] = [];
    for (let y = Math.max(startYr, endYr); y >= Math.min(startYr, endYr); y--) {
      if (!isNaN(y) && y >= 2000) years.push(y);
    }
    return years.length > 0 ? years : [new Date().getFullYear()];
  };

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hostname === "localhost") {
      window.location.replace(window.location.href.replace("//localhost", "//127.0.0.1"));
    }
  }, []);
  // Layer 1: Instant Synchronous Cache Hydration from Local Storage (< 0.1ms)
  const [stats, setStats] = useState<VaultStats | null>(() => {
    if (typeof window !== "undefined" && userId) {
      try {
        const raw =
          localStorage.getItem(`${VAULT_STORAGE_KEY}_${userId}`) ||
          localStorage.getItem(VAULT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.totalPlays > 0) {
            return parsed;
          }
        }
      } catch {}
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(!stats);
  const [isQuerying, setIsQuerying] = useState(false);
  const [availableYears, setAvailableYears] = useState<number[]>(() => {
    if (stats?.firstPlayDate && stats?.lastPlayDate) {
      return computeYears(stats.firstPlayDate, stats.lastPlayDate);
    }
    return [];
  });

  // Re-read local cache when userId changes
  useEffect(() => {
    if (typeof window !== "undefined" && userId) {
      try {
        const raw =
          localStorage.getItem(`${VAULT_STORAGE_KEY}_${userId}`) ||
          localStorage.getItem(VAULT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.totalPlays > 0) {
            setStats(parsed);
            if (parsed.firstPlayDate && parsed.lastPlayDate) {
              setAvailableYears(computeYears(parsed.firstPlayDate, parsed.lastPlayDate));
            }
            setLoading(false);
          }
        }
      } catch {}
    }
  }, [userId]);

  const [dateRange, setDateRange] = useState<{ start: number; end: number } | null>(null);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [sortBy, setSortBy] = useState<"plays" | "ms">("ms");
  const [showAllArtists, setShowAllArtists] = useState(false);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [artistLimit, setArtistLimit] = useState(10);
  const [trackLimit, setTrackLimit] = useState(10);
  const [selectedArtistForChart, setSelectedArtistForChart] = useState<string | null>(null);
  const [selectedTrackForChart, setSelectedTrackForChart] = useState<{ name: string; artist: string; uri?: string } | null>(null);
  const [selectedAlbumForChart, setSelectedAlbumForChart] = useState<{ name: string; artist: string; id?: string } | null>(null);

  const [isSyncingRecent, setIsSyncingRecent] = useState(false);
  const [syncStatusText, setSyncStatusText] = useState<string | null>(null);

  const handleSyncRecent = async () => {
    setIsSyncingRecent(true);
    setSyncStatusText(null);
    try {
      const res = await honoClient.api.vault["sync-recent"].$post();
      if (res.ok) {
        const data = (await res.json()) as { synced?: number; message?: string };
        setSyncStatusText(data.message || `Synchronized ${data.synced || 0} plays.`);

        // Re-read latest summary stats
        const refreshedRes = await honoClient.api.vault.stats.$get({
          query: { userId: userId || undefined, sortBy },
        });
        if (refreshedRes.ok) {
          const s = (await refreshedRes.json()) as VaultStats;
          if (s && s.totalPlays > 0) {
            setStats((prev) => (prev ? { ...prev, ...s } : s));
            saveSession(s);
          }
        }
      }
    } catch (err) {
      console.error("[Vault] Error syncing recent plays:", err);
    } finally {
      setIsSyncingRecent(false);
      setTimeout(() => setSyncStatusText(null), 5000);
    }
  };
  // Save session to localStorage whenever stats changes
  const saveSession = (newStats: VaultStats | null) => {
    if (typeof window !== "undefined") {
      if (newStats && newStats.totalPlays > 0 && userId) {
        localStorage.setItem(`${VAULT_STORAGE_KEY}_${userId}`, JSON.stringify(newStats));
      } else {
        if (userId) localStorage.removeItem(`${VAULT_STORAGE_KEY}_${userId}`);
        localStorage.removeItem(VAULT_STORAGE_KEY);
      }
    }
  };


  // Layer 2: Authoritative Cloudflare D1 Sync on Mount (Always revalidates from D1 first)
  useEffect(() => {
    let isMounted = true;
    const checkExistingData = async () => {
      try {
        const start = 0;
        const end = 0;

        // 1. Step 1: Summary KPI Stats directly from Cloudflare D1 via Hono RPC
        const res = await honoClient.api.vault.stats.$get({
          query: {
            userId: userId || undefined,
            start: String(start),
            end: String(end),
            sortBy,
          },
        });

        if (res.ok) {
          const data: any = await res.json();
          if (data && data.totalPlays > 0 && isMounted) {
            const years = computeYears(data.firstPlayDate, data.lastPlayDate);
            const fullStats: VaultStats = {
              ...data,
              topArtists: Array.isArray(data.topArtists) ? data.topArtists : [],
              topTracks: Array.isArray(data.topTracks) ? data.topTracks : [],
              isDataInDatabase: true,
              storageTarget: "cloudflare-d1-r2",
            };
            setAvailableYears(years);
            setStats(fullStats);
            saveSession(fullStats);
            setLoading(false);

            // 2. Step 2: Dedicated Top Artists REST API (Staggered Queue 100ms via Hono RPC)
            await new Promise((r) => setTimeout(r, 100));
            if (!isMounted) return;

            const artistsRes = await honoClient.api.vault["top-artists"].$get({
              query: {
                userId: userId || undefined,
                start: String(start),
                end: String(end),
                sortBy,
                limit: "250",
              },
            });
            if (artistsRes.ok && isMounted) {
              const topArtists: any = await artistsRes.json();
              if (Array.isArray(topArtists)) {
                setStats((prev) => (prev ? { ...prev, topArtists } : prev));
              }
            }

            // 3. Step 3: Dedicated Top Tracks REST API (Staggered Queue 120ms via Hono RPC)
            await new Promise((r) => setTimeout(r, 120));
            if (!isMounted) return;

            const tracksRes = await honoClient.api.vault["top-tracks"].$get({
              query: {
                userId: userId || undefined,
                start: String(start),
                end: String(end),
                sortBy,
                limit: "250",
              },
            });
            if (tracksRes.ok && isMounted) {
              const topTracks: any = await tracksRes.json();
              if (Array.isArray(topTracks)) {
                setStats((prev) => (prev ? { ...prev, topTracks } : prev));
              }
            }
            return;
          }
        }

        // 2. Offline Fallback: Only use local IndexedDB if D1 had 0 plays or was offline
        const initial = await getVaultInitialData();
        if (initial && isMounted && (!stats || stats.totalPlays === 0)) {
          setAvailableYears(initial.availableYears);
          setStats(initial.defaultStats);
          saveSession(initial.defaultStats);
        }
      } catch (e) {
        console.error("[Vault] Error checking DB on mount:", e);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    checkExistingData();
    return () => { isMounted = false; };
  }, [userId, isLoggedIn]);

  // When dateRange or sortBy changes, re-query server D1
  useEffect(() => {
    if (!stats?.isDataInDatabase) return;
    
    let isMounted = true;
    const runQuery = async () => {
      setIsQuerying(true);
      try {
        const start = dateRange ? dateRange.start : 0;
        const end = dateRange ? dateRange.end : 0;

        const res = await honoClient.api.vault.stats.$get({
          query: {
            userId,
            start: String(start),
            end: String(end),
            sortBy,
          },
        });
        if (res.ok) {
          const data: any = await res.json();
          if (isMounted) {
            setStats(prev => ({
              ...prev!,
              ...data,
              topArtists: Array.isArray(data.topArtists) ? data.topArtists : (prev?.topArtists || []),
              topTracks: Array.isArray(data.topTracks) ? data.topTracks : (prev?.topTracks || []),
              isDataInDatabase: true,
            }));
            if (!dateRange && data.firstPlayDate && data.lastPlayDate) {
              const years = computeYears(data.firstPlayDate, data.lastPlayDate);
              setAvailableYears(years);
            }
          }
        }

        // Staggered fetch for Top Artists (100ms via Hono RPC)
        await new Promise(r => setTimeout(r, 100));
        if (!isMounted) return;

        const artistsRes = await honoClient.api.vault["top-artists"].$get({
          query: {
            userId,
            start: String(start),
            end: String(end),
            sortBy,
            limit: "250",
          },
        });
        if (artistsRes.ok && isMounted) {
          const topArtists: any = await artistsRes.json();
          if (Array.isArray(topArtists)) {
            setStats(prev => prev ? { ...prev, topArtists } : prev);
          }
        }

        // Staggered fetch for Top Tracks (120ms via Hono RPC)
        await new Promise(r => setTimeout(r, 120));
        if (!isMounted) return;

        const tracksRes = await honoClient.api.vault["top-tracks"].$get({
          query: {
            userId,
            start: String(start),
            end: String(end),
            sortBy,
            limit: "250",
          },
        });
        if (tracksRes.ok && isMounted) {
          const topTracks: any = await tracksRes.json();
          if (Array.isArray(topTracks)) {
            setStats(prev => prev ? { ...prev, topTracks } : prev);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (isMounted) setIsQuerying(false);
      }
    };

    const timer = setTimeout(runQuery, 50);
    return () => { isMounted = false; clearTimeout(timer); };
  }, [dateRange, sortBy, userId]);

  const handleApplyCustomDate = () => {
    if (!customStart || !customEnd) return;
    const start = parseISO(customStart);
    const end = parseISO(customEnd);
    
    if (isValid(start) && isValid(end)) {
      const endTimestamp = new Date(end.setHours(23, 59, 59, 999)).getTime();
      setDateRange({
        start: start.getTime(),
        end: endTimestamp
      });
    }
  };

  const handleQuickYear = (year: number) => {
    const start = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
    const end = new Date(year, 11, 31, 23, 59, 59, 999).getTime();
    setDateRange({ start, end });
  };

  const handleClearData = async () => {
    if (confirm("Are you sure you want to clear your Vault data and reset database?")) {
      saveSession(null);
      // 1. Wipe localStorage
      try {
        localStorage.removeItem(`${VAULT_STORAGE_KEY}_${userId}`);
        localStorage.removeItem(VAULT_STORAGE_KEY);
      } catch {}

      // 2. Wipe remote Cloudflare D1 database via Hono RPC
      try {
        await honoClient.api.vault.plays.$delete({
          query: { userId: userId || undefined },
        });
      } catch (err) {
        console.warn("Failed to delete D1 plays:", err);
      }

      // 3. Clear local IndexedDB
      try {
        const { clearVaultDB } = await import("@/lib/vault-db");
        await clearVaultDB();
      } catch {}

      setStats(null);
      setDateRange(null);
      setAvailableYears([]);
    }
  };

  return (
    <div className="min-h-screen bg-[#282828] text-foreground flex flex-col font-sans selection:bg-primary/25 selection:text-foreground relative overflow-x-hidden terminal-grid-bg">
      {/* Ambient Lighting Orbs */}
      <div className="ambient-glow-orb ambient-glow-amber w-[450px] h-[450px] -top-32 -left-32 opacity-20" />
      <div className="ambient-glow-orb ambient-glow-aqua w-[500px] h-[500px] top-1/3 -right-48 opacity-18" />
      <div className="ambient-glow-orb ambient-glow-green w-[400px] h-[400px] bottom-24 left-1/4 opacity-15" />

      {/* Top Navigation */}
      <Navbar user={currentUserProfile} />

      {/* Background Engines */}
      {isLoggedIn && stats?.isDataInDatabase && (
        <VaultEnrichmentEngine />
      )}

      {/* Modal Deep Dives */}
      {isLoggedIn && selectedArtistForChart && (
        <ArtistDeepDive
          artistName={selectedArtistForChart}
          isDataInDatabase={true}
          dateRange={dateRange}
          onClose={() => setSelectedArtistForChart(null)}
        />
      )}

      {isLoggedIn && selectedTrackForChart && (
        <TrackDeepDive
          selectedTrack={selectedTrackForChart}
          isDataInDatabase={true}
          dateRange={dateRange}
          onClose={() => setSelectedTrackForChart(null)}
        />
      )}

      {isLoggedIn && selectedAlbumForChart && (
        <AlbumDeepDive
          selectedAlbum={selectedAlbumForChart}
          isDataInDatabase={true}
          dateRange={dateRange}
          onClose={() => setSelectedAlbumForChart(null)}
        />
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 relative z-10 pb-32">
        {isLoadingSession ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
            <span className="text-xs font-mono text-muted-foreground">Checking authentication session...</span>
          </div>
        ) : !isLoggedIn ? (
          /* State: Login Required Gate for Vault Access */
          <motion.div
            key="vault-login-gate"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="py-12 sm:py-20 max-w-xl mx-auto space-y-6"
          >
            <Card className="liquid-glass-card border border-white/15 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-3xl">
              <CardContent className="pt-10 pb-10 px-6 sm:px-12 text-center space-y-6">
                <div className="h-16 w-16 mx-auto rounded-2xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shadow-[0_0_24px_rgba(184,187,38,0.3)]">
                  <Database className="h-8 w-8 animate-pulse" />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-mono text-xs text-primary font-bold uppercase tracking-wider">
                      Lifetime Audio Vault
                    </span>
                    <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-mono text-[9px] font-bold uppercase">
                      Auth Required
                    </Badge>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-foreground">
                    spotify://vault
                  </h1>
                  <p className="text-xs sm:text-sm font-mono text-muted-foreground max-w-md mx-auto leading-relaxed">
                    Please log in with your Spotify account to upload, analyze, and sync your lifetime historical data with the Cloudflare D1 Vault.
                  </p>
                </div>

                {/* Scope Badges */}
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                    Cloudflare D1 SQL
                  </Badge>
                  <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                    IndexedDB Cache
                  </Badge>
                  <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                    ML Intelligence
                  </Badge>
                </div>

                {/* Login Action */}
                <div className="pt-4 flex items-center justify-center">
                  <Button
                    size="lg"
                    disabled={isLoadingSession}
                    onClick={() => {
                      if (typeof window !== "undefined" && window.location.hostname === "localhost") {
                        window.location.href = "http://127.0.0.1:3000/vault";
                        return;
                      }
                      signIn("spotify");
                    }}
                    className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-bold px-8 py-5 rounded-xl shadow-lg transition-transform active:scale-95 h-12"
                  >
                    <LogIn className="h-4 w-4 mr-2" />
                    {isLoadingSession ? "Checking session..." : "Connect Spotify to Access Vault"}
                  </Button>
                </div>

                <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-muted-foreground pt-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  <span>Strict multi-user data isolation per Spotify ID</span>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <>
            {/* Header Title Section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-primary font-bold uppercase tracking-wider">
                Lifetime Historical Vault
              </span>
              <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-mono text-[9px] font-bold uppercase">
                D1 SQL Engine
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-foreground font-mono">
              Extended Audio Intelligence
            </h1>
            <p className="text-xs sm:text-sm font-mono text-muted-foreground">
              Deep machine learning modeling, statistical analysis, and lifecycle tracking.
            </p>
          </div>
          
          {stats && (
            <div className="flex flex-wrap items-center gap-2">
              {syncStatusText && (
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 rounded-md animate-in fade-in">
                  {syncStatusText}
                </span>
              )}

              <Button
                variant="outline"
                size="sm"
                disabled={isSyncingRecent}
                className="border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-[10px] sm:text-xs shrink-0 h-8 sm:h-9"
                onClick={handleSyncRecent}
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isSyncingRecent ? "animate-spin" : ""}`} />
                {isSyncingRecent ? "Syncing..." : "Sync Recent Streams"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="border-destructive/40 bg-destructive/5 hover:bg-destructive/10 text-destructive font-mono text-[10px] sm:text-xs shrink-0 h-8 sm:h-9"
                onClick={handleClearData}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Clear Database
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
            <span className="text-xs font-mono text-muted-foreground">Loading Spotify Vault Database from D1...</span>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {!stats ? (
              <motion.div
                key="uploader"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
              >
                <VaultUploader onDataParsed={(newStats) => {
                  const years = computeYears(newStats.firstPlayDate, newStats.lastPlayDate);
                  setAvailableYears(years);
                  setStats(newStats);
                  saveSession(newStats);
                }} />
              </motion.div>
            ) : (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-8"
              >
                {/* Filter and Query Control Bar */}
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 rounded-xl liquid-glass">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-muted-foreground flex items-center gap-1.5 mr-2">
                      <Calendar className="h-3.5 w-3.5 text-primary" /> Filter:
                    </span>
                    <Badge 
                      variant={!dateRange ? "default" : "outline"}
                      className={"cursor-pointer font-mono text-[10px] px-2.5 py-1 rounded-md transition-all " + (!dateRange ? "bg-primary text-primary-foreground font-bold border-primary hover:bg-primary/90" : "border-white/10 hover:bg-white/10 hover:text-foreground text-muted-foreground")}
                      onClick={() => {
                        setDateRange(null);
                        setCustomStart("");
                        setCustomEnd("");
                      }}
                    >
                      All Time
                    </Badge>

                    {/* Dynamic Quick Year Buttons */}
                    {availableYears.map(year => {
                      const isYearSelected = dateRange && 
                        new Date(dateRange.start).getFullYear() === year && 
                        new Date(dateRange.end).getFullYear() === year;
                      return (
                        <Badge
                          key={year}
                          variant={isYearSelected ? "default" : "outline"}
                          className={"cursor-pointer font-mono text-[10px] px-2.5 py-1 rounded-md transition-all " + (isYearSelected ? "bg-primary text-primary-foreground font-bold border-primary hover:bg-primary/90" : "border-white/10 hover:bg-white/10 hover:text-foreground text-muted-foreground")}
                          onClick={() => handleQuickYear(year)}
                        >
                          {year}
                        </Badge>
                      );
                    })}
                  </div>

                  {/* Custom Date Picker & Sort Controls */}
                  <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
                    <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 rounded-lg p-1">
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="bg-transparent text-[10px] font-mono text-foreground focus:outline-none px-1.5 py-0.5 border-r border-white/10"
                      />
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="bg-transparent text-[10px] font-mono text-foreground focus:outline-none px-1.5 py-0.5"
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={handleApplyCustomDate}
                        className="h-6 px-2 text-[10px] font-mono bg-white/10 hover:bg-white/20 text-foreground"
                      >
                        Apply
                      </Button>
                    </div>

                    <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1">
                      <button
                        onClick={() => setSortBy("ms")}
                        className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all " + (sortBy === "ms" ? "bg-primary text-primary-foreground font-bold border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}
                      >
                        Hours
                      </button>
                      <button
                        onClick={() => setSortBy("plays")}
                        className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all " + (sortBy === "plays" ? "bg-primary text-primary-foreground font-bold border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}
                      >
                        Plays
                      </button>
                    </div>
                  </div>
                </div>

                {/* Hero Aggregate Metric Scorecards (High-Contrast Industrial Audio Glass) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                  {/* Card 1: Total Streams */}
                  <Card className="liquid-glass-card rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#1d2021]/95 shadow-xl hover:border-white/20 hover:scale-[1.01] transition-all overflow-hidden group">
                    <CardContent className="p-0 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 font-bold">
                          <Trophy className="h-3.5 w-3.5 text-primary" /> Total Streams
                        </span>
                        <Badge className="bg-primary/20 text-primary border border-primary/40 font-mono text-[8px] font-bold px-1.5 py-0">
                          ALL-TIME
                        </Badge>
                      </div>
                      <span className="text-2xl sm:text-3xl font-mono font-bold text-foreground tracking-tight group-hover:text-primary transition-colors">
                        {stats.totalPlays.toLocaleString()}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        Verified log events
                      </span>
                    </CardContent>
                  </Card>

                  {/* Card 2: Minutes Played */}
                  <Card className="liquid-glass-card rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#1d2021]/95 shadow-xl hover:border-white/20 hover:scale-[1.01] transition-all overflow-hidden group">
                    <CardContent className="p-0 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 font-bold">
                          <Clock className="h-3.5 w-3.5 text-accent" /> Time Listened
                        </span>
                        <Badge className="bg-accent/20 text-accent border border-accent/40 font-mono text-[8px] font-bold px-1.5 py-0">
                          HOURS
                        </Badge>
                      </div>
                      <span className="text-2xl sm:text-3xl font-mono font-bold text-accent tracking-tight">
                        {Math.floor(stats.totalMsPlayed / 3600000).toLocaleString()}{" "}
                        <span className="text-sm font-normal text-muted-foreground">hrs</span>
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {Math.floor(stats.totalMsPlayed / 60000).toLocaleString()} total minutes
                      </span>
                    </CardContent>
                  </Card>

                  {/* Card 3: First Logged Play */}
                  <Card className="liquid-glass-card rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#1d2021]/95 shadow-xl hover:border-white/20 hover:scale-[1.01] transition-all overflow-hidden group">
                    <CardContent className="p-0 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 font-bold">
                          <CalendarDays className="h-3.5 w-3.5 text-secondary" /> First Logged Play
                        </span>
                        <Badge className="bg-secondary/20 text-secondary border border-secondary/40 font-mono text-[8px] font-bold px-1.5 py-0">
                          GENESIS
                        </Badge>
                      </div>
                      <span className="text-base sm:text-xl font-mono font-bold text-foreground tracking-tight group-hover:text-secondary transition-colors">
                        {stats.firstPlayDate !== "Unknown" ? new Date(stats.firstPlayDate).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "Unknown"}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        Account origin timestamp
                      </span>
                    </CardContent>
                  </Card>

                  {/* Card 4: Latest Play */}
                  <Card className="liquid-glass-card rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#1d2021]/95 shadow-xl hover:border-white/20 hover:scale-[1.01] transition-all overflow-hidden group">
                    <CardContent className="p-0 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 font-bold">
                          <CalendarDays className="h-3.5 w-3.5 text-destructive" /> Latest Play
                        </span>
                        <Badge className="bg-destructive/20 text-destructive border border-destructive/40 font-mono text-[8px] font-bold px-1.5 py-0">
                          RECENT
                        </Badge>
                      </div>
                      <span className="text-base sm:text-xl font-mono font-bold text-foreground tracking-tight group-hover:text-destructive transition-colors">
                        {stats.lastPlayDate !== "Unknown" ? new Date(stats.lastPlayDate).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "Unknown"}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        Last historical event
                      </span>
                    </CardContent>
                  </Card>
                </div>

                {/* Data Tables (Progressive Cascading Level 1 & 2) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                  {/* Top Artists */}
                        <Card className="liquid-glass border-none h-full relative overflow-hidden p-3 sm:px-3.5 sm:py-3 md:px-4 md:py-3 rounded-2xl shadow-lg">
                          <CardHeader className="p-0 pb-2.5 border-b border-white/5 relative z-10">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                                <User className="h-4 w-4" />
                                <span>Top Artists</span>
                              </CardTitle>
                              <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {showAllArtists ? `Showing ${Math.min(artistLimit, (stats?.topArtists || []).length)} of ${(stats?.topArtists || []).length}` : `Top 10 of ${(stats?.topArtists || []).length}`}
                                </span>

                                {(stats?.topArtists || []).length > 10 && (
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      if (!showAllArtists) {
                                        setArtistLimit(50);
                                        setShowAllArtists(true);
                                      } else {
                                        setArtistLimit(10);
                                        setShowAllArtists(false);
                                      }
                                    }}
                                    className={`h-7 px-3 text-[10px] font-mono font-bold shrink-0 transition-all ${
                                      showAllArtists
                                        ? "bg-primary text-primary-foreground border border-primary hover:bg-primary/90"
                                        : "bg-white/5 border border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/10"
                                    }`}
                                  >
                                    {showAllArtists ? "Show Less" : `Show All (${(stats?.topArtists || []).length})`}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="p-0 pt-2.5">
                            <div 
                              onScroll={(e) => {
                                if (!showAllArtists) return;
                                const target = e.currentTarget;
                                if (target.scrollHeight - target.scrollTop <= target.clientHeight + 80) {
                                  setArtistLimit((prev) => Math.min(prev + 50, (stats?.topArtists || []).length));
                                }
                              }}
                              className="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar"
                            >
                              <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20 sticky top-0 bg-background/95 backdrop-blur-sm z-10">
                                <span className="w-4 text-center hidden xs:inline-block">#</span>
                                <span className="w-8 shrink-0">Photo</span>
                                <span className="flex-1 min-w-0">Artist</span>
                                <span className="w-16 text-right shrink-0">Plays</span>
                                <span className="w-16 text-right shrink-0 hidden sm:inline-block">Hours</span>
                              </div>
                              {/* Artists List rendering */}
                              {(stats?.topArtists || [])
                                .slice(0, showAllArtists ? artistLimit : 10)
                                .map((artist, idx) => (
                                  <ArtistRowItem 
                                    key={artist.name + idx}
                                    artist={artist}
                                    idx={idx}
                                    accessToken={session?.accessToken}
                                    onClick={() => setSelectedArtistForChart(artist.name)}
                                  />
                                ))}
                              {showAllArtists && artistLimit < (stats?.topArtists || []).length && (
                                <div className="py-3 text-center text-[10px] font-mono text-muted-foreground/60 animate-pulse">
                                  Scroll down to load more artists...
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                        <Card className="liquid-glass border-none h-full relative overflow-hidden p-3 sm:px-3.5 sm:py-3 md:px-4 md:py-3 rounded-2xl shadow-lg">
                          <CardHeader className="p-0 pb-2.5 border-b border-white/5 relative z-10">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                                <Disc3 className="h-4 w-4" />
                                <span>Top Tracks</span>
                              </CardTitle>
                              <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {showAllTracks ? `Showing ${Math.min(trackLimit, (stats?.topTracks || []).length)} of ${(stats?.topTracks || []).length}` : `Top 10 of ${(stats?.topTracks || []).length}`}
                                </span>

                                {(stats?.topTracks || []).length > 10 && (
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      if (!showAllTracks) {
                                        setTrackLimit(50);
                                        setShowAllTracks(true);
                                      } else {
                                        setTrackLimit(10);
                                        setShowAllTracks(false);
                                      }
                                    }}
                                    className={`h-7 px-3 text-[10px] font-mono font-bold shrink-0 transition-all ${
                                      showAllTracks
                                        ? "bg-primary text-primary-foreground border border-primary hover:bg-primary/90"
                                        : "bg-white/5 border border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/10"
                                    }`}
                                  >
                                    {showAllTracks ? "Show Less" : `Show All (${(stats?.topTracks || []).length})`}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="p-0 pt-3">
                            <div 
                              onScroll={(e) => {
                                if (!showAllTracks) return;
                                const target = e.currentTarget;
                                if (target.scrollHeight - target.scrollTop <= target.clientHeight + 80) {
                                  setTrackLimit((prev) => Math.min(prev + 50, (stats?.topTracks || []).length));
                                }
                              }}
                              className="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar"
                            >
                              <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20 sticky top-0 bg-background/95 backdrop-blur-sm z-10">
                                <span className="w-4 text-center hidden xs:inline-block">#</span>
                                <span className="w-8 shrink-0">Cover</span>
                                <span className="flex-1 min-w-0">Track</span>
                                <span className="w-16 text-right shrink-0">Plays</span>
                                <span className="w-16 text-right shrink-0 hidden sm:inline-block">Hours</span>
                              </div>
                              {/* Tracks List rendering */}
                              {(stats?.topTracks || [])
                                .slice(0, showAllTracks ? trackLimit : 10)
                                .map((track, idx) => (
                                  <TrackRowItem
                                    key={(track.uri || track.name) + idx}
                                    track={track}
                                    idx={idx}
                                    accessToken={session?.accessToken}
                                    onClick={() => setSelectedTrackForChart({ name: track.name, artist: track.artist, uri: track.uri })}
                                  />
                                ))}
                              {showAllTracks && trackLimit < (stats?.topTracks || []).length && (
                                <div className="py-3 text-center text-[10px] font-mono text-muted-foreground/60 animate-pulse">
                                  Scroll down to load more tracks...
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      </div>

                      {/* Level 3: 8 Statistical Visual Analytics Modules */}
                      <div className="space-y-8">
                        <ProgressiveVaultAnalytics
                          dateRange={dateRange}
                          accessToken={session?.accessToken}
                          onSelectAlbum={setSelectedAlbumForChart}
                        />
                        <MLSelector
                          isDataInDatabase={true}
                          dateRange={dateRange}
                          onSelectTrack={setSelectedTrackForChart}
                          onSelectArtist={setSelectedArtistForChart}
                          onSelectAlbum={setSelectedAlbumForChart}
                        />
                      </div>
                    </motion.div>
                  )}
          </AnimatePresence>
        )}
          </>
        )}
      </main>

      {/* Craft Footer */}
      <footer className="border-t border-[rgba(168,153,132,0.18)] py-6 mt-auto bg-[#282828]/95 backdrop-blur-xl relative z-10">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs font-mono text-muted-foreground space-y-2">
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <span>Crafted & Built by</span>
            <a
              href="https://github.com/bhazheng"
              target="_blank"
              rel="noreferrer"
              className="text-primary font-bold hover:underline inline-flex items-center gap-1 transition-colors"
            >
              Akbar Lucky Basuki (@bhazheng)
            </a>
          </div>
          <p className="text-[10px] text-muted-foreground/75">
            Spotify Analytics Dashboard • Extended Historical Vault Intelligence
          </p>
        </div>
      </footer>
    </div>
  );
}
