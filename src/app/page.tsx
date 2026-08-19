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
import { Sparkles, Terminal, LogIn, Disc } from "lucide-react";

export default function DashboardPage() {
  const { data: session } = useSession();
  const [isDemo, setIsDemo] = useState(false);

  const isLoggedIn = !!session?.user;
  const isDemoActive = isDemo || !isLoggedIn;
  const showDashboard = true;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <Navbar
        user={isLoggedIn ? (session?.user as any) : MOCK_USER}
        isDemo={isDemoActive}
        onToggleDemo={() => setIsDemo(!isDemo)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Banner / Info Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl border border-border bg-card/40 backdrop-blur-sm">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-accent/20 flex items-center justify-center border border-accent/40 text-accent shrink-0">
              <Disc className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold font-mono tracking-tight">
                  {isLoggedIn
                    ? `Welcome back, ${session.user?.name}`
                    : "Gruvbox Audio Insights"}
                </h2>
                {!isLoggedIn && (
                  <Badge variant="outline" className="border-accent text-accent font-mono text-[10px]">
                    DEMO MODE
                  </Badge>
                )}
                {isLoggedIn && (
                  <Badge variant="outline" className="border-primary text-primary font-mono text-[10px]">
                    LIVE SPOTIFY SYNC
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground font-mono">
                {isLoggedIn
                  ? "Connected to live Spotify Web API via OAuth 2.0 Session"
                  : "Previewing listening statistics with Gruvbox aesthetic tokens. Sign in to view your real data."}
              </p>
            </div>
          </div>

          {!isLoggedIn && (
            <div className="flex items-center gap-3">
              <Button
                onClick={() => signIn("spotify")}
                className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs"
              >
                <LogIn className="h-4 w-4 mr-2" />
                Sign in with Spotify
              </Button>
            </div>
          )}
        </div>

        {/* Audio Features Bento Grid */}
        <AudioFeaturesBento isDemo={!isLoggedIn || isDemo} />

        {/* Top Items Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <TopTracks isDemo={!isLoggedIn || isDemo} />
          <TopArtists isDemo={!isLoggedIn || isDemo} />
        </div>

        {/* History & Playlists */}
        <HistoryAndPlaylists isDemo={!isLoggedIn || isDemo} />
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
