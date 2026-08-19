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
import { Sparkles, Terminal, LogIn, Disc, Activity, BarChart3, ShieldCheck, Radio, Music } from "lucide-react";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const [isDemo, setIsDemo] = useState(false);

  const isLoggedIn = !!session?.user;
  const isLoadingSession = status === "loading";
  const { data: currentUserProfile } = useCurrentUser(isDemo && !isLoggedIn);

  const activeUser = isLoggedIn ? (currentUserProfile as any) || session?.user : isDemo ? MOCK_USER : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <Navbar
        user={activeUser}
        isDemo={isDemo}
        onToggleDemo={() => setIsDemo(!isDemo)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-24">
        {/* State 1: User is Logged In OR manually switched to Demo */}
        {isLoggedIn || isDemo ? (
          <>
            {/* Top Status & User Profile Banner */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl border border-border bg-card/40 backdrop-blur-sm">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shrink-0">
                  <Disc className="h-6 w-6 animate-spin-slow" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold font-mono tracking-tight">
                      {isLoggedIn
                        ? `Welcome, ${activeUser?.display_name || activeUser?.name || "Spotify Listener"}`
                        : "Preview Mode (Mock Data)"}
                    </h2>
                    {isLoggedIn ? (
                      <Badge variant="outline" className="border-primary text-primary font-mono text-[10px]">
                        LIVE SPOTIFY SYNC
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-accent text-accent font-mono text-[10px]">
                        DEMO PREVIEW
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-mono">
                    {isLoggedIn
                      ? `Account: ${activeUser?.product || "premium"} • Country: ${activeUser?.country || "Global"} • Followers: ${(activeUser?.followers?.total || 0).toLocaleString()}`
                      : "Previewing all endpoints with Gruvbox aesthetic. Connect Spotify for your real live metrics."}
                  </p>
                </div>
              </div>

              {!isLoggedIn && (
                <Button
                  onClick={() => signIn("spotify")}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs"
                >
                  <LogIn className="h-4 w-4 mr-2" />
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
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
          </>
        ) : (
          /* State 2: Clean Login Gate */
          <div className="py-12 md:py-16 max-w-3xl mx-auto space-y-8">
            <Card className="border-border bg-card/60 backdrop-blur-md shadow-2xl relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-accent to-secondary" />
              <CardContent className="pt-12 pb-12 px-6 sm:px-12 text-center space-y-6">
                <div className="h-20 w-20 mx-auto rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/30 text-primary shadow-inner">
                  <Terminal className="h-10 w-10" />
                </div>

                <div className="space-y-2">
                  <h1 className="text-3xl sm:text-4xl font-bold font-mono tracking-tight">
                    spotify://analytics
                  </h1>
                  <p className="text-sm font-mono text-muted-foreground max-w-md mx-auto">
                    A comprehensive, full-spectrum analytics and live playback dashboard for the Spotify Web API.
                  </p>
                </div>

                {/* API coverage badge row */}
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/me
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/me/top/*
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/me/player
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/audio-features
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/me/tracks
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/me/following
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/search
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[11px] bg-muted/60 border border-border">
                    /v1/me/playlists
                  </Badge>
                </div>

                {/* Login Action Buttons */}
                <div className="pt-6 flex flex-col sm:flex-row items-center justify-center gap-4">
                  <Button
                    size="lg"
                    disabled={isLoadingSession}
                    onClick={() => signIn("spotify")}
                    className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-sm font-semibold px-8 py-6 shadow-md"
                  >
                    <LogIn className="h-5 w-5 mr-2" />
                    {isLoadingSession ? "Checking session..." : "Connect with Spotify"}
                  </Button>

                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => setIsDemo(true)}
                    className="w-full sm:w-auto font-mono text-sm border-border hover:bg-muted/40 px-6 py-6"
                  >
                    <Sparkles className="h-4 w-4 mr-2 text-accent" />
                    Explore Demo Mode
                  </Button>
                </div>

                <p className="text-[11px] font-mono text-muted-foreground pt-4">
                  Full Spotify API suite • PKCE OAuth 2.0 • Session caching
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-6 mt-auto bg-card/30">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs font-mono text-muted-foreground space-y-1">
          <p>Spotify Data Dashboard • Complete Web API Suite</p>
          <p className="opacity-70">
            Powered by Next.js 15, Auth.js v5, TanStack Query, and Tailwind CSS.
          </p>
        </div>
      </footer>
    </div>
  );
}
