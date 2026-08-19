"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Heart, UserCheck, ExternalLink, Clock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useSavedTracks, useFollowedArtists } from "@/lib/api-hooks";

interface LibraryAndSavedProps {
  isDemo?: boolean;
}

function formatDuration(ms: number) {
  const min = Math.floor(ms / 60000);
  const sec = ((ms % 60000) / 1000).toFixed(0);
  return `${min}:${Number(sec) < 10 ? "0" : ""}${sec}`;
}

export function LibraryAndSaved({ isDemo }: LibraryAndSavedProps) {
  const { data: savedTracksData, isLoading: loadingSaved } = useSavedTracks(isDemo);
  const { data: followedArtistsData, isLoading: loadingArtists } = useFollowedArtists(isDemo);

  const savedTracks = savedTracksData?.items || [];
  const followedArtists = followedArtistsData?.artists?.items || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Liked / Saved Songs */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-mono flex items-center gap-2">
                <Heart className="h-5 w-5 text-destructive fill-destructive" />
                <span>Liked Songs Collection</span>
                {loadingSaved && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
              </CardTitle>
              <CardDescription className="text-xs font-mono">
                {savedTracksData?.total ? `${savedTracksData.total} songs in library` : "Your saved library tracks"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 text-destructive font-mono text-[10px]">
              /v1/me/tracks
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          {savedTracks.length === 0 && !loadingSaved ? (
            <div className="text-center py-8 text-sm font-mono text-muted-foreground">
              No saved tracks found in your library.
            </div>
          ) : (
            <div className="space-y-2.5">
              {savedTracks.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-border/80 hover:border-destructive/40 transition-colors group"
                >
                  <div className="h-11 w-11 rounded overflow-hidden shrink-0 border border-border bg-muted">
                    <img
                      src={item.track?.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300"}
                      alt={item.track?.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-xs truncate group-hover:text-destructive transition-colors">
                        {item.track?.name}
                      </h4>
                      <a
                        href={item.track?.external_urls?.spotify || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.track?.artists?.map((a) => a.name).join(", ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground shrink-0">
                    <Clock className="h-3 w-3" />
                    <span>{formatDuration(item.track?.duration_ms || 0)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Followed Artists */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-mono flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-primary" />
                <span>Followed Artists</span>
                {loadingArtists && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
              </CardTitle>
              <CardDescription className="text-xs font-mono">
                {followedArtistsData?.artists?.total ? `${followedArtistsData.artists.total} artists followed` : "Artists you follow on Spotify"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-primary/40 text-primary font-mono text-[10px]">
              /v1/me/following
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          {followedArtists.length === 0 && !loadingArtists ? (
            <div className="text-center py-8 text-sm font-mono text-muted-foreground">
              No followed artists found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {followedArtists.map((artist) => (
                <div
                  key={artist.id}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-border/80 hover:border-primary/40 transition-colors group"
                >
                  <div className="h-12 w-12 rounded-full overflow-hidden shrink-0 border border-border bg-muted">
                    <img
                      src={artist.images?.[0]?.url || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300"}
                      alt={artist.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="font-semibold text-xs truncate group-hover:text-primary transition-colors">
                        {artist.name}
                      </h4>
                      <a
                        href={artist.external_urls?.spotify || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="text-[10px] font-mono text-muted-foreground capitalize truncate">
                      {artist.genres?.[0] || "Artist"}
                    </p>
                    <p className="text-[10px] font-mono text-muted-foreground/80">
                      {(artist.followers?.total || 0).toLocaleString()} followers
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
