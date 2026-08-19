"use client";

import React from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LogIn, LogOut, Sparkles, Terminal, AudioWaveform } from "lucide-react";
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
    <header className="border-b border-border/80 bg-card/75 backdrop-blur-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand & Logo */}
        <div className="flex items-center gap-3.5">
          <div className="h-9 w-9 rounded-lg bg-primary/15 flex items-center justify-center border border-primary/30 text-primary shrink-0 transition-transform hover:scale-105">
            <AudioWaveform className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold tracking-tight text-base sm:text-lg">
                spotify://analytics
              </span>
              <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary text-[10px] uppercase font-mono px-1.5 py-0">
                gruvbox
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground hidden sm:block font-mono">
              Web API Listening Insights & Audio Engine
            </p>
          </div>
        </div>

        {/* Actions & User Profile */}
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onToggleDemo}
            className="font-mono text-xs border-border bg-card/60 hover:bg-muted/60 transition-colors h-8 px-2.5"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5 text-accent" />
            {isDemo ? "Live Auth Mode" : "Demo Preview"}
          </Button>

          {currentUser ? (
            <div className="flex items-center gap-2.5 pl-3 border-l border-border">
              <Avatar className="h-8 w-8 border border-border">
                <AvatarImage
                  src={
                    // @ts-ignore
                    currentUser?.images?.[0]?.url || currentUser?.image || ""
                  }
                  alt={displayName}
                />
                <AvatarFallback className="bg-muted text-muted-foreground font-mono text-xs font-semibold">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="hidden md:block text-left">
                <p className="text-xs font-semibold leading-tight truncate max-w-[130px]">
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
                className="text-muted-foreground hover:text-destructive h-8 w-8 rounded-md"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              onClick={() => signIn("spotify")}
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-semibold h-8 px-3"
            >
              <LogIn className="h-3.5 w-3.5 mr-1.5" />
              Connect
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
