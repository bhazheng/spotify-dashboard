"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { Navbar } from "@/components/navbar";
import { VaultUploader, VaultStats } from "@/components/vault-uploader";

const VaultBackgroundMLTrainer = dynamic(() => import("@/components/ml").then(m => m.VaultBackgroundMLTrainer), { ssr: false });
const VaultEnrichmentEngine = dynamic(() => import("@/components/vault-enrichment-engine").then(m => m.VaultEnrichmentEngine), { ssr: false });

import { getVaultDB, getStatsByDateRange, getVaultInitialData } from "@/lib/vault-db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trophy, Clock, CalendarDays, Disc3, User, Loader2, Calendar, Trash2 } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { motion, AnimatePresence } from "motion/react";
import { useSession } from "next-auth/react";
import { useVaultAnalytics } from "@/lib/use-vault-analytics";
import { ArtistRowItem } from "@/components/artist-row-item";
import { TrackRowItem } from "@/components/track-row-item";

// Lazy-load heavier client-only visual & ML components with Next.js dynamic imports
import { ArtistDeepDive } from "@/components/artist-deep-dive";
import { TrackDeepDive } from "@/components/track-deep-dive";
import { AlbumDeepDive } from "@/components/album-deep-dive";
const MLSelector = dynamic(() => import("@/components/ml").then(m => m.MLSelector), { ssr: false });
const ProgressiveVaultAnalytics = dynamic(() => import("@/components/vault-stats").then(m => m.ProgressiveVaultAnalytics), { ssr: false });

