"use client";

import React, { useState } from "react";
import { Navbar } from "@/components/navbar";
import { VaultUploader, VaultStats } from "@/components/vault-uploader";
import { ObsessionChart } from "@/components/obsession-chart";
import { SkipPredictor } from "@/components/skip-predictor";
import { TfjsPredictor } from "@/components/tfjs-predictor";
import { VaultEnrichmentEngine } from "@/components/vault-enrichment-engine";
import { VaultEnrichedTracks } from "@/components/vault-enriched-tracks";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Clock, CalendarDays, Disc3, User } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export default function VaultPage() {
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [selectedArtistForChart, setSelectedArtistForChart] = useState<string | null>(null);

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
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-primary">
            Lifetime Data Vault
          </h1>
          <p className="text-sm font-mono text-muted-foreground">
            Analyze your complete Spotify history locally. No data leaves your browser.
          </p>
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
                        <div key={track.name} className="flex items-center gap-3 py-2.5 px-2 border-b border-border/10 liquid-glass-row group hover:text-accent">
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

              {/* ML Time Series Chart */}
              {selectedArtistForChart && (
                <div className="pt-2">
                  <ObsessionChart 
                    artistName={selectedArtistForChart} 
                    isDataInDatabase={stats.isDataInDatabase} 
                  />
                </div>
              )}

              {/* The Skip Predictor (Behavioral ML) */}
              <SkipPredictor isDataInDatabase={stats.isDataInDatabase} />

              {/* TensorFlow.js Neural Network Forecast */}
              <TfjsPredictor isDataInDatabase={stats.isDataInDatabase} />

              <div className="flex justify-center pt-6">
                <Badge
                  variant="outline"
                  className="border-primary/40 bg-primary/10 text-primary cursor-pointer hover:bg-primary/20"
                  onClick={() => {
                    setStats(null);
                    setSelectedArtistForChart(null);
                  }}
                >
                  Analyze another file
                </Badge>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
