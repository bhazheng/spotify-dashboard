"use client";

import React, { useState, useEffect } from "react";
import { Navbar } from "@/components/navbar";
import { VaultUploader, VaultStats } from "@/components/vault-uploader";
import { ObsessionChart } from "@/components/obsession-chart";
import { SkipPredictor } from "@/components/skip-predictor";
import { TfjsPredictor } from "@/components/tfjs-predictor";
import { VaultEnrichmentEngine } from "@/components/vault-enrichment-engine";
import { VaultEnrichedTracks } from "@/components/vault-enriched-tracks";
import { ArtistDeepDive } from "@/components/artist-deep-dive";
import { getVaultDB, getStatsByDateRange } from "@/lib/vault-db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trophy, Clock, CalendarDays, Disc3, User, Loader2, Calendar, Trash2 } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { motion, AnimatePresence } from "motion/react";

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export default function VaultPage() {
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [selectedArtistForChart, setSelectedArtistForChart] = useState<string | null>(null);
  
  // Date Range State
  const [dateRange, setDateRange] = useState<{ start: number, end: number } | null>(null);
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);
  
  // Sort By State
  const [sortBy, setSortBy] = useState<"plays" | "ms">("ms");
  
  // Custom Date inputs
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");

  // Check if we already have data in IndexedDB on mount
  useEffect(() => {
    let isMounted = true;
    const checkExistingData = async () => {
      try {
        const db = await getVaultDB();
        const tx = db.transaction('plays', 'readonly');
        const store = tx.objectStore('plays');
        const count = await store.count();
        
        if (count > 0 && isMounted) {
          // Find min and max dates
          const index = store.index('by-timestamp');
          let minCursor = await index.openCursor(null, 'next');
          let maxCursor = await index.openCursor(null, 'prev');
          
          if (minCursor && maxCursor) {
            const minTime = minCursor.value.timestamp;
            const maxTime = maxCursor.value.timestamp;
            
            const minYear = new Date(minTime).getFullYear();
            const maxYear = new Date(maxTime).getFullYear();
            
            const years = [];
            for (let y = minYear; y <= maxYear; y++) years.push(y);
            
            setAvailableYears(years);
            
            // Set stats to a loading state to bypass the Uploader screen immediately
            setStats({
              totalPlays: 0,
              totalMsPlayed: 0,
              firstPlayDate: new Date(minTime).toISOString(),
              lastPlayDate: new Date(maxTime).toISOString(),
              topArtists: [],
              topTracks: [],
              isDataInDatabase: true
            } as any);

            // This will trigger the second useEffect to run the actual aggregation
            setDateRange({ start: minTime, end: maxTime });
          }
        }
      } catch (e) {
        console.error("Error checking DB:", e);
      }
    };
    checkExistingData();
    return () => { isMounted = false; };
  }, []);

  // When dateRange changes, re-run the aggregation query
  useEffect(() => {
    if (!dateRange) return;
    
    let isMounted = true;
    const runQuery = async () => {
      setIsQuerying(true);
      try {
        const newStats = await getStatsByDateRange(dateRange.start, dateRange.end, sortBy);
        if (isMounted) {
          setStats({
            ...newStats,
            isDataInDatabase: true
          });
          // Reset selected artist if they're no longer in top list
          setSelectedArtistForChart(null);
        }
      } catch (err) {
        console.error("Aggregation Error", err);
      } finally {
        if (isMounted) setIsQuerying(false);
      }
    };
    
    // Add small timeout so UI can render "loading" state
    const timer = setTimeout(runQuery, 100);
    return () => { isMounted = false; clearTimeout(timer); };
  }, [dateRange, sortBy]);

  // Apply custom date range
  const handleApplyCustomDate = () => {
    if (!customStart || !customEnd) return;
    const start = parseISO(customStart);
    const end = parseISO(customEnd);
    
    if (isValid(start) && isValid(end)) {
      // Ensure end time is at the end of the selected day
      const endTimestamp = new Date(end.setHours(23, 59, 59, 999)).getTime();
      setDateRange({
        start: start.getTime(),
        end: endTimestamp
      });
    }
  };

  // When stats load, default the chart to the #1 all-time artist
  React.useEffect(() => {
    if (stats && stats.topArtists.length > 0 && !selectedArtistForChart) {
      setSelectedArtistForChart(stats.topArtists[0].name);
    }
  }, [stats, selectedArtistForChart]);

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
              Analyze your complete Spotify history locally. No data leaves your browser.
            </p>
          </div>
          
          {/* Top Level Clear DB Button */}
          {stats && (
            <Button
              variant="outline"
              size="sm"
              className="border-destructive/40 bg-destructive/5 hover:bg-destructive/10 text-destructive font-mono text-[10px] sm:text-xs shrink-0 h-8 sm:h-9"
              onClick={async () => {
                if (window.confirm("Are you sure you want to delete all local history data from this browser?")) {
                  const { clearVaultDB } = await import('@/lib/vault-db');
                  await clearVaultDB();
                  setStats(null);
                  setSelectedArtistForChart(null);
                  setDateRange(null);
                  setAvailableYears([]);
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Wipe Local Database
            </Button>
          )}
        </div>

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
              className="space-y-6 sm:space-y-8"
            >
              {/* Data Range Filter Bar */}
              <div className="flex flex-col gap-4 p-4 bg-black/10 border border-white/5 rounded-xl liquid-glass">
                {/* Top Row: Quick Year Filters */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 w-24">
                      <CalendarDays className="h-4 w-4 text-primary" />
                      <span className="text-xs font-mono font-bold">Years:</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      <Badge 
                        variant={!dateRange || (availableYears.length > 0 && new Date(dateRange.end).getFullYear() - new Date(dateRange.start).getFullYear() > 5) ? "default" : "outline"}
                        className={`cursor-pointer font-mono text-[10px] ${(!dateRange || (availableYears.length > 0 && new Date(dateRange.end).getFullYear() - new Date(dateRange.start).getFullYear() > 5)) ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border-white/10 hover:bg-white/5"}`}
                        onClick={() => {
                          if (availableYears.length > 0) {
                            setDateRange({ 
                              start: new Date(`${availableYears[0]}-01-01`).getTime(), 
                              end: new Date(`${availableYears[availableYears.length - 1]}-12-31`).getTime() 
                            });
                          }
                          setCustomStart("");
                          setCustomEnd("");
                        }}
                      >
                        ALL TIME
                      </Badge>
                      {availableYears.map(year => {
                        const isSelected = dateRange && new Date(dateRange.start).getFullYear() === year && new Date(dateRange.end).getFullYear() === year;
                        return (
                          <Badge 
                            key={year}
                            variant={isSelected ? "default" : "outline"}
                            className={`cursor-pointer font-mono text-[10px] ${isSelected ? "bg-secondary text-secondary-foreground hover:bg-secondary/90" : "border-white/10 hover:bg-white/5"}`}
                            onClick={() => {
                              setDateRange({
                                start: new Date(`${year}-01-01`).getTime(),
                                end: new Date(`${year}-12-31T23:59:59.999Z`).getTime()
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
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 sm:w-auto w-24">
                      <Disc3 className="h-4 w-4 text-accent" />
                      <span className="text-xs font-mono font-bold sm:hidden">Sort:</span>
                    </div>
                    <div className="flex items-center gap-1.5 bg-black/20 p-1 rounded-lg border border-white/5">
                      <button
                        onClick={() => setSortBy("ms")}
                        className={`px-3 py-1 text-[10px] font-mono rounded-md transition-colors ${sortBy === "ms" ? "bg-accent text-accent-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        Time Listened
                      </button>
                      <button
                        onClick={() => setSortBy("plays")}
                        className={`px-3 py-1 text-[10px] font-mono rounded-md transition-colors ${sortBy === "plays" ? "bg-accent text-accent-foreground font-bold" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        Play Count
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom Row: Custom Date Picker */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t border-white/5">
                  <div className="flex items-center gap-2 w-24 shrink-0">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-xs font-mono font-bold text-muted-foreground">Custom:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input 
                      type="date" 
                      className="bg-black/30 border border-white/10 rounded-md px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-primary/50"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                    />
                    <span className="text-xs font-mono text-muted-foreground">to</span>
                    <input 
                      type="date" 
                      className="bg-black/30 border border-white/10 rounded-md px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-primary/50"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                    />
                    <button
                      disabled={!customStart || !customEnd}
                      onClick={handleApplyCustomDate}
                      className="px-3 py-1 bg-white/5 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed border border-white/10 rounded-md text-[10px] font-mono font-bold transition-colors ml-1"
                    >
                      Apply Range
                    </button>
                  </div>
                  
                  {/* Current Active Range Label */}
                  {dateRange && (
                    <div className="text-[9px] font-mono text-muted-foreground ml-auto bg-black/20 px-2 py-1 rounded border border-white/5">
                      Active: {format(dateRange.start, "MMM d, yyyy")} - {format(dateRange.end, "MMM d, yyyy")}
                    </div>
                  )}
                </div>
              </div>

              {isQuerying ? (
                <div className="flex flex-col items-center justify-center p-20 gap-4">
                  <Loader2 className="h-8 w-8 text-primary animate-spin" />
                  <p className="text-xs font-mono text-muted-foreground animate-pulse">Running IndexedDB Aggregation Query...</p>
                </div>
              ) : (
                <div className="space-y-6 sm:space-y-8">
                  {/* Top Level Summary Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="liquid-glass border-none">
                  <CardContent className="p-4 sm:p-5 flex flex-col gap-1">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 text-primary" /> Total Plays
                    </span>
                    <span className="text-xl sm:text-2xl font-mono font-bold text-foreground">
                      {stats.totalPlays.toLocaleString()}
                    </span>
                  </CardContent>
                </Card>

                <Card className="liquid-glass border-none">
                  <CardContent className="p-4 sm:p-5 flex flex-col gap-1">
                    <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-accent" /> Minutes Listened
                    </span>
                    <span className="text-xl sm:text-2xl font-mono font-bold text-foreground">
                      {Math.floor(stats.totalMsPlayed / 60000).toLocaleString()}
                    </span>
                    <span className="text-[9px] font-mono text-muted-foreground/80">
                      ≈ {Math.floor(stats.totalMsPlayed / 3600000).toLocaleString()} Hours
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

              {/* Data Tables */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                {/* Lifetime Top Artists */}
                <Card className="shadow-none border-none bg-transparent">
                  <CardHeader className="p-0 pb-3 border-b border-border/20">
                    <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
                      <User className="h-4 w-4" />
                      <span>Lifetime Top Artists</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 pt-3">
                    <div className="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                      <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20 sticky top-0 bg-background/95 backdrop-blur-sm z-10">
                        <span className="w-4 text-center hidden xs:inline-block">#</span>
                        <span className="flex-1 min-w-0">Artist</span>
                        <span className="w-16 text-right shrink-0">Plays</span>
                        <span className="w-16 text-right shrink-0 hidden sm:inline-block">Hours</span>
                      </div>
                      {stats.topArtists.slice(0, 100).map((artist, idx) => (
                        <div 
                          key={artist.name} 
                          onClick={() => setSelectedArtistForChart(artist.name)}
                          className={`flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group cursor-pointer transition-colors ${
                            selectedArtistForChart === artist.name ? "bg-primary/10 text-primary border-primary/20" : "hover:text-primary"
                          }`}
                        >
                          <span className={`w-4 text-center font-mono text-xs shrink-0 hidden xs:inline-block ${
                            selectedArtistForChart === artist.name ? "text-primary" : "text-muted-foreground group-hover:text-primary"
                          }`}>
                            {idx + 1}
                          </span>
                          <span className="flex-1 min-w-0 font-mono text-xs sm:text-sm font-semibold truncate">
                            {artist.name}
                          </span>
                          <span className="w-16 text-right font-mono text-[10px] sm:text-xs text-muted-foreground shrink-0">
                            {artist.plays.toLocaleString()}
                          </span>
                          <span className="w-16 text-right font-mono text-[10px] sm:text-xs text-muted-foreground shrink-0 hidden sm:inline-block">
                            {(artist.ms / 3600000).toFixed(1)}h
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Lifetime Top Tracks */}
                <Card className="shadow-none border-none bg-transparent">
                  <CardHeader className="p-0 pb-3 border-b border-border/20">
                    <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-accent">
                      <Disc3 className="h-4 w-4" />
                      <span>Lifetime Top Tracks</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 pt-3">
                    <div className="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                      <div className="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-border/20 sticky top-0 bg-background/95 backdrop-blur-sm z-10">
                        <span className="w-4 text-center hidden xs:inline-block">#</span>
                        <span className="flex-1 min-w-0">Track</span>
                        <span className="w-16 text-right shrink-0">Plays</span>
                      </div>
                      {stats.topTracks.slice(0, 100).map((track, idx) => (
                        <div key={`${track.name}::${track.artist}`} className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group hover:text-accent">
                          <span className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent shrink-0 hidden xs:inline-block">
                            {idx + 1}
                          </span>
                          <div className="flex-1 min-w-0 flex flex-col">
                            <span className="font-mono text-xs sm:text-sm font-semibold truncate">
                              {track.name}
                            </span>
                            <span className="font-mono text-[9px] sm:text-[10px] text-muted-foreground truncate">
                              {track.artist}
                            </span>
                          </div>
                          <span className="w-16 text-right font-mono text-[10px] sm:text-xs text-muted-foreground shrink-0">
                            {track.plays.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Background Enrichment Engine */}
              <VaultEnrichmentEngine />

              {/* Data Enrichment (Live API Merge) */}
              <VaultEnrichedTracks topTracks={stats.topTracks} />

              {/* The Skip Predictor (Behavioral ML) */}
              <SkipPredictor isDataInDatabase={stats.isDataInDatabase} />

              {/* TensorFlow.js Neural Network Forecast */}
              <TfjsPredictor isDataInDatabase={stats.isDataInDatabase} />

              {/* Artist Deep Dive Panel (Modal) */}
              <ArtistDeepDive 
                artistName={selectedArtistForChart} 
                isDataInDatabase={stats.isDataInDatabase} 
                dateRange={dateRange}
                onClose={() => setSelectedArtistForChart(null)}
              />

              <div className="flex justify-center pt-6">
                <Badge
                  variant="outline"
                  className="border-destructive/40 bg-destructive/10 text-destructive cursor-pointer hover:bg-destructive/20 px-4 py-2"
                  onClick={async () => {
                    const { clearVaultDB } = await import('@/lib/vault-db');
                    await clearVaultDB();
                    setStats(null);
                    setSelectedArtistForChart(null);
                    setDateRange(null);
                    setAvailableYears([]);
                  }}
                >
                  Clear Database & Upload New ZIP
                </Badge>
              </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
