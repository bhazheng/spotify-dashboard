"use client";

import React, { useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { Navbar } from "@/components/navbar";
import { TopArtists } from "@/components/top-artists";
import { TopTracks } from "@/components/top-tracks";
import { AudioFeaturesBento } from "@/components/audio-features-bento";
import { HistoryAndPlaylists } from "@/components/history-and-playlists";
import { LibraryAndSaved } from "@/components/library-and-saved";
import { SpotifySearchBox } from "@/components/spotify-search-box";
import { RecommendationsView } from "@/components/recommendations-view";
import { DiscoverSection } from "@/components/discover-section";
import { NowPlayingBar } from "@/components/now-playing-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MOCK_USER } from "@/lib/mock-data";
import { useCurrentUser } from "@/lib/api-hooks";
import { Sparkles, Terminal, LogIn, Disc, AudioWaveform } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const [isDemo, setIsDemo] = useState(false);

  const isLoggedIn = !!session?.user;
  const isLoadingSession = status === "loading";
  const { data: currentUserProfile } = useCurrentUser(isDemo && !isLoggedIn);

  const activeUser = isLoggedIn ? (currentUserProfile as any) || session?.user : isDemo ? MOCK_USER : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans selection:bg-primary/20">
      <Navbar
        user={activeUser}
        isDemo={isDemo}
        onToggleDemo={() => setIsDemo(!isDemo)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 pb-28">
        <AnimatePresence mode="wait">
          {/* State 1: Logged In OR Demo Preview Active */}
          {isLoggedIn || isDemo ? (
            <motion.div
              key="dashboard-content"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6 sm:space-y-8"
            >
              {/* User Profile & Connection Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl border border-border/80 bg-card/60 backdrop-blur-sm shadow-sm">
                <div className="flex items-center gap-3.5">
                  <div className="h-11 w-11 rounded-lg bg-primary/15 flex items-center justify-center border border-primary/30 text-primary shrink-0">
                    <Disc className="h-5 w-5 animate-spin-slow" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold font-mono tracking-tight">
                        {isLoggedIn
                          ? `Welcome back, ${activeUser?.display_name || activeUser?.name || "Listener"}`
                          : "Gruvbox Audio Insights Preview"}
                      </h2>
                      {isLoggedIn ? (
                        <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary font-mono text-[10px]">
                          LIVE SYNC
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[10px]">
                          DEMO DATA
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">
                      {isLoggedIn
                        ? `Account: ${activeUser?.product || "premium"} • Country: ${activeUser?.country || "Global"} • Followers: ${(activeUser?.followers?.total || 0).toLocaleString()}`
                        : "Previewing rich metrics across all Spotify Web API endpoints."}
                    </p>
                  </div>
                </div>

                {!isLoggedIn && (
                  <Button
                    size="sm"
                    onClick={() => signIn("spotify")}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs h-8 px-3.5 self-start sm:self-auto"
                  >
                    <LogIn className="h-3.5 w-3.5 mr-1.5" />
                    Connect Real Account
                  </Button>
                )}
              </div>

              {/* 1. Live Catalog Search Discovery (/v1/search) */}
              <SpotifySearchBox isDemo={isDemo && !isLoggedIn} />

              {/* 2. Algorithmic Recommendations (/v1/recommendations) */}
              <RecommendationsView isDemo={isDemo && !isLoggedIn} />

              {/* 3. Audio Features Bento Grid (/v1/audio-features) */}
              <AudioFeaturesBento isDemo={isDemo && !isLoggedIn} />

              {/* 4. Top Items Sections (/v1/me/top/tracks & /v1/me/top/artists) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                <TopTracks isDemo={isDemo && !isLoggedIn} />
                <TopArtists isDemo={isDemo && !isLoggedIn} />
              </div>

              {/* 5. Library & Saved Songs & Following (/v1/me/tracks & /v1/me/following) */}
              <LibraryAndSaved isDemo={isDemo && !isLoggedIn} />

              {/* 6. Browse Discovery: New Releases & Featured Playlists (/v1/browse/*) */}
              <DiscoverSection isDemo={isDemo && !isLoggedIn} />

              {/* 7. History & Playlists (/v1/me/player/recently-played & /v1/me/playlists) */}
              <HistoryAndPlaylists isDemo={isDemo && !isLoggedIn} />

              {/* 8. Sticky Live Playback Control Bar (/v1/me/player & playback state) */}
              <NowPlayingBar isDemo={isDemo && !isLoggedIn} />
            </motion.div>
          ) : (
            /* State 2: Impeccable Gate Landing View */
            <motion.div
              key="login-gate"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="py-12 sm:py-16 max-w-2xl mx-auto space-y-6"
            >
              <Card className="border border-border/80 bg-card/80 backdrop-blur-xl shadow-2xl overflow-hidden rounded-2xl">
                <div className="h-1 bg-gradient-to-r from-primary via-accent to-secondary" />
                <CardContent className="pt-10 pb-10 px-6 sm:px-10 text-center space-y-6">
                  <div className="h-16 w-16 mx-auto rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/30 text-primary shadow-inner">
                    <AudioWaveform className="h-8 w-8" />
                  </div>

                  <div className="space-y-2">
                    <h1 className="text-2xl sm:text-3xl font-bold font-mono tracking-tight">
                      spotify://analytics
                    </h1>
                    <p className="text-xs sm:text-sm font-mono text-muted-foreground max-w-md mx-auto leading-relaxed">
                      A warm, high-craft Gruvbox analytics dashboard for your personal Spotify listening history and real-time audio telemetry.
                    </p>
                  </div>

                  {/* Scopes & Endpoints */}
                  <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                    <Badge variant="secondary" className="font-mono text-[10px] bg-muted/50 border border-border/80">
                      /v1/me
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-[10px] bg-muted/50 border border-border/80">
                      /v1/me/top/*
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-[10px] bg-muted/50 border border-border/80">
                      /v1/me/player
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-[10px] bg-muted/50 border border-border/80">
                      /v1/audio-features
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-[10px] bg-muted/50 border border-border/80">
                      /v1/me/tracks
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-[10px] bg-muted/50 border border-border/80">
                      /v1/search
                    </Badge>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Button
                      size="lg"
                      disabled={isLoadingSession}
                      onClick={() => signIn("spotify")}
                      className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-semibold px-6 py-5 shadow-sm transition-transform active:scale-95"
                    >
                      <LogIn className="h-4 w-4 mr-2" />
                      {isLoadingSession ? "Checking session..." : "Connect with Spotify"}
                    </Button>

                    <Button
                      size="lg"
                      variant="outline"
                      onClick={() => setIsDemo(true)}
                      className="w-full sm:w-auto font-mono text-xs border-border hover:bg-muted/40 px-5 py-5 transition-transform active:scale-95"
                    >
                      <Sparkles className="h-4 w-4 mr-2 text-accent" />
                      Explore Demo Preview
                    </Button>
                  </div>

                  <p className="text-[11px] font-mono text-muted-foreground/80 pt-2">
                    Authenticated via Spotify OAuth 2.0 PKCE • Strict read-only tokens
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Craft Footer */}
      <footer className="border-t border-border/70 py-6 mt-auto bg-card/40">
        <div className="max-w-7xl mx-auto px-4 text-center text-[11px] font-mono text-muted-foreground space-y-1">
          <p>Spotify Data Dashboard • Gruvbox Craft Design System</p>
          <p className="opacity-75 text-[10px]">
            Powered by Next.js 15, Auth.js v5, TanStack Query, and Tailwind CSS.
          </p>
        </div>
      </footer>
    </div>
  );
}
