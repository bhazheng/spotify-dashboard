"use client";

import React, { useState } from "react";
import { useSession, signIn } from "next-auth/react";
import { Navbar } from "@/components/navbar";
import { TopArtists } from "@/components/top-artists";
import { TopTracks } from "@/components/top-tracks";
import { AudioFeaturesBento } from "@/components/audio-features-bento";
import { HistoryAndPlaylists } from "@/components/history-and-playlists";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MOCK_USER } from "@/lib/mock-data";
import { Sparkles, Terminal, LogIn, Disc, Music, ShieldCheck, Activity, BarChart3 } from "lucide-react";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const [isDemo, setIsDemo] = useState(false);

  const isLoggedIn = !!session?.user;
  const isLoadingSession = status === "loading";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <Navbar
        user={isLoggedIn ? (session?.user as any) : isDemo ? MOCK_USER : null}
        isDemo={isDemo}
        onToggleDemo={() => setIsDemo(!isDemo)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* State 1: User is Logged In OR manually switched to Demo */}
        {isLoggedIn || isDemo ? (
          <>
            {/* Top Status Banner */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl border border-border bg-card/40 backdrop-blur-sm">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shrink-0">
                  <Disc className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold font-mono tracking-tight">
                      {isLoggedIn
                        ? `Welcome back, ${session.user?.name}`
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
                      ? "Connected to live Spotify Web API via OAuth 2.0 Session"
                      : "Previewing listening analytics. Connect Spotify for your real listening metrics."}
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

            {/* Audio Features Bento Grid */}
            <AudioFeaturesBento isDemo={isDemo && !isLoggedIn} />

            {/* Top Items Sections */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <TopTracks isDemo={isDemo && !isLoggedIn} />
              <TopArtists isDemo={isDemo && !isLoggedIn} />
            </div>

            {/* History & Playlists */}
            <HistoryAndPlaylists isDemo={isDemo && !isLoggedIn} />
          </>
        ) : (
          /* State 2: Clean Login / Landing Gate (Strict Login First) */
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
                    A retro-modern terminal & Gruvbox analytics dashboard for your personal Spotify listening history.
                  </p>
                </div>

                {/* Feature highlights badge row */}
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <Badge variant="secondary" className="font-mono text-xs bg-muted/60 border border-border gap-1.5 py-1 px-3">
                    <Activity className="h-3.5 w-3.5 text-primary" /> Audio Features
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-xs bg-muted/60 border border-border gap-1.5 py-1 px-3">
                    <BarChart3 className="h-3.5 w-3.5 text-secondary" /> Top Artists & Tracks
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-xs bg-muted/60 border border-border gap-1.5 py-1 px-3">
                    <ShieldCheck className="h-3.5 w-3.5 text-accent" /> OAuth 2.0 PKCE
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
                    Explore Demo First
                  </Button>
                </div>

                <p className="text-[11px] font-mono text-muted-foreground pt-4">
                  Read-only permissions • We never store or transmit your credentials
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-6 mt-12 bg-card/30">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs font-mono text-muted-foreground space-y-1">
          <p>Spotify Data Dashboard • Gruvbox Design System</p>
          <p className="opacity-70">
            Powered by Next.js 15, Auth.js v5, TanStack Query, and Tailwind CSS.
          </p>
        </div>
      </footer>
    </div>
  );
}
