"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LogIn, LogOut, Sparkles, AudioWaveform, Disc3, Gauge, Search, Heart, ListMusic } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import { MockUserProfile } from "@/lib/mock-data";

interface NavbarProps {
  user?: MockUserProfile | null;
  isDemo?: boolean;
  onToggleDemo?: () => void;
}

export function Navbar({ user, isDemo, onToggleDemo }: NavbarProps) {
  const { data: session } = useSession();
  const currentUser = user || session?.user;
  const isLoggedIn = !!session?.user;

  const displayName =
    (currentUser as any)?.display_name ||
    (currentUser as any)?.name ||
    (isDemo ? "Retro Vinyl" : "Spotify Listener");

  const product = (currentUser as any)?.product || "premium";
  const country = (currentUser as any)?.country || "US";
  const followersCount = (currentUser as any)?.followers?.total ?? 1420;

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <header className="border-b border-[rgba(168,153,132,0.18)] bg-[#282828]/85 backdrop-blur-2xl sticky top-0 z-40 transition-all">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 min-h-[3.85rem] py-2 flex items-center justify-between gap-3 sm:gap-6">
        {/* Left: Brand Logo & Title */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shrink-0 shadow-[0_0_15px_rgba(184,187,38,0.25)] transition-transform active:scale-95">
            <AudioWaveform className="h-5 w-5 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-mono font-bold tracking-tight text-sm sm:text-base md:text-lg text-foreground truncate">
                spotify://analytics
              </span>
              <Badge
                variant="outline"
                className="border-primary/40 bg-primary/10 text-primary text-[9px] sm:text-[10px] uppercase font-mono px-1.5 py-0 shrink-0 font-bold"
              >
                gruvbox
              </Badge>
            </div>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground hidden md:block font-mono truncate">
              Liquid Acrylic Audio Telemetry & Listening Engine
            </p>
          </div>
        </div>

        {/* Center: Quick Jump Navigation Links (Desktop) */}
        {(isLoggedIn || isDemo) && (
          <nav className="hidden xl:flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-xl">
            <button
              onClick={() => scrollTo("section-overview")}
              className="px-2.5 py-1 text-xs font-mono text-muted-foreground hover:text-foreground rounded-lg transition-colors"
            >
              Overview
            </button>
            <button
              onClick={() => scrollTo("section-search")}
              className="px-2.5 py-1 text-xs font-mono text-muted-foreground hover:text-foreground rounded-lg transition-colors flex items-center gap-1"
            >
              <Search className="h-3 w-3" />
              Search
            </button>
            <button
              onClick={() => scrollTo("section-audio-features")}
              className="px-2.5 py-1 text-xs font-mono text-muted-foreground hover:text-accent rounded-lg transition-colors flex items-center gap-1"
            >
              <Gauge className="h-3 w-3" />
              Radar
            </button>
            <button
              onClick={() => scrollTo("section-top-items")}
              className="px-2.5 py-1 text-xs font-mono text-muted-foreground hover:text-primary rounded-lg transition-colors flex items-center gap-1"
            >
              <Disc3 className="h-3 w-3" />
              Charts
            </button>
            <button
              onClick={() => scrollTo("section-library")}
              className="px-2.5 py-1 text-xs font-mono text-muted-foreground hover:text-destructive rounded-lg transition-colors flex items-center gap-1"
            >
              <Heart className="h-3 w-3" />
              Library
            </button>
            <button
              onClick={() => scrollTo("section-playlists")}
              className="px-2.5 py-1 text-xs font-mono text-muted-foreground hover:text-secondary rounded-lg transition-colors flex items-center gap-1"
            >
              <ListMusic className="h-3 w-3" />
              Playlists
            </button>
          </nav>
        )}

        {/* Right: Mode Switcher, User Info & Controls */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="font-mono text-[11px] sm:text-xs border-white/10 bg-white/5 hover:bg-white/10 transition-colors h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg"
          >
            <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5 mr-1 text-accent" />
            <span className="hidden xs:inline">{isDemo ? "Live Auth" : "Demo Preview"}</span>
            <span className="xs:hidden">{isDemo ? "Live" : "Demo"}</span>
          </Button>

          {currentUser ? (
            <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 border-l border-[rgba(168,153,132,0.2)]">
              <div className="text-right flex flex-col items-end justify-center min-w-0">
                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold font-mono text-foreground truncate max-w-[120px] sm:max-w-[180px]">
                    {displayName}
                  </span>
                  {isLoggedIn ? (
                    <Badge className="border-primary/40 bg-primary/15 text-primary font-mono text-[8px] sm:text-[9px] px-1 sm:px-1.5 py-0 shrink-0 font-bold">
                      LIVE SYNC
                    </Badge>
                  ) : (
                    <Badge className="border-accent/40 bg-accent/15 text-accent font-mono text-[8px] sm:text-[9px] px-1 sm:px-1.5 py-0 shrink-0 font-bold">
                      DEMO DATA
                    </Badge>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground font-mono truncate hidden sm:block">
                  Account: {product} • Country: {country} • Followers: {Number(followersCount).toLocaleString()}
                </p>
              </div>

              <Avatar className="h-8 w-8 sm:h-9 sm:w-9 border border-white/15 shadow-sm shrink-0 rounded-xl">
                <AvatarImage
                  src={(currentUser as any)?.images?.[0]?.url || (currentUser as any)?.image || ""}
                  alt={displayName}
                />
                <AvatarFallback className="bg-muted text-muted-foreground font-mono text-[10px] sm:text-xs font-semibold">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              {isLoggedIn ? (
                <Tooltip>
                  <TooltipTrigger
                    onClick={() => signOut()}
                    className="text-muted-foreground hover:text-destructive h-7 w-7 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center transition-colors shrink-0 hover:bg-destructive/10"
                  >
                    <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                    Sign Out
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          ) : (
            <Button
              size="sm"
              onClick={() => signIn("spotify")}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-[11px] sm:text-xs font-semibold h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg"
            >
              <LogIn className="h-3 w-3 sm:h-3.5 sm:w-3.5 mr-1" />
              Connect
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
