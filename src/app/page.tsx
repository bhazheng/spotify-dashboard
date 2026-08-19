"use client";

import React, { useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { Navbar } from "@/components/navbar";
import { SidebarNav } from "@/components/sidebar-nav";
import { TopArtists } from "@/components/top-artists";
import { TopTracks } from "@/components/top-tracks";
import { AudioFeaturesBento } from "@/components/audio-features-bento";
import { HistoryAndPlaylists } from "@/components/history-and-playlists";
import { LibraryAndSaved } from "@/components/library-and-saved";
import { SpotifySearchBox } from "@/components/spotify-search-box";
import { RecommendationsView } from "@/components/recommendations-view";
import { DiscoverSection } from "@/components/discover-section";
import { NowPlayingBar } from "@/components/now-playing-bar";
import { GenreCloud } from "@/components/genre-cloud";
import { SectionDock } from "@/components/section-dock";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MOCK_USER } from "@/lib/mock-data";
import { useCurrentUser } from "@/lib/api-hooks";
import { Sparkles, LogIn, AudioWaveform, ShieldCheck, Activity } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const [isDemo, setIsDemo] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("section-overview");

  const isLoggedIn = !!session?.user;
  const isLoadingSession = status === "loading";
  const { data: currentUserProfile } = useCurrentUser(isDemo && !isLoggedIn);

  const activeUser = isLoggedIn
    ? (currentUserProfile as any) || session?.user
    : isDemo
    ? MOCK_USER
    : null;

  return (
    <div className="min-h-screen bg-[#141414] text-foreground flex flex-col font-sans selection:bg-primary/25 selection:text-foreground relative overflow-x-hidden">
      {/* Ambient Lighting Orbs (Liquid Acrylic Atmosphere) */}
      <div className="ambient-glow-orb ambient-glow-amber w-[450px] h-[450px] -top-32 -left-32 opacity-25" />
      <div className="ambient-glow-orb ambient-glow-aqua w-[500px] h-[500px] top-1/3 -right-48 opacity-20" />
      <div className="ambient-glow-orb ambient-glow-green w-[400px] h-[400px] bottom-24 left-1/4 opacity-15" />

      {/* Responsive Shell: Desktop Sidebar + Fluid Main Viewport */}
      <div className="flex-1 flex w-full relative z-10">
        {/* Persistent Pro Sidebar (Desktop) / Sliding Sheet (Mobile) */}
        {(isLoggedIn || isDemo) && (
          <SidebarNav
            user={activeUser}
            isDemo={isDemo}
            onToggleDemo={() => setIsDemo(!isDemo)}
            activeSection={activeSection}
            onSelectSection={(id) => setActiveSection(id)}
            mobileOpen={mobileNavOpen}
            onCloseMobile={() => setMobileNavOpen(false)}
          />
        )}

        {/* Main Workstation Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Glass Navbar on Mobile/Tablet */}
          <div className="lg:hidden sticky top-0 z-30">
            <Navbar
              user={activeUser}
              isDemo={isDemo}
              onToggleDemo={() => setIsDemo(!isDemo)}
              onOpenMobile={() => setMobileNavOpen(true)}
            />
          </div>

          {/* Floating Section Dock on Wide Viewports */}
          {(isLoggedIn || isDemo) && <SectionDock />}

          <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8 pb-32">
            <AnimatePresence mode="wait">
              {/* State 1: Active Dashboard Session (Live or Demo) */}
              {isLoggedIn || isDemo ? (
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
                    className="liquid-glass-card rounded-2xl p-4 sm:p-6 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-primary font-bold uppercase tracking-wider">
                          Workstation Telemetry
                        </span>
                        <Badge
                          variant="outline"
                          className="border-primary/40 bg-primary/10 text-primary font-mono text-[9px]"
                        >
                          v2.0 Sonoma
                        </Badge>
                      </div>
                      <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-foreground font-mono">
                        Spotify Listening Analytics
                      </h1>
                      <p className="text-xs sm:text-sm font-mono text-muted-foreground">
                        Real-time audio features, acoustic velocity radar, and listening history.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="liquid-glass-card rounded-xl px-3 py-2 border border-white/10 text-right">
                        <span className="text-[9px] font-mono text-muted-foreground uppercase block">
                          Audio Preview Engine
                        </span>
                        <span className="text-xs font-mono font-bold text-primary flex items-center gap-1.5 justify-end">
                          <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                          Ready
                        </span>
                      </div>
                      <div className="liquid-glass-card rounded-xl px-3 py-2 border border-white/10 text-right">
                        <span className="text-[9px] font-mono text-muted-foreground uppercase block">
                          Data Mode
                        </span>
                        <span className="text-xs font-mono font-bold text-foreground">
                          {isLoggedIn ? "Live PKCE" : "Mock Demo"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 1. Live Catalog Search Discovery (/v1/search) */}
                  <div id="section-search">
                    <SpotifySearchBox isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 2. Algorithmic Recommendations (/v1/recommendations) */}
                  <div id="section-recommendations">
                    <RecommendationsView isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 3. Audio Features Bento Grid & Taste Radar (/v1/audio-features) */}
                  <div id="section-audio-features">
                    <AudioFeaturesBento isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 4. Top Items Sections (/v1/me/top/tracks & /v1/me/top/artists) */}
                  <div id="section-top-items" className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
                    <TopTracks isDemo={isDemo && !isLoggedIn} />
                    <TopArtists isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 5. Sound Palette & Genre Spectrum */}
                  <div id="section-genres">
                    <GenreCloud isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 6. Library & Saved Songs & Following */}
                  <div id="section-library">
                    <LibraryAndSaved isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 7. Browse Discovery: New Releases */}
                  <div id="section-discovery">
                    <DiscoverSection isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 8. History & Playlists */}
                  <div id="section-playlists">
                    <HistoryAndPlaylists isDemo={isDemo && !isLoggedIn} />
                  </div>

                  {/* 9. Sticky Live Playback Control Bar */}
                  <NowPlayingBar isDemo={isDemo && !isLoggedIn} />
                </motion.div>
              ) : (
                /* State 2: Modern Liquid Acrylic Login Landing Gate */
                <motion.div
                  key="login-gate"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="py-12 sm:py-20 max-w-xl mx-auto space-y-6"
                >
                  <Card className="liquid-glass-card border border-white/15 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-3xl">
                    <div className="h-1 bg-gradient-to-r from-primary via-secondary to-accent" />
                    <CardContent className="pt-10 pb-10 px-6 sm:px-12 text-center space-y-6">
                      <div className="h-16 w-16 mx-auto rounded-2xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shadow-[0_0_24px_rgba(184,187,38,0.3)]">
                        <AudioWaveform className="h-8 w-8 animate-pulse" />
                      </div>

                      <div className="space-y-2">
                        <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-foreground">
                          spotify://glass-os
                        </h1>
                        <p className="text-xs sm:text-sm font-mono text-muted-foreground max-w-md mx-auto leading-relaxed">
                          A high-precision macOS Sonoma liquid acrylic analytics workstation for your personal Spotify listening telemetry.
                        </p>
                      </div>

                      {/* API Telemetry Scope Badges */}
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        <Badge variant="outline" className="font-mono text-[10px] border-white/10 bg-white/5">
                          /v1/me/top/*
                        </Badge>
                        <Badge variant="outline" className="font-mono text-[10px] border-white/10 bg-white/5">
                          /v1/audio-features
                        </Badge>
                        <Badge variant="outline" className="font-mono text-[10px] border-white/10 bg-white/5">
                          /v1/me/player
                        </Badge>
                        <Badge variant="outline" className="font-mono text-[10px] border-white/10 bg-white/5">
                          /v1/recommendations
                        </Badge>
                        <Badge variant="outline" className="font-mono text-[10px] border-white/10 bg-white/5">
                          /v1/search
                        </Badge>
                      </div>

                      {/* Action Buttons */}
                      <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                        <Button
                          size="lg"
                          disabled={isLoadingSession}
                          onClick={() => signIn("spotify")}
                          className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-bold px-6 py-5 rounded-xl shadow-lg transition-transform active:scale-95 h-12"
                        >
                          <LogIn className="h-4 w-4 mr-2" />
                          {isLoadingSession ? "Checking session..." : "Connect with Spotify"}
                        </Button>

                        <Button
                          size="lg"
                          variant="outline"
                          onClick={() => setIsDemo(true)}
                          className="w-full sm:w-auto font-mono text-xs border-white/15 bg-white/5 hover:bg-white/10 px-5 py-5 rounded-xl transition-transform active:scale-95 h-12 text-foreground"
                        >
                          <Sparkles className="h-4 w-4 mr-2 text-accent" />
                          Explore Demo Preview
                        </Button>
                      </div>

                      <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-muted-foreground pt-2">
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                        <span>OAuth 2.0 PKCE • Strict read-only tokens</span>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Liquid Acrylic Footer */}
      <footer className="border-t border-white/10 py-5 mt-auto bg-[#181818]/60 backdrop-blur-xl relative z-10">
        <div className="max-w-7xl mx-auto px-4 text-center text-[10px] sm:text-[11px] font-mono text-muted-foreground space-y-1">
          <p>Spotify Glass OS Workstation • Liquid Acrylic & Gruvbox Precision</p>
          <p className="opacity-75 text-[9px]">
            Responsive across Mobile (375px+), Tablet (768px+), and Desktop (1024px+).
          </p>
        </div>
      </footer>
    </div>
  );
}