export default function VaultPage() {
  const { data: session } = useSession();
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [isQuerying, setIsQuerying] = useState(false);
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [dateRange, setDateRange] = useState<{ start: number; end: number } | null>(null);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [sortBy, setSortBy] = useState<"plays" | "ms">("ms");
  const [showAllArtists, setShowAllArtists] = useState(false);
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [artistLimit, setArtistLimit] = useState(50);
  const [trackLimit, setTrackLimit] = useState(50);
  const [dashboardStage, setDashboardStage] = useState<number>(0);
  const [selectedArtistForChart, setSelectedArtistForChart] = useState<string | null>(null);
  const [selectedTrackForChart, setSelectedTrackForChart] = useState<{ name: string; artist: string } | null>(null);
  const [selectedAlbumForChart, setSelectedAlbumForChart] = useState<{ name: string; artist: string } | null>(null);

  // Cascading Staggered Stage Transition (1: Artists -> 2: Tracks -> 3: Visualizations & Albums)
  useEffect(() => {
    setDashboardStage(1);
    const t1 = setTimeout(() => setDashboardStage(2), 140);
    const t2 = setTimeout(() => setDashboardStage(3), 300);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [dateRange, sortBy, stats?.isDataInDatabase]);

  // Check if DB already has records (Instant from in-memory cache)
  useEffect(() => {
    let isMounted = true;
    const checkExistingData = async () => {
      try {
        const initial = await getVaultInitialData();
        if (initial && isMounted) {
          setAvailableYears(initial.availableYears);
          setStats(initial.defaultStats);
        }
      } catch (e) {
        console.error("Error checking DB:", e);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    checkExistingData();
    return () => { isMounted = false; };
  }, []);

  // When dateRange or sortBy changes, re-run query
  useEffect(() => {
    if (!dateRange && !stats?.isDataInDatabase) return;
    
    let isMounted = true;
    const runQuery = async () => {
      setIsQuerying(true);
      try {
        const start = dateRange ? dateRange.start : 0;
        const end = dateRange ? dateRange.end : Date.now();
        const newStats = await getStatsByDateRange(start, end, sortBy);
        if (isMounted) {
          setStats({
            ...newStats,
            isDataInDatabase: true
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (isMounted) setIsQuerying(false);
      }
    };

    const timer = setTimeout(runQuery, 50);
    return () => { isMounted = false; clearTimeout(timer); };
  }, [dateRange, sortBy]);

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

  const handleClearData = async () => {
    if (confirm("Are you sure you want to delete all indexed Spotify Vault data?")) {
      const { clearVaultDB } = await import("@/lib/vault-db");
      await clearVaultDB();
      setStats(null);
      setAvailableYears([]);
      setDateRange(null);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-primary/20 terminal-grid-bg relative">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 pb-24 sm:pb-28">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-primary">
              Lifetime Data Vault
            </h1>
            <p className="text-sm font-mono text-muted-foreground">
              Analyze your complete Spotify history. Powered by Local IndexedDB & Cloudflare D1 + R2 Edge.
            </p>
          </div>
          
          {stats && (
            <Button
              variant="outline"
              size="sm"
              className="border-destructive/40 bg-destructive/5 hover:bg-destructive/10 text-destructive font-mono text-[10px] sm:text-xs shrink-0 h-8 sm:h-9"
              onClick={handleClearData}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Clear Database
            </Button>
          )}
        </div>

        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
            <span className="text-xs font-mono text-muted-foreground">Loading Spotify Vault Database...</span>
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
                <VaultUploader onDataParsed={setStats} />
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
                      className={"cursor-pointer font-mono text-[10px] px-2.5 py-1 rounded-md transition-all " + (!dateRange ? "bg-primary text-primary-foreground font-bold border-primary shadow-sm shadow-primary/25 hover:bg-primary/90" : "border-white/10 hover:bg-white/10 hover:text-foreground text-muted-foreground")}
                      onClick={() => {
                        setDateRange(null);
                        setCustomStart("");
                        setCustomEnd("");
                      }}
                    >
                      ALL TIME
                    </Badge>
                    {availableYears.map(year => {
                      const isSelected = dateRange ? (new Date(dateRange.start + 86400000).getFullYear() === year || new Date(dateRange.start).getFullYear() === year) && (new Date(dateRange.end).getFullYear() === year || new Date(dateRange.end - 86400000).getFullYear() === year) : false;
                      return (
                        <Badge 
                          key={year}
                          variant={isSelected ? "default" : "outline"}
                          className={"cursor-pointer font-mono text-[10px] px-2.5 py-1 rounded-md transition-all " + (isSelected ? "bg-primary text-primary-foreground font-bold border-primary shadow-sm shadow-primary/25 hover:bg-primary/90" : "border-white/10 hover:bg-white/10 hover:text-foreground text-muted-foreground")}
                          onClick={() => {
                            setDateRange({
                              start: new Date(year, 0, 1, 0, 0, 0, 0).getTime(),
                              end: new Date(year, 11, 31, 23, 59, 59, 999).getTime()
                            });
                            setCustomStart("");
                            setCustomEnd("");
                          }}
                        >
                          {year}
                        </Badge>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
                    <div className="flex items-center gap-2">
                      <input 
                        type="date" 
                        value={customStart} 
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="bg-black/40 border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-foreground focus:outline-none focus:border-primary"
                      />
                      <span className="text-xs font-mono text-muted-foreground">-</span>
                      <input 
                        type="date" 
                        value={customEnd} 
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="bg-black/40 border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-foreground focus:outline-none focus:border-primary"
                      />
                      <Button 
                        size="sm" 
                        variant="secondary" 
                        onClick={handleApplyCustomDate}
                        className="text-[10px] font-mono h-7 px-2.5"
                      >
                        Apply
                      </Button>
                    </div>

                    <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1">
                      <button
                        onClick={() => setSortBy("ms")}
                        className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all " + (sortBy === "ms" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}
                      >
                        Hours
                      </button>
                      <button
                        onClick={() => setSortBy("plays")}
                        className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all " + (sortBy === "plays" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}
                      >
                        Plays
                      </button>
                    </div>
                  </div>
                </div>

                {/* Hero Aggregate Metric Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <Card className="liquid-glass border-none">
                    <CardContent className="p-4 sm:p-5 flex flex-col gap-1">
                      <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                        <Trophy className="h-3.5 w-3.5 text-primary" /> Total Streams
                      </span>
                      <span className="text-xl sm:text-2xl font-mono font-bold text-foreground">
                        {stats.totalPlays.toLocaleString()}
                      </span>
                    </CardContent>
                  </Card>

                  <Card className="liquid-glass border-none">
                    <CardContent className="p-4 sm:p-5 flex flex-col gap-1">
                      <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-accent" /> Minutes Played
                      </span>
                      <span className="text-xl sm:text-2xl font-mono font-bold text-foreground">
                        {Math.floor(stats.totalMsPlayed / 60000).toLocaleString()}
                      </span>
                      <span className="text-[9px] font-mono text-muted-foreground/80">
                        • {Math.floor(stats.totalMsPlayed / 3600000).toLocaleString()} Hours
                      </span>
                    </CardContent>
                  </Card>

                  <Card className="liquid-glass border-none">
                    <CardContent className="p-4 sm:p-5 flex flex-col gap-1">
                      <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5 text-secondary" /> First Logged Play
                      </span>
                      <span className="text-sm sm:text-base font-mono font-bold text-foreground mt-1">
                        {stats.firstPlayDate !== "Unknown" ? new Date(stats.firstPlayDate).toLocaleDateString() : "Unknown"}
                      </span>
                    </CardContent>
                  </Card>

                  <Card className="liquid-glass border-none">
                    <CardContent className="p-4 sm:p-5 flex flex-col gap-1">
                      <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5 text-destructive" /> Latest Play
                      </span>
                      <span className="text-sm sm:text-base font-mono font-bold text-foreground mt-1">
                        {stats.lastPlayDate !== "Unknown" ? new Date(stats.lastPlayDate).toLocaleDateString() : "Unknown"}
                      </span>
                    </CardContent>
                  </Card>
                </div>

                {/* Data Tables (Progressive Cascading Level 1 & 2) */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                  {/* Top Artists */}
                  <AnimatePresence mode="wait">
                    {dashboardStage >= 1 && (
                      <motion.div
                        key="artists-table"
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: "easeOut" }}
                      >
                        <Card className="shadow-none border-none bg-transparent">
                          <CardHeader className="p-0 pb-3 border-b border-border/20">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                                <User className="h-4 w-4" />
                                <span>Top Artists</span>
                              </CardTitle>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {showAllArtists ? `Showing ${Math.min(artistLimit, stats.topArtists.length)} of ${stats.topArtists.length}` : `Top 50 of ${stats.topArtists.length}`}
                                </span>
                                {stats.topArtists.length > 50 && (
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      if (showAllArtists) {
                                        setShowAllArtists(false);
                                        setArtistLimit(50);
                                      } else {
                                        setShowAllArtists(true);
                                      }
                                    }}
                                    className={`h-7 px-3 text-[10px] font-mono font-bold shrink-0 transition-all ${
                                      showAllArtists
                                        ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary hover:bg-primary/90"
                                        : "bg-white/5 border border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/10"
                                    }`}
                                  >
                                    {showAllArtists ? "Show Less" : `Show All (${stats.topArtists.length})`}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="p-0 pt-3">
                            <div 
                              onScroll={(e) => {
                                if (!showAllArtists) return;
                                const target = e.currentTarget;
                                if (target.scrollHeight - target.scrollTop <= target.clientHeight + 80) {
                                  setArtistLimit((prev) => Math.min(prev + 50, stats.topArtists.length));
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
                              {(showAllArtists ? stats.topArtists.slice(0, artistLimit) : stats.topArtists.slice(0, 50)).map((artist, idx) => (
                                <ArtistRowItem 
                                  key={artist.name + idx}
                                  artist={artist}
                                  idx={idx}
                                  accessToken={session?.accessToken}
                                  onClick={() => setSelectedArtistForChart(artist.name)}
                                />
                              ))}
                              {showAllArtists && artistLimit < stats.topArtists.length && (
                                <div className="py-3 text-center text-[10px] font-mono text-muted-foreground/60 animate-pulse">
                                  Scroll down to load more artists...
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Top Tracks */}
                  <AnimatePresence mode="wait">
                    {dashboardStage >= 2 && (
                      <motion.div
                        key="tracks-table"
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: "easeOut" }}
                      >
                        <Card className="shadow-none border-none bg-transparent">
                          <CardHeader className="p-0 pb-3 border-b border-border/20">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                                <Disc3 className="h-4 w-4" />
                                <span>Top Tracks</span>
                              </CardTitle>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {showAllTracks ? `Showing ${Math.min(trackLimit, stats.topTracks.length)} of ${stats.topTracks.length}` : `Top 50 of ${stats.topTracks.length}`}
                                </span>
                                {stats.topTracks.length > 50 && (
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      if (showAllTracks) {
                                        setShowAllTracks(false);
                                        setTrackLimit(50);
                                      } else {
                                        setShowAllTracks(true);
                                      }
                                    }}
                                    className={`h-7 px-3 text-[10px] font-mono font-bold shrink-0 transition-all ${
                                      showAllTracks
                                        ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary hover:bg-primary/90"
                                        : "bg-white/5 border border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/10"
                                    }`}
                                  >
                                    {showAllTracks ? "Show Less" : `Show All (${stats.topTracks.length})`}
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
                                  setTrackLimit((prev) => Math.min(prev + 50, stats.topTracks.length));
                                }
                              }}
                              className="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar"
                            >
                              <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20 sticky top-0 bg-background/95 backdrop-blur-sm z-10">
                                <span className="w-4 text-center hidden xs:inline-block">#</span>
                                <span className="w-8 shrink-0">Art</span>
                                <span className="flex-1 min-w-0">Track</span>
                                <span className="w-16 text-right shrink-0">Plays</span>
                                <span className="w-16 text-right shrink-0 hidden sm:inline-block">Hours</span>
                              </div>
                              {(showAllTracks ? stats.topTracks.slice(0, trackLimit) : stats.topTracks.slice(0, 50)).map((track, idx) => (
                                <TrackRowItem 
                                  key={track.name + "::" + track.artist + idx}
                                  track={track}
                                  idx={idx}
                                  accessToken={session?.accessToken}
                                  onClick={() => setSelectedTrackForChart({ name: track.name, artist: track.artist })}
                                />
                              ))}
                              {showAllTracks && trackLimit < stats.topTracks.length && (
                                <div className="py-3 text-center text-[10px] font-mono text-muted-foreground/60 animate-pulse">
                                  Scroll down to load more tracks...
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Progressive Sequential Visualizations Engine (Rendered Staggered One-By-One) */}
                <ProgressiveVaultAnalytics
                  dateRange={dateRange}
                  accessToken={session?.accessToken}
                  onSelectAlbum={(album) => setSelectedAlbumForChart(album)}
                />

                {/* Background ML Pre-Trainer */}
                <VaultBackgroundMLTrainer isDataInDatabase={stats.isDataInDatabase} />

                {/* Background Enrichment Engine */}
                <VaultEnrichmentEngine />

                {/* Machine Learning & Behavioral Intelligence Section */}
                <div className="space-y-6 pt-4 border-t border-white/10">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-mono font-bold text-primary flex items-center gap-2">
                        <span>⚡ Machine Learning Intelligence Suite</span>
                      </h2>
                      <p className="text-xs font-mono text-muted-foreground mt-0.5">
                        Select an AI model below to generate predictive insights.
                      </p>
                    </div>
                  </div>

                  <MLSelector isDataInDatabase={stats.isDataInDatabase} dateRange={dateRange} />
                </div>

                {/* Artist Deep Dive Panel (Modal) */}
                <ArtistDeepDive 
                  artistName={selectedArtistForChart} 
                  isDataInDatabase={stats.isDataInDatabase} 
                  dateRange={dateRange}
                  onClose={() => setSelectedArtistForChart(null)}
                />

                {/* Track Deep Dive Panel (Modal) with 30s Audio Preview */}
                <TrackDeepDive
                  selectedTrack={selectedTrackForChart}
                  isDataInDatabase={stats.isDataInDatabase}
                  dateRange={dateRange}
                  onClose={() => setSelectedTrackForChart(null)}
                />

                {/* Album Deep Dive Panel (Modal) with Tracklist & Audio Previews */}
                <AlbumDeepDive
                  selectedAlbum={selectedAlbumForChart}
                  isDataInDatabase={stats.isDataInDatabase}
                  dateRange={dateRange}
                  onClose={() => setSelectedAlbumForChart(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}



