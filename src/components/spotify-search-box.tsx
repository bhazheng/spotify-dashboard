"use client";

import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Music2, User, ExternalLink, Loader2, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSpotifySearch } from "@/lib/api-hooks";
import { useAudioPreview } from "@/lib/audio-preview-context";

interface SpotifySearchBoxProps {
  isDemo?: boolean;
}

export function SpotifySearchBox({ isDemo }: SpotifySearchBoxProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { data, isLoading } = useSpotifySearch(query, isDemo);
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  const tracks = data?.tracks?.items || [];
  const artists = data?.artists?.items || [];

  // Global '/' keyboard shortcut to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "/" || (e.ctrlKey && e.key === "k") || (e.metaKey && e.key === "k")) &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
      if (e.key === "Escape" && document.activeElement === inputRef.current) {
        inputRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg">
      <CardHeader className="p-0 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Search className="h-4 w-4 text-accent" />
              <span>Spotify Catalog Discovery</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Live global catalog search query via /v1/search
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className="hidden sm:inline-flex border-white/10 bg-white/5 text-muted-foreground font-mono text-[9px] gap-1 px-1.5 py-0.5"
            >
              Press <kbd className="font-semibold text-foreground px-1 bg-white/10 rounded border border-white/15">/</kbd> to search
            </Badge>
            <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
              /v1/search
            </Badge>
          </div>
        </div>

        <div className="relative mt-2.5">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            ref={inputRef}
            placeholder="Search tracks, artists, or albums... (Press '/' to focus)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 pr-20 bg-white/5 border-white/10 font-mono text-xs h-9 rounded-xl focus-visible:ring-accent text-foreground"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
            <kbd className="hidden sm:inline-block text-[9px] font-mono bg-white/10 text-muted-foreground px-1.5 py-0.5 rounded border border-white/10">
              ESC
            </kbd>
          </div>
        </div>
      </CardHeader>

      {query.trim().length > 1 && (
        <CardContent className="p-0 pt-3 space-y-4 border-t border-white/10 mt-3">
          {/* Tracks Search Results */}
          {tracks.length > 0 && (
            <div>
              <h5 className="text-[10px] font-mono font-bold text-muted-foreground uppercase mb-2 flex items-center gap-1.5">
                <Music2 className="h-3 w-3 text-secondary" /> Matching Tracks
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {tracks.slice(0, 4).map((track) => {
                  const isThisPlaying = isPlaying && playingTrackId === track.id;
                  const previewUrl = (track as { preview_url?: string | null })?.preview_url || undefined;
                  const albumArt =
                    track.album?.images?.[0]?.url ||
                    "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300";

                  return (
                    <div
                      key={track.id}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all liquid-glass-row ${
                        isThisPlaying ? "bg-primary/10 border-primary/40" : "border-white/5 hover:border-white/20"
                      }`}
                    >
                      <div
                        className="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-muted cursor-pointer shadow-sm"
                        onClick={() => toggleTrack(track.id, previewUrl)}
                      >
                        <img src={albumArt} alt={track.name} className="h-full w-full object-cover" />
                        <div
                          className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                            isThisPlaying ? "opacity-100" : "opacity-0 hover:opacity-100"
                          }`}
                        >
                          {isThisPlaying ? (
                            <div className="flex items-end gap-0.5 h-3">
                              <span className="w-0.5 bg-primary animate-eq-1" />
                              <span className="w-0.5 bg-primary animate-eq-2" />
                            </div>
                          ) : (
                            <Play className="h-3 w-3 text-white fill-white ml-0.5" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h6
                            className="text-xs font-semibold font-mono truncate leading-tight cursor-pointer hover:text-primary transition-colors text-foreground"
                            onClick={() => toggleTrack(track.id, previewUrl)}
                          >
                            {track.name}
                          </h6>
                          <Tooltip>
                            <TooltipTrigger
                              className="text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                              onClick={() => window.open(track.external_urls?.spotify || "#", "_blank")}
                            >
                              <ExternalLink className="h-3 w-3" />
                            </TooltipTrigger>
                            <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                              Open in Spotify
                            </TooltipContent>
                          </Tooltip>
                        </div>
                        <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                          {track.artists?.map((a) => a.name).join(", ")}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Artists Search Results */}
          {artists.length > 0 && (
            <div>
              <h5 className="text-[10px] font-mono font-bold text-muted-foreground uppercase mb-2 flex items-center gap-1.5">
                <User className="h-3 w-3 text-primary" /> Matching Artists
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {artists.slice(0, 4).map((artist) => (
                  <div
                    key={artist.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl border border-white/5 bg-white/5 hover:border-primary/40 transition-colors liquid-glass-row"
                  >
                    <div className="h-10 w-10 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-muted">
                      <img
                        src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                        alt={artist.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h6
                          className="text-xs font-semibold font-mono truncate leading-tight cursor-pointer hover:text-primary transition-colors text-foreground"
                          onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}
                        >
                          {artist.name}
                        </h6>
                        <Tooltip>
                          <TooltipTrigger
                            className="text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                            onClick={() => window.open(artist.external_urls?.spotify || "#", "_blank")}
                          >
                            <ExternalLink className="h-3 w-3" />
                          </TooltipTrigger>
                          <TooltipContent className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
                            Open Artist on Spotify
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate font-mono mt-0.5 capitalize">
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
