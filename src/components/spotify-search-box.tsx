"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Music2, User, ExternalLink, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useSpotifySearch } from "@/lib/api-hooks";

interface SpotifySearchBoxProps {
  isDemo?: boolean;
}

export function SpotifySearchBox({ isDemo }: SpotifySearchBoxProps) {
  const [query, setQuery] = useState("");
  const { data, isLoading } = useSpotifySearch(query, isDemo);

  const tracks = data?.tracks?.items || [];
  const artists = data?.artists?.items || [];

  return (
    <Card className="border-border/80 bg-card shadow-sm">
      <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
              <Search className="h-4 w-4 text-accent" />
              <span>Spotify Catalog Discovery</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono">
              Live search via /v1/search
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
            /v1/search
          </Badge>
        </div>

        <div className="relative mt-1.5">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search tracks, artists, or albums..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8 bg-background/60 border-border/80 font-mono text-xs h-8 focus-visible:ring-accent"
          />
        </div>
      </CardHeader>

      {query.trim().length > 1 && (
        <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1 space-y-3">
          {/* Tracks Search Results */}
          {tracks.length > 0 && (
            <div>
              <h5 className="text-[10px] font-mono font-semibold text-muted-foreground uppercase mb-1.5 flex items-center gap-1.5">
                <Music2 className="h-3 w-3 text-secondary" /> Matching Tracks
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {tracks.slice(0, 4).map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-background/60 border border-border/80 hover:border-secondary/40 transition-colors"
                  >
                    <div className="h-9 w-9 rounded-md overflow-hidden shrink-0 border border-border bg-muted">
                      <img
                        src={(track as any).album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300"}
                        alt={track.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h6 className="text-xs font-semibold truncate leading-tight">{track.name}</h6>
                        <a
                          href={track.external_urls?.spotify || "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="text-muted-foreground hover:text-foreground shrink-0"
                        >
                          <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                        </a>
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                        {(track as any).artists?.map((a: any) => a.name).join(", ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Artists Search Results */}
          {artists.length > 0 && (
            <div>
              <h5 className="text-[10px] font-mono font-semibold text-muted-foreground uppercase mb-1.5 flex items-center gap-1.5">
                <User className="h-3 w-3 text-primary" /> Matching Artists
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {artists.slice(0, 4).map((artist) => (
                  <div
                    key={artist.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-background/60 border border-border/80 hover:border-primary/40 transition-colors"
                  >
                    <div className="h-9 w-9 rounded-full overflow-hidden shrink-0 border border-border bg-muted">
                      <img
                        src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                        alt={artist.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h6 className="text-xs font-semibold truncate leading-tight">{artist.name}</h6>
                        <a
                          href={artist.external_urls?.spotify || "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="text-muted-foreground hover:text-foreground shrink-0"
                        >
                          <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                        </a>
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                        {artist.genres?.[0] || "Artist"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tracks.length === 0 && artists.length === 0 && !isLoading && (
            <p className="text-xs font-mono text-center text-muted-foreground py-2">
              No results found for &ldquo;{query}&rdquo;
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}
