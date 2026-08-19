"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { History, ListMusic, Clock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useRecentlyPlayed, usePlaylists } from "@/lib/api-hooks";

function timeAgo(dateString: string) {
  const diff = Date.now() - new Date(dateString).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

interface HistoryAndPlaylistsProps {
  isDemo?: boolean;
}

export function HistoryAndPlaylists({ isDemo }: HistoryAndPlaylistsProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data: recent = [], isLoading: isLoadingRecent } = useRecentlyPlayed(isDemo);
  const { data: playlists = [], isLoading: isLoadingPlaylists } = usePlaylists(isDemo);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Recently Played */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-mono flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            <span>Recently Played</span>
            {isLoadingRecent && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
          </CardTitle>
          <CardDescription className="text-xs font-mono">
            Latest audio streams synced from Spotify
          </CardDescription>
        </CardHeader>

        <CardContent>
          {recent.length === 0 && !isLoadingRecent ? (
            <div className="text-center py-8 text-sm font-mono text-muted-foreground">
              No recently played tracks found.
            </div>
          ) : (
            <div className="space-y-3">
              {recent.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2 rounded-md bg-background/50 border border-border/80 hover:border-primary/40 transition-colors"
                >
                  <div className="h-10 w-10 rounded overflow-hidden shrink-0 border border-border bg-muted">
                    <img
                      src={item.track?.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300&auto=format&fit=crop&q=80"}
                      alt={item.track?.name}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h5 className="font-semibold text-xs truncate">
                      {item.track?.name}
                    </h5>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.track?.artists?.map((a) => a.name).join(", ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground shrink-0">
                    <Clock className="h-3 w-3" />
                    <span suppressHydrationWarning>
                      {mounted && item.played_at ? timeAgo(item.played_at) : "recently"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Playlists */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-mono flex items-center gap-2">
            <ListMusic className="h-5 w-5 text-accent" />
            <span>Playlists Overview</span>
            {isLoadingPlaylists && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
          </CardTitle>
          <CardDescription className="text-xs font-mono">
            Your created and saved playlists
          </CardDescription>
        </CardHeader>

        <CardContent>
          {playlists.length === 0 && !isLoadingPlaylists ? (
            <div className="text-center py-8 text-sm font-mono text-muted-foreground">
              No playlists found.
            </div>
          ) : (
            <div className="space-y-3">
              {playlists.map((playlist) => (
                <div
                  key={playlist.id}
                  className="flex items-center gap-3.5 p-2 rounded-md bg-background/50 border border-border/80 hover:border-accent/40 transition-colors"
                >
                  <div className="h-12 w-12 rounded overflow-hidden shrink-0 border border-border bg-muted">
                    <img
                      src={playlist.images?.[0]?.url || "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=300&auto=format&fit=crop&q=80"}
                      alt={playlist.name}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h5 className="font-semibold text-xs truncate">
                      {playlist.name}
                    </h5>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {playlist.tracks?.total} tracks
                    </p>
                  </div>

                  <Badge
                    variant="outline"
                    className={`text-[10px] font-mono ${
                      playlist.public
                        ? "border-primary/40 text-primary"
                        : "border-muted-foreground text-muted-foreground"
                    }`}
                  >
                    {playlist.public ? "Public" : "Private"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
