"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Flame, Sparkles, ExternalLink, Disc, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useFeaturedPlaylists, useNewReleases } from "@/lib/api-hooks";

interface DiscoverSectionProps {
  isDemo?: boolean;
}

export function DiscoverSection({ isDemo }: DiscoverSectionProps) {
  const { data: featured, isLoading: loadingFeatured } = useFeaturedPlaylists(isDemo);
  const { data: newReleases, isLoading: loadingReleases } = useNewReleases(isDemo);

  const featuredPlaylists = featured?.playlists?.items || [];
  const albums = newReleases?.albums?.items || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. New Album Releases (/v1/browse/new-releases) */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-mono flex items-center gap-2">
                <Flame className="h-5 w-5 text-destructive" />
                <span>New Album Drops</span>
                {loadingReleases && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
              </CardTitle>
              <CardDescription className="text-xs font-mono">
                Latest album and EP releases across global catalog
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-destructive/40 text-destructive font-mono text-[10px]">
              /v1/browse/new-releases
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {albums.slice(0, 4).map((album: any, idx: number) => (
              <div
                key={album.id || idx}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-border/80 hover:border-destructive/40 transition-colors group"
              >
                <div className="h-12 w-12 rounded overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={album.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                    alt={album.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h5 className="font-semibold text-xs truncate group-hover:text-destructive transition-colors">
                      {album.name}
                    </h5>
                    <a
                      href={album.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate font-mono">
                    {album.artists?.map((a: any) => a.name).join(", ")}
                  </p>
                  <p className="text-[9px] text-muted-foreground/80 font-mono mt-0.5">
                    {album.release_date ? `Released ${album.release_date}` : "New Release"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2. Featured Playlists (/v1/browse/featured-playlists) */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-mono flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-accent" />
                <span>Featured Playlists</span>
                {loadingFeatured && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-2" />}
              </CardTitle>
              <CardDescription className="text-xs font-mono">
                {featured?.message || "Curated editorial selections from Spotify"}
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-accent/40 text-accent font-mono text-[10px]">
              /v1/browse/featured-playlists
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featuredPlaylists.slice(0, 4).map((pl: any, idx: number) => (
              <div
                key={pl.id || idx}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-background/50 border border-border/80 hover:border-accent/40 transition-colors group"
              >
                <div className="h-12 w-12 rounded overflow-hidden shrink-0 border border-border bg-muted">
                  <img
                    src={pl.images?.[0]?.url || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300"}
                    alt={pl.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h5 className="font-semibold text-xs truncate group-hover:text-accent transition-colors">
                      {pl.name}
                    </h5>
                    <a
                      href={pl.external_urls?.spotify || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate font-mono">
                    {pl.tracks?.total ? `${pl.tracks.total} tracks` : "Curated Playlist"}
                  </p>
                  <p className="text-[9px] text-muted-foreground/80 font-mono mt-0.5 truncate">
                    By {pl.owner?.display_name || "Spotify"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
