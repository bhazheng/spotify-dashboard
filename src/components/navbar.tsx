"use client";

import React, { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  LogIn,
  LogOut,
  Sparkles,
  AudioWaveform,
  Disc3,
  Gauge,
  Search,
  Heart,
  ListMusic,
  Menu,
  X,
  Radio,
  UserCheck,
} from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import { MockUserProfile } from "@/lib/mock-data";
import { motion, AnimatePresence } from "motion/react";

interface NavbarProps {
  user?: MockUserProfile | null;
  isDemo?: boolean;
  onToggleDemo?: () => void;
}

export function Navbar({ user, isDemo, onToggleDemo }: NavbarProps) {
  const { data: session } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <header className="border-b border-[rgba(168,153,132,0.18)] bg-[#282828]/90 backdrop-blur-2xl sticky top-0 z-40 transition-all">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 min-h-[3.75rem] py-2 flex items-center justify-between gap-2 sm:gap-6">
        {/* Left: Brand Logo & Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shrink-0 shadow-[0_0_12px_rgba(184,187,38,0.25)]">
            <AudioWaveform className="h-4 w-4 sm:h-5 sm:w-5 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-mono font-bold tracking-tight text-xs sm:text-base text-foreground truncate">
                spotify://analytics
              </span>
              <Badge
                variant="outline"
                className="hidden xs:inline-flex border-primary/40 bg-primary/10 text-primary text-[8px] sm:text-[9px] uppercase font-mono px-1.5 py-0 shrink-0 font-bold"
              >
                PRO
              </Badge>
            </div>
            <p className="text-[10px] text-muted-foreground hidden md:block font-mono truncate">
              Liquid Acrylic Audio Telemetry & Listening Engine
            </p>
          </div>
        </div>

        {/* Center: Desktop Navigation Quick Links (>= 1024px) */}
        {(isLoggedIn || isDemo) && (
          <nav className="hidden lg:flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-xl">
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

        {/* Right: Desktop Controls (>= 640px) */}
        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="font-mono text-xs border-white/10 bg-white/5 hover:bg-white/10 transition-colors h-8 px-2.5 rounded-lg text-foreground"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5 text-accent" />
            <span>{isDemo ? "Live Auth" : "Demo Preview"}</span>
          </Button>

          {currentUser ? (
            <div className="flex items-center gap-2.5 pl-2.5 border-l border-[rgba(168,153,132,0.2)]">
              <div className="text-right flex flex-col items-end justify-center min-w-0">
                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold font-mono text-foreground truncate max-w-[130px] md:max-w-[180px]">
                    {displayName}
                  </span>
                  {isLoggedIn ? (
                    <Badge className="border-primary/40 bg-primary/15 text-primary font-mono text-[8px] px-1 py-0 shrink-0 font-bold">
                      LIVE
                    </Badge>
                  ) : (
                    <Badge className="border-accent/40 bg-accent/15 text-accent font-mono text-[8px] px-1 py-0 shrink-0 font-bold">
                      DEMO
                    </Badge>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground font-mono truncate">
                  {product} • {country}
                </p>
              </div>

              <Avatar className="h-8 w-8 sm:h-9 sm:w-9 border border-white/15 shadow-sm shrink-0 rounded-xl">
                <AvatarImage
                  src={(currentUser as any)?.images?.[0]?.url || (currentUser as any)?.image || ""}
                  alt={displayName}
                />
                <AvatarFallback className="bg-muted text-muted-foreground font-mono text-xs font-semibold">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              {isLoggedIn ? (
                <Tooltip>
                  <TooltipTrigger
                    onClick={() => signOut()}
                    className="text-muted-foreground hover:text-destructive h-8 w-8 rounded-lg flex items-center justify-center transition-colors shrink-0 hover:bg-destructive/10"
                  >
                    <LogOut className="h-4 w-4" />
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
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-semibold h-8 px-3 rounded-lg"
            >
              <LogIn className="h-3.5 w-3.5 mr-1.5" />
              Connect
            </Button>
          )}
        </div>

        {/* Mobile Right Controls (< 640px) */}
        <div className="flex sm:hidden items-center gap-1.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="font-mono text-[10px] border-white/10 bg-white/5 hover:bg-white/10 transition-colors h-7 px-2 rounded-lg text-foreground"
          >
            <Sparkles className="h-3 w-3 mr-1 text-accent" />
            <span>{isDemo ? "Live" : "Demo"}</span>
          </Button>

          {currentUser && (
            <Avatar className="h-7 w-7 border border-white/15 shadow-sm shrink-0 rounded-lg">
              <AvatarImage
                src={(currentUser as any)?.images?.[0]?.url || (currentUser as any)?.image || ""}
                alt={displayName}
              />
              <AvatarFallback className="bg-muted text-muted-foreground font-mono text-[9px] font-semibold">
                {displayName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          )}

          {/* Mobile Menu Hamburger Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="h-7 w-7 p-0 rounded-lg border-white/10 bg-white/5 hover:bg-white/10 text-foreground"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Glassmorphism Dropdown Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="sm:hidden border-t border-white/10 bg-[#282828]/95 backdrop-blur-3xl overflow-hidden px-4 py-3.5 space-y-3.5 shadow-2xl"
          >
            {/* User Profile Card on Mobile */}
            {currentUser ? (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="h-9 w-9 border border-white/15 shadow-sm shrink-0 rounded-xl">
                    <AvatarImage
                      src={(currentUser as any)?.images?.[0]?.url || (currentUser as any)?.image || ""}
                      alt={displayName}
                    />
                    <AvatarFallback className="bg-muted text-muted-foreground font-mono text-xs font-semibold">
                      {displayName.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold font-mono text-foreground truncate">
                        {displayName}
                      </span>
                      {isLoggedIn ? (
                        <Badge className="border-primary/40 bg-primary/15 text-primary font-mono text-[8px] px-1 py-0 font-bold">
                          LIVE
                        </Badge>
                      ) : (
                        <Badge className="border-accent/40 bg-accent/15 text-accent font-mono text-[8px] px-1 py-0 font-bold">
                          DEMO
                        </Badge>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground font-mono truncate mt-0.5">
                      Tier: {product} • Country: {country}
                    </p>
                  </div>
                </div>

                {isLoggedIn ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => signOut()}
                    className="h-7 px-2 text-[10px] font-mono border-destructive/30 text-destructive hover:bg-destructive/10 rounded-lg shrink-0"
                  >
                    <LogOut className="h-3 w-3 mr-1" />
                    Logout
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => signIn("spotify")}
                    className="h-7 px-2.5 text-[10px] font-mono bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg shrink-0"
                  >
                    <LogIn className="h-3 w-3 mr-1" />
                    Connect
                  </Button>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center space-y-2">
                <p className="text-xs font-mono text-muted-foreground">
                  Connect your Spotify account to sync live listening data.
                </p>
                <Button
                  size="sm"
                  onClick={() => signIn("spotify")}
                  className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-semibold h-8 rounded-lg"
                >
                  <LogIn className="h-3.5 w-3.5 mr-1.5" />
                  Connect with Spotify
                </Button>
              </div>
            )}

            {/* Quick Section Jump Links */}
            {(isLoggedIn || isDemo) && (
              <div className="space-y-1 pt-1">
                <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground font-bold px-1 block mb-1">
                  Dashboard Sections
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => scrollTo("section-overview")}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-foreground border border-white/5 transition-colors"
                  >
                    <Radio className="h-3.5 w-3.5 text-primary" />
                    Overview
                  </button>
                  <button
                    onClick={() => scrollTo("section-search")}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-foreground border border-white/5 transition-colors"
                  >
                    <Search className="h-3.5 w-3.5 text-accent" />
                    Catalog Search
                  </button>
                  <button
                    onClick={() => scrollTo("section-audio-features")}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-foreground border border-white/5 transition-colors"
                  >
                    <Gauge className="h-3.5 w-3.5 text-secondary" />
                    Audio Radar
                  </button>
                  <button
                    onClick={() => scrollTo("section-top-items")}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-foreground border border-white/5 transition-colors"
                  >
                    <Disc3 className="h-3.5 w-3.5 text-primary" />
                    Top Charts
                  </button>
                  <button
                    onClick={() => scrollTo("section-library")}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-foreground border border-white/5 transition-colors"
                  >
                    <Heart className="h-3.5 w-3.5 text-destructive" />
                    Liked Songs
                  </button>
                  <button
                    onClick={() => scrollTo("section-playlists")}
                    className="flex items-center gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-foreground border border-white/5 transition-colors"
                  >
                    <ListMusic className="h-3.5 w-3.5 text-[#fabd2f]" />
                    Playlists
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
