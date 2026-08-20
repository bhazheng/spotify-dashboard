import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Disc3, Album, Loader2, X } from "lucide-react";
import { getArtistDeepDive } from "@/lib/vault-db";
import { motion, AnimatePresence } from "motion/react";
import { ObsessionChart } from "@/components/obsession-chart";

interface ArtistDeepDiveProps {
  artistName: string | null;
  isDataInDatabase: boolean;
  dateRange: { start: number; end: number } | null;
  onClose: () => void;
}

export function ArtistDeepDive({ artistName, isDataInDatabase, dateRange, onClose }: ArtistDeepDiveProps) {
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

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <AnimatePresence>
      {artistName && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 pt-[10vh]">
          {/* Backdrop */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
          />
          
          {/* Modal Content */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="w-full max-w-4xl max-h-[85vh] overflow-y-auto custom-scrollbar relative z-10 liquid-glass rounded-2xl shadow-2xl border border-white/10"
          >
            <div className="sticky top-0 z-20 flex items-start justify-between p-4 sm:p-6 border-b border-white/5 bg-[#282828]/95 backdrop-blur-md">
              <div>
                <h2 className="text-xl sm:text-2xl font-mono font-bold flex items-center gap-2 text-primary">
                  <Disc3 className="h-5 w-5" />
                  <span>{artistName}</span>
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground ml-1" />}
                </h2>
                <p className="text-[10px] sm:text-xs font-mono text-muted-foreground mt-1">
                  Comprehensive history and behavioral timeline analysis.
                </p>
              </div>
              <button 
                onClick={onClose}
                className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            
            <div className="p-4 sm:p-6 space-y-6 sm:space-y-8">
              {/* Obsession Chart moved inside the Modal */}
              <div className="w-full border border-white/5 rounded-xl bg-black/20 p-2">
                <ObsessionChart 
                  artistName={artistName} 
                  isDataInDatabase={isDataInDatabase} 
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
                {/* Top Tracks for this Artist */}
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h4 className="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
                      <Disc3 className="h-3.5 w-3.5 text-secondary" /> 
                      Most Played Tracks
                    </h4>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    {!isLoading && data?.topTracks.length === 0 && (
                      <p className="text-[10px] font-mono text-muted-foreground">No tracks found in this time range.</p>
                    )}
                    {data?.topTracks.map((track, idx) => (
                      <div key={track.uri} className="flex items-center justify-between p-2.5 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 transition-colors group">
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
                    <h4 className="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
                      <Album className="h-3.5 w-3.5 text-accent" /> 
                      Most Played Albums
                    </h4>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    {!isLoading && data?.topAlbums.length === 0 && (
                      <p className="text-[10px] font-mono text-muted-foreground">No albums found in this time range.</p>
                    )}
                    {data?.topAlbums.map((album, idx) => (
                      <div key={album.name} className="flex items-center justify-between p-2.5 rounded-lg bg-black/20 border border-white/5 hover:bg-white/5 transition-colors group">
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
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

