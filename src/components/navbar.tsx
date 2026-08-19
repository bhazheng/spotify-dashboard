"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LogIn, LogOut, Sparkles, AudioWaveform } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import { MockUserProfile } from "@/lib/mock-data";

interface NavbarProps {
  user?: MockUserProfile | null;
  isDemo?: boolean;
  onToggleDemo?: () => void;
}

export function Navbar({ user, isDemo, onToggleDemo }: NavbarProps) {
  const { data: session } = useSession();
  const currentUser = session?.user || user;
  const displayName =
    (currentUser as any)?.display_name ||
    (currentUser as any)?.name ||
    "Spotify Listener";

  return (
    <header className="border-b border-border/80 bg-card/85 backdrop-blur-xl sticky top-0 z-50 transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
        {/* Brand & Logo */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-primary/15 flex items-center justify-center border border-primary/30 text-primary shrink-0 transition-transform active:scale-95">
            <AudioWaveform className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-mono font-bold tracking-tight text-sm sm:text-base md:text-lg truncate">
                spotify://analytics
              </span>
              <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary text-[9px] sm:text-[10px] uppercase font-mono px-1 sm:px-1.5 py-0 shrink-0">
                gruvbox
              </Badge>
            </div>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground hidden md:block font-mono truncate">
              Web API Listening Insights & Audio Engine
            </p>
          </div>
        </div>

        {/* Actions & User Profile */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="font-mono text-[11px] sm:text-xs border-border bg-card/60 hover:bg-muted/60 transition-colors h-7 sm:h-8 px-2 sm:px-2.5"
          >
            <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5 mr-1 sm:mr-1.5 text-accent" />
            <span className="hidden xs:inline">{isDemo ? "Live Auth" : "Demo Preview"}</span>
            <span className="xs:hidden">{isDemo ? "Live" : "Demo"}</span>
          </Button>

          {currentUser ? (
            <div className="flex items-center gap-2 pl-1.5 sm:pl-3 border-l border-border">
              <Avatar className="h-7 w-7 sm:h-8 sm:w-8 border border-border">
                <AvatarImage
                  src={
                    // @ts-ignore
                    currentUser?.images?.[0]?.url || currentUser?.image || ""
                  }
                  alt={displayName}
                />
                <AvatarFallback className="bg-muted text-muted-foreground font-mono text-[10px] sm:text-xs font-semibold">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="hidden lg:block text-left">
                <p className="text-xs font-semibold leading-tight truncate max-w-[110px] xl:max-w-[140px]">
                  {displayName}
                </p>
                <p className="text-[10px] font-mono text-muted-foreground capitalize">
                  {(currentUser as any)?.product || "Connected"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => signOut()}
                title="Sign out"
                className="text-muted-foreground hover:text-destructive h-7 w-7 sm:h-8 sm:w-8 rounded-md p-0 flex items-center justify-center"
              >
                <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              onClick={() => signIn("spotify")}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-[11px] sm:text-xs font-semibold h-7 sm:h-8 px-2.5 sm:px-3"
            >
              <LogIn className="h-3 w-3 sm:h-3.5 sm:w-3.5 mr-1 sm:mr-1.5" />
              Connect
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
