"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LogIn, LogOut, Sparkles, AudioWaveform, Menu } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import { MockUserProfile } from "@/lib/mock-data";

interface NavbarProps {
  user?: MockUserProfile | null;
  isDemo?: boolean;
  onToggleDemo?: () => void;
  onOpenMobile?: () => void;
}

export function Navbar({ user, isDemo, onToggleDemo, onOpenMobile }: NavbarProps) {
  const { data: session } = useSession();
  const currentUser = user || session?.user;
  const isLoggedIn = !!session?.user;

  const displayName =
    (currentUser as any)?.display_name ||
    (currentUser as any)?.name ||
    (isDemo ? "Demo Explorer" : "Spotify Listener");

  return (
    <header className="border-b border-white/10 bg-[#1e1e1e]/75 backdrop-blur-2xl sticky top-0 z-30 transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
        {/* Left: Mobile Menu Trigger & Brand Logo */}
        <div className="flex items-center gap-3 min-w-0">
          {onOpenMobile && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenMobile}
              className="lg:hidden h-8 w-8 p-0 border-white/10 bg-white/5 hover:bg-white/10 text-foreground"
            >
              <Menu className="h-4 w-4" />
            </Button>
          )}

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shrink-0 shadow-[0_0_12px_rgba(184,187,38,0.2)]">
              <AudioWaveform className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold tracking-tight text-sm text-foreground truncate">
                  spotify://os
                </span>
                <Badge
                  variant="outline"
                  className="border-primary/40 bg-primary/10 text-primary text-[8px] sm:text-[9px] uppercase font-mono px-1 py-0 shrink-0"
                >
                  Sonoma
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground hidden sm:block font-mono truncate">
                Liquid Acrylic Pro Audio Workstation
              </p>
            </div>
          </div>
        </div>

        {/* Right Section: Demo Mode Toggle & Profile Status */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="font-mono text-[11px] sm:text-xs border-white/10 bg-white/5 hover:bg-white/10 h-7 sm:h-8 px-2 sm:px-2.5"
          >
            <Sparkles className="h-3 w-3 mr-1 text-accent" />
            <span className="hidden xs:inline">{isDemo ? "Live Auth" : "Demo Preview"}</span>
            <span className="xs:hidden">{isDemo ? "Live" : "Demo"}</span>
          </Button>

          {currentUser ? (
            <div className="flex items-center gap-2 pl-2 border-l border-white/10">
              <div className="text-right hidden sm:flex flex-col items-end justify-center min-w-0">
                <div className="flex items-center justify-end gap-1.5">
                  <span className="text-xs font-bold font-mono text-foreground truncate max-w-[140px]">
                    {displayName}
                  </span>
                  {isLoggedIn ? (
                    <Badge className="bg-primary/20 text-primary border-primary/40 text-[8px] font-mono px-1 py-0">
                      LIVE
                    </Badge>
                  ) : (
                    <Badge className="bg-accent/20 text-accent border-accent/40 text-[8px] font-mono px-1 py-0">
                      DEMO
                    </Badge>
                  )}
                </div>
              </div>

              <Avatar className="h-8 w-8 border border-white/15 shadow-sm shrink-0">
                <AvatarImage
                  src={(currentUser as any)?.images?.[0]?.url || (currentUser as any)?.image || ""}
                  alt={displayName}
                />
                <AvatarFallback className="bg-muted text-muted-foreground font-mono text-[10px] font-semibold">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              {isLoggedIn && (
                <Tooltip>
                  <TooltipTrigger
                    onClick={() => signOut()}
                    className="text-muted-foreground hover:text-destructive h-7 w-7 rounded-md flex items-center justify-center transition-colors shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover text-popover-foreground text-[10px] font-mono">
                    Sign Out
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ) : (
            <Button
              size="sm"
              onClick={() => signIn("spotify")}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-[11px] sm:text-xs font-semibold h-7 sm:h-8 px-2.5 sm:px-3"
            >
              <LogIn className="h-3 w-3 mr-1" />
              Connect
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
