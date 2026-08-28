"use client";

import React from "react";
import { useSession, signIn } from "next-auth/react";
import dynamic from "next/dynamic";
const Navbar = dynamic(() => import("@/components/navbar").then(m => m.Navbar), { ssr: false });
import { UserProfileCard } from "@/components/user-profile-card";
import { TopArtists } from "@/components/top-artists";
import { TopTracks } from "@/components/top-tracks";
import { HistoryAndPlaylists } from "@/components/history-and-playlists";
import { LibraryAndSaved } from "@/components/library-and-saved";
import { SpotifySearchBox } from "@/components/spotify-search-box";
import { RecommendationsView } from "@/components/recommendations-view";
import { GenreCloud } from "@/components/genre-cloud";

// Dynamic Code-Splitting for heavy telemetry graphics & chart canvases
const LiveTasteRadar = dynamic(() => import("@/components/live-telemetry/live-taste-radar").then(m => m.LiveTasteRadar), { ssr: false });
const LivePopularityMatrix = dynamic(() => import("@/components/live-telemetry/live-popularity-matrix").then(m => m.LivePopularityMatrix), { ssr: false });
const SectionDock = dynamic(() => import("@/components/section-dock").then(m => m.SectionDock), { ssr: false });

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "@/lib/api-hooks";
import { LogIn, AudioWaveform, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const isLoggedIn = !!session?.user;
  const isLoadingSession = status === "loading";
  const { data: currentUserProfile } = useCurrentUser();

  return (
    <div className="min-h-screen bg-[#282828] text-foreground flex flex-col font-sans selection:bg-primary/25 selection:text-foreground relative overflow-x-hidden terminal-grid-bg">
      {/* Ambient Lighting Orbs */}
      <div className="ambient-glow-orb ambient-glow-amber w-[450px] h-[450px] -top-32 -left-32 opacity-20" />
      <div className="ambient-glow-orb ambient-glow-aqua w-[500px] h-[500px] top-1/3 -right-48 opacity-18" />
      <div className="ambient-glow-orb ambient-glow-green w-[400px] h-[400px] bottom-24 left-1/4 opacity-15" />

      {/* Top Navbar */}
      <Navbar user={currentUserProfile} />

      {/* Floating Section Dock on Wide Viewports */}
      {isLoggedIn && <SectionDock />}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8 relative z-10">
        <AnimatePresence mode="wait">
          {/* State 1: Active Live Dashboard Session */}
          {isLoggedIn ? (
            <motion.div
              key="dashboard-content"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6 sm:space-y-8"
            >
              {/* Hero Overview Header */}
              <div
                id="section-overview"
                className="flex flex-col gap-4 sm:gap-6"
              >
                <div className="liquid-glass-card rounded-2xl p-4 sm:p-6 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-primary font-bold uppercase tracking-wider">
                        Live Telemetry Deck
                      </span>
                      <Badge
                        variant="outline"
                        className="border-primary/40 bg-primary/10 text-primary font-mono text-[9px] font-bold uppercase"
                      >
                        Audio OS
                      </Badge>
                    </div>
                    <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-foreground font-mono">
                      Spotify Listening Analytics
                    </h1>
                    <p className="text-xs sm:text-sm font-mono text-muted-foreground">
                      Real-time top charts, sound spectrum distribution, and listening history.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="liquid-glass-card rounded-xl px-3 py-2 border border-white/10 text-right">
                      <span className="text-[9px] font-mono text-muted-foreground uppercase block">
                        Audio Engine
                      </span>
                      <span className="text-xs font-mono font-bold text-primary flex items-center gap-1.5 justify-end">
                        <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                        Ready (30s)
                      </span>
                    </div>
                    <div className="liquid-glass-card rounded-xl px-3 py-2 border border-white/10 text-right">
                      <span className="text-[9px] font-mono text-muted-foreground uppercase block">
                        Data Mode
                      </span>
                      <span className="text-xs font-mono font-bold text-foreground">
                        Live PKCE
                      </span>
                    </div>
                  </div>
                </div>
                
                {/* Spotify Web API User Profile Data */}
                <UserProfileCard user={currentUserProfile || null} />
              </div>

              {/* 1. Live Telemetry Studio (Taste Radar & Popularity Matrix) */}
              <div id="section-telemetry" className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7">
                <div className="lg:col-span-7">
                  <LiveTasteRadar />
                </div>
                <div className="lg:col-span-5">
                  <LivePopularityMatrix />
                </div>
              </div>

              {/* 2. Live Catalog Search Discovery (/v1/search) */}
              <div id="section-search">
                <SpotifySearchBox />
              </div>

              {/* 3. Algorithmic Recommendations */}
              <div id="section-recommendations">
                <RecommendationsView />
              </div>

              {/* 4. Top Items Sections (/v1/me/top/tracks & /v1/me/top/artists) */}
              <div id="section-top-items" className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
                <TopTracks />
                <TopArtists />
              </div>

              {/* 5. Sound Palette & Genre Spectrum */}
              <div id="section-genres">
                <GenreCloud />
              </div>

              {/* 5. Library & Saved Songs & Following */}
              <div id="section-library">
                <LibraryAndSaved />
              </div>

              {/* 6. History & Playlists */}
              <div id="section-playlists">
                <HistoryAndPlaylists />
              </div>
            </motion.div>
          ) : (
            /* State 2: Modern Liquid Acrylic Login Gate */
            <motion.div
              key="login-gate"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="py-12 sm:py-20 max-w-xl mx-auto space-y-6"
            >
              <Card className="liquid-glass-card border border-white/15 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-3xl">
                <CardContent className="pt-10 pb-10 px-6 sm:px-12 text-center space-y-6">
                  <div className="h-16 w-16 mx-auto rounded-2xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shadow-[0_0_24px_rgba(184,187,38,0.3)]">
                    <AudioWaveform className="h-8 w-8 animate-pulse" />
                  </div>

                  <div className="space-y-2">
                    <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-foreground">
                      spotify://analytics
                    </h1>
                    <p className="text-xs sm:text-sm font-mono text-muted-foreground max-w-md mx-auto leading-relaxed">
                      A high-precision liquid acrylic audio dashboard for your personal Spotify listening history and analytics.
                    </p>
                  </div>

                  {/* API Telemetry Scope Badges (Solid Filled Gruvbox Style) */}
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                      /v1/me/top/*
                    </Badge>
                    <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                      /v1/me/player
                    </Badge>
                    <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                      /v1/me/tracks
                    </Badge>
                    <Badge className="font-mono text-[9px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5">
                      /v1/search
                    </Badge>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-4 flex items-center justify-center">
                    <Button
                      size="lg"
                      disabled={isLoadingSession}
                      onClick={() => signIn("spotify")}
                      className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-bold px-8 py-5 rounded-xl shadow-lg transition-transform active:scale-95 h-12"
                    >
                      <LogIn className="h-4 w-4 mr-2" />
                      {isLoadingSession ? "Checking session..." : "Connect with Spotify"}
                    </Button>
                  </div>

                  <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-muted-foreground pt-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    <span>OAuth 2.0 PKCE • Strict read-only tokens</span>
                  </div>

                  {/* Vault Alternative Notice */}
                  <div className="pt-2 border-t border-white/10 text-center">
                    <p className="text-[10px] font-mono text-muted-foreground mb-3">
                      Have a "my_spotify_data.zip" file?
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.location.href = '/vault'}
                      className="bg-transparent border-primary/30 text-primary hover:bg-primary/10 font-mono text-xs font-bold rounded-lg h-9 px-6"
                    >
                      Open Local Data Vault
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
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
            Spotify Analytics Dashboard • Liquid Acrylic Audio OS
          </p>
        </div>
      </footer>
    </div>
  );
}



