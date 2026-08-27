"use client";

import React, { useMemo, useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Disc3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter, AlbumSummary } from "@/shared/types";
import { useSession } from "next-auth/react";

interface TopAlbumsGalleryProps {
  dateRange?: DateRangeFilter | null;
  accessToken?: string;
  onSelectAlbum?: (album: { name: string; artist: string }) => void;
}

export function TopAlbumsGallery({
  dateRange,
  accessToken: propToken,
  onSelectAlbum,
}: TopAlbumsGalleryProps) {
  const { data: session } = useSession();
  const accessToken = propToken || (session as any)?.accessToken;
  const [showAll, setShowAll] = useState(false);
  const [albumImages, setAlbumImages] = useState<Record<string, string>>({});

  const { data: rawAlbums, loading } = useVaultMetric<AlbumSummary[]>("albums", dateRange);

  const allAlbums: AlbumSummary[] = useMemo(() => {
    return rawAlbums || [];
  }, [rawAlbums]);

  const displayedAlbums = showAll ? allAlbums : allAlbums.slice(0, 8);

  // Background non-blocking fetch to resolve album cover art for displayed items
  useEffect(() => {
    if (!accessToken || displayedAlbums.length === 0) return;
    let isMounted = true;

    displayedAlbums.slice(0, showAll ? 40 : 16).forEach((album) => {
      const key = `${album.name}:::${album.artist}`;
      if (!album.imageUrl && !albumImages[key]) {
        fetch(
          `/api/spotify/track-preview?track=${encodeURIComponent(album.topTrack || album.name)}&artist=${encodeURIComponent(album.artist)}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        )
          .then((r) => r.json())
          .then((data) => {
            if (isMounted && data?.albumImageUrl) {
              setAlbumImages((prev) => ({ ...prev, [key]: data.albumImageUrl }));
            }
          })
          .catch(() => {});
      }
    });

    return () => {
      isMounted = false;
    };
  }, [displayedAlbums, accessToken, albumImages, showAll]);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden [content-visibility:auto] [contain-intrinsic-size:240px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-primary flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-accent" /> Top Albums Vinyl Gallery
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Your most consumed full-length records and long-play releases.
            </CardDescription>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            <span className="text-[10px] font-mono text-muted-foreground bg-black/40 px-2 py-1 rounded border border-white/10 shrink-0">
              {showAll ? `All (${allAlbums.length})` : `Top 8 of ${allAlbums.length}`}
            </span>
            {allAlbums.length > 8 && (
              <Button
                size="sm"
                onClick={() => setShowAll(!showAll)}
                className={`h-7 px-3 text-[10px] font-mono font-bold shrink-0 transition-all ${
                  showAll
                    ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary hover:bg-primary/90"
                    : "bg-white/5 border border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/10"
                }`}
              >
                {showAll ? "Show Less" : `Show All (${allAlbums.length})`}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 p-4 sm:p-6 space-y-4">
        {loading ? (
          <div className="h-36 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Loading vinyl records from backend...
          </div>
        ) : displayedAlbums.length > 0 ? (
          <>
            {/* Scrollable Container with exact 2-row (8 albums) viewport height */}
            <div className={showAll ? "max-h-[580px] overflow-y-auto custom-scrollbar pr-2 pb-2" : ""}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 p-0.5">
                {displayedAlbums.map((album, idx) => {
                  const key = `${album.name}:::${album.artist}`;
                  const finalImg = album.imageUrl || albumImages[key];

                  return (
                    <div
                      key={album.name + "::" + album.artist + idx}
                      onClick={() => onSelectAlbum?.({ name: album.name, artist: album.artist })}
                      className="group relative rounded-xl p-2.5 bg-black/30 border border-white/5 hover:border-accent/40 hover:bg-white/5 transition-all duration-300 flex flex-col justify-between cursor-pointer shadow-sm hover:shadow-md"
                    >
                      <div className="space-y-2">
                        {/* Vinyl Cover Frame */}
                        <div className="aspect-square w-full rounded-lg overflow-hidden bg-black/50 border border-white/10 relative shadow-md flex items-center justify-center group-hover:shadow-[0_0_15px_rgba(254,128,25,0.2)] transition-shadow">
                          {finalImg ? (
                            <img
                              src={finalImg}
                              alt={album.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-muted-foreground/30">
                              <Disc3 className="h-8 w-8 text-accent/50 animate-spin-slow" />
                            </div>
                          )}
                          <span className="absolute top-1.5 left-1.5 bg-black/80 backdrop-blur-md px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-accent border border-white/10">
                            #{idx + 1}
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          <h5 className="font-mono text-xs font-bold text-foreground truncate leading-tight group-hover:text-accent transition-colors">
                            {album.name}
                          </h5>
                          <p className="font-mono text-[10px] text-muted-foreground truncate">
                            {album.artist}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-between text-[9px] font-mono text-muted-foreground">
                        <span>{(album.ms / 3600000).toFixed(1)}h</span>
                        <span className="font-bold text-foreground">{album.plays.toLocaleString()} plays</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Expand/Collapse Toggle Footer */}
            {allAlbums.length > 8 && (
              <div className="flex justify-center pt-2 border-t border-white/5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAll(!showAll)}
                  className="text-xs font-mono text-muted-foreground hover:text-accent"
                >
                  {showAll ? "▲ Collapse to Top 8" : `▼ Expand & Scroll All ${allAlbums.length} Albums`}
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="h-36 flex items-center justify-center text-xs font-mono text-muted-foreground">
            No album records found for this period.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
