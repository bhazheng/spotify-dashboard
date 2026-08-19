"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AudioWaveform,
  Sparkles,
  LayoutDashboard,
  Search,
  Sparkle,
  Gauge,
  Disc3,
  Waves,
  Library,
  ListMusic,
  LogOut,
  LogIn,
  Activity,
  Radio,
  X,
} from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import { MockUserProfile } from "@/lib/mock-data";
import { motion, AnimatePresence } from "motion/react";

interface SidebarNavProps {
  user?: MockUserProfile | null;
  isDemo?: boolean;
  onToggleDemo?: () => void;
  activeSection?: string;
  onSelectSection?: (id: string) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_GROUPS = [
  {
    title: "Analytics & Telemetry",
    items: [
      { id: "section-overview", label: "Overview", icon: LayoutDashboard, badge: "Live" },
      { id: "section-audio-features", label: "Audio Radar", icon: Gauge, badge: "Bento" },
      { id: "section-top-items", label: "Top Charts", icon: Disc3, badge: "4W/6M/All" },
      { id: "section-genres", label: "Sound Spectrum", icon: Waves, badge: "Acoustic" },
    ],
  },
  {
    title: "Discovery & Audio",
    items: [
      { id: "section-search", label: "Instant Search", icon: Search, badge: "/v1/search" },
      { id: "section-recommendations", label: "Recommendations", icon: Sparkle, badge: "AI Seed" },
      { id: "section-discovery", label: "New Releases", icon: Radio, badge: "Browse" },
    ],
  },
  {
    title: "Library & Crates",
    items: [
      { id: "section-library", label: "Saved Library", icon: Library, badge: "Tracks" },
      { id: "section-playlists", label: "Playlists & History", icon: ListMusic, badge: "Recent" },
    ],
  },
];

export function SidebarNav({
  user,
  isDemo,
  onToggleDemo,
  activeSection = "section-overview",
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const { data: session } = useSession();
  const currentUser = user || session?.user;
  const isLoggedIn = !!session?.user;

  const displayName =
    (currentUser as any)?.display_name ||
    (currentUser as any)?.name ||
    (isDemo ? "Demo Explorer" : "Guest Listener");

  const product = (currentUser as any)?.product || "premium";
  const country = (currentUser as any)?.country || "US";
  const followers = (currentUser as any)?.followers?.total ?? 44;

  const handleNavClick = (id: string) => {
    if (onSelectSection) onSelectSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full p-4 justify-between select-none">
      {/* Top: Branding & User Profile */}
      <div className="space-y-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shadow-[0_0_15px_rgba(184,187,38,0.25)]">
              <AudioWaveform className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold tracking-tight text-sm text-foreground">
                  spotify://os
                </span>
                <Badge
                  variant="outline"
                  className="border-primary/40 bg-primary/10 text-primary text-[8px] font-mono px-1 py-0 uppercase"
                >
                  Sonoma
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground font-mono">
                Liquid Acrylic Workstation
              </p>
            </div>
          </div>

          {/* Close button for mobile sheet */}
          {mobileOpen && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onCloseMobile}
              className="lg:hidden h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* User Profile Glass Capsule */}
        <div className="liquid-glass-card rounded-xl p-3 border border-border/80">
          <div className="flex items-center gap-3">
            <Avatar className="h-10 w-10 border border-primary/30 shadow-md">
              <AvatarImage
                src={(currentUser as any)?.images?.[0]?.url || (currentUser as any)?.image || ""}
                alt={displayName}
              />
              <AvatarFallback className="bg-muted text-muted-foreground font-mono text-xs font-bold">
                {displayName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-mono font-bold text-foreground truncate">
                  {displayName}
                </span>
                {isLoggedIn ? (
                  <Badge className="bg-primary/20 text-primary border-primary/40 text-[8px] font-mono px-1 py-0 shrink-0">
                    LIVE
                  </Badge>
                ) : isDemo ? (
                  <Badge className="bg-accent/20 text-accent border-accent/40 text-[8px] font-mono px-1 py-0 shrink-0">
                    DEMO
                  </Badge>
                ) : null}
              </div>
              <p className="text-[10px] font-mono text-muted-foreground truncate mt-0.5">
                Tier: {product} • {country} • {followers} followers
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Sections */}
        <nav className="space-y-4 pt-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground/70 px-2 font-bold">
                {group.title}
              </span>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-mono transition-all group relative ${
                        isActive
                          ? "bg-primary/15 text-primary font-bold shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] border border-primary/30"
                          : "text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                            isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <span
                        className={`text-[8px] px-1.5 py-0.2 rounded border font-mono shrink-0 transition-colors ${
                          isActive
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-border/60 text-muted-foreground/60 group-hover:border-border"
                        }`}
                      >
                        {item.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom: Telemetry Metrics, Mode Switcher & Session Controls */}
      <div className="space-y-3 pt-4 border-t border-white/5">
        {/* Real-time Telemetry Monitor */}
        <div className="liquid-glass-card rounded-lg p-2.5 space-y-1.5 text-[9px] font-mono text-muted-foreground">
          <div className="flex items-center justify-between text-foreground">
            <span className="flex items-center gap-1.5 font-bold">
              <Activity className="h-3 w-3 text-primary animate-pulse" />
              Telemetry Engine
            </span>
            <span className="text-primary font-bold">200 OK</span>
          </div>
          <div className="flex justify-between border-t border-white/5 pt-1">
            <span>Auth Protocol</span>
            <span className="text-foreground">OAuth 2.0 PKCE</span>
          </div>
          <div className="flex justify-between">
            <span>Audio Preview</span>
            <span className="text-secondary">HTML5 30s WebAudio</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="flex-1 font-mono text-[11px] border-border/80 bg-white/5 hover:bg-white/10 h-8 px-2"
          >
            <Sparkles className="h-3 w-3 mr-1.5 text-accent" />
            {isDemo ? "Auth Mode" : "Demo Mode"}
          </Button>

          {isLoggedIn ? (
            <Tooltip>
              <TooltipTrigger
                onClick={() => signOut()}
                className="h-8 w-8 rounded-lg border border-border/80 bg-white/5 hover:bg-destructive/20 hover:text-destructive flex items-center justify-center transition-colors text-muted-foreground"
              >
                <LogOut className="h-3.5 w-3.5" />
              </TooltipTrigger>
              <TooltipContent className="bg-popover text-popover-foreground text-[10px] font-mono">
                Sign Out
              </TooltipContent>
            </Tooltip>
          ) : (
            <Button
              size="sm"
              onClick={() => signIn("spotify")}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-[11px] font-semibold h-8 px-2.5"
            >
              <LogIn className="h-3 w-3 mr-1" />
              Connect
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Acrylic Sidebar */}
      <aside className="hidden lg:block w-64 xl:w-72 shrink-0 h-screen sticky top-0 liquid-glass-sidebar z-40 overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Animated Frosted Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 lg:hidden"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed top-0 bottom-0 left-0 w-72 max-w-[85vw] liquid-glass-sidebar z-50 lg:hidden overflow-y-auto"
            >
              {sidebarContent}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
