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
  const [isDemo, setIsDemo] = useState(true);

  const isLoggedIn = !!session?.user;
  const showDashboard = isLoggedIn || isDemo;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <Navbar
        user={isDemo ? MOCK_USER : (session?.user as any)}
        isDemo={isDemo}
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
                {isDemo && !isLoggedIn && (
                  <Badge variant="outline" className="border-accent text-accent font-mono text-[10px]">
                    DEMO DATA
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground font-mono">
                {isLoggedIn
                  ? "Connected to live Spotify Web API via OAuth 2.0 PKCE Session"
                  : "Previewing rich listening statistics with Gruvbox aesthetic tokens"}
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

        {showDashboard ? (
          <>
            {/* Audio Features Bento Grid */}
            <AudioFeaturesBento />

            {/* Top Items Sections */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <TopTracks isDemo={isDemo} />
              <TopArtists isDemo={isDemo} />
            </div>

            {/* History & Playlists */}
            <HistoryAndPlaylists />
          </>
        ) : (
          <Card className="border-border bg-card text-center py-16">
            <CardContent className="space-y-4">
              <div className="h-16 w-16 mx-auto rounded-full bg-primary/20 flex items-center justify-center border border-primary/40 text-primary">
                <Terminal className="h-8 w-8" />
              </div>
              <h3 className="text-xl font-mono font-bold">
                Connect Spotify to Access Dashboard
              </h3>
              <p className="text-sm text-muted-foreground font-mono max-w-md mx-auto">
                Authenticate using Spotify OAuth 2.0 to view your personal listening trends, audio features, and track histories.
              </p>
              <div className="pt-2 flex justify-center gap-4">
                <Button
                  onClick={() => signIn("spotify")}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs"
                >
                  <LogIn className="h-4 w-4 mr-2" />
                  Connect with Spotify
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsDemo(true)}
                  className="font-mono text-xs border-accent/40 text-accent"
                >
                  <Sparkles className="h-4 w-4 mr-2" />
                  Explore Demo Mode
                </Button>
              </div>
            </CardContent>
          </Card>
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
