import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Disc3, Album, Loader2 } from "lucide-react";
import { getArtistDeepDive } from "@/lib/vault-db";

interface ArtistDeepDiveProps {
  artistName: string;
  isDataInDatabase: boolean;
  dateRange: { start: number; end: number } | null;
}

export function ArtistDeepDive({ artistName, isDataInDatabase, dateRange }: ArtistDeepDiveProps) {
  const [data, setData] = useState<{ topTracks: any[], topAlbums: any[] } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isDataInDatabase || !artistName) return;

    let isMounted = true;

    const fetchDeepDive = async () => {
      setIsLoading(true);
      try {
        const result = await getArtistDeepDive(
          artistName, 
          dateRange?.start, 
          dateRange?.end
        );
        if (isMounted) setData(result);
      } catch (err) {
        console.error("Failed to fetch artist deep dive:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchDeepDive();

    return () => {
      isMounted = false;
    };
  }, [artistName, isDataInDatabase, dateRange]);

  if (!artistName) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden mt-6">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
              <Disc3 className="h-4 w-4" />
              <span>Artist Deep Dive: {artistName}</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[10px] sm:text-[11px] font-mono mt-1">
              Top tracks and albums for {artistName} in the selected time window.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Top Tracks for this Artist */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h4 className="text-xs font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
              <Disc3 className="h-3 w-3 text-secondary" /> 
              Most Played Tracks
            </h4>
          </div>
          
          <div className="flex flex-col gap-2">
            {!isLoading && data?.topTracks.length === 0 && (
              <p className="text-[10px] font-mono text-muted-foreground">No tracks found in this time range.</p>
            )}
            {data?.topTracks.map((track, idx) => (
              <div key={track.uri} className="flex items-center justify-between p-2 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 transition-colors group">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[10px] font-mono text-muted-foreground w-4 text-right shrink-0">{idx + 1}</span>
                  <span className="text-[11px] sm:text-xs font-mono font-bold text-foreground truncate group-hover:text-secondary transition-colors">
                    {track.name}
                  </span>
                </div>
                <div className="flex flex-col items-end shrink-0 pl-2">
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold text-secondary">
                    {track.plays} plays
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground">
                    {Math.round(track.ms / 60000)} mins
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Albums for this Artist */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h4 className="text-xs font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
              <Album className="h-3 w-3 text-accent" /> 
              Most Played Albums
            </h4>
          </div>
          
          <div className="flex flex-col gap-2">
            {!isLoading && data?.topAlbums.length === 0 && (
              <p className="text-[10px] font-mono text-muted-foreground">No albums found in this time range.</p>
            )}
            {data?.topAlbums.map((album, idx) => (
              <div key={album.name} className="flex items-center justify-between p-2 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 transition-colors group">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[10px] font-mono text-muted-foreground w-4 text-right shrink-0">{idx + 1}</span>
                  <span className="text-[11px] sm:text-xs font-mono font-bold text-foreground truncate group-hover:text-accent transition-colors">
                    {album.name}
                  </span>
                </div>
                <div className="flex flex-col items-end shrink-0 pl-2">
                  <span className="text-[10px] sm:text-[11px] font-mono font-bold text-accent">
                    {album.plays} plays
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground">
                    {Math.round(album.ms / 60000)} mins
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
