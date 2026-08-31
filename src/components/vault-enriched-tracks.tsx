import React, { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Play, Sparkles, Loader2, ExternalLink } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useAudioPreview } from "@/lib/audio-preview-context";

interface VaultEnrichedTracksProps {
  topTracks: Array<{ name: string; artist: string; plays: number; uri?: string }>;
}

export function VaultEnrichedTracks({ topTracks }: VaultEnrichedTracksProps) {
  const { data: session } = useSession();
  const [enrichedData, setEnrichedData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { playingTrackId, isPlaying, toggleTrack } = useAudioPreview();

  useEffect(() => {
    if (!session?.accessToken || !topTracks || topTracks.length === 0) return;

    let isMounted = true;

    const fetchEnrichedData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        // 1. Get Top 10 tracks that have a valid Spotify URI
        const top10 = (topTracks || [])
          .filter(t => t.uri && t.uri.startsWith("spotify:track:"))
          .slice(0, 10);

        if (top10.length === 0) {
          throw new Error("No valid Spotify URIs found in top tracks.");
        }

        // 2. Extract just the IDs
        const ids = top10.map(t => t.uri!.replace("spotify:track:", "")).join(",");

        // 3. Fetch from Spotify /v1/tracks?ids=...
        const res = await fetch(`https://api.spotify.com/v1/tracks?ids=${ids}`, {
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
        });

        if (!res.ok) {
          throw new Error("Failed to fetch enriched data from Spotify API");
        }

        const data = await res.json();
        
        // 4. Merge API data with our Vault plays data
        if (isMounted && data.tracks) {
          const merged = data.tracks.map((apiTrack: any, index: number) => {
            // Find the original vault data for this track
            const vaultData = top10.find(t => t.uri === apiTrack?.uri);
            return {
              ...apiTrack,
              vaultPlays: vaultData?.plays || 0
            };
          }).filter(Boolean); // Remove nulls if a track couldn't be resolved

          setEnrichedData(merged);
        }
      } catch (err: any) {
        if (isMounted) {
          console.error("Enrichment Error:", err);
          setError(err.message || "Failed to enrich data");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchEnrichedData();

    return () => {
      isMounted = false;
    };
  }, [session, topTracks]);

  // If not logged in, we can't enrich
  if (!session?.user) {
    return (
      <Card className="liquid-glass border-none overflow-hidden mt-6">
        <CardContent className="p-8 text-center flex flex-col items-center justify-center gap-2">
          <Sparkles className="h-6 w-6 text-muted-foreground opacity-50 mb-2" />
          <p className="text-xs font-mono text-muted-foreground">
            Login with Spotify to enrich your Top 10 Lifetime Tracks with album art and audio previews.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="liquid-glass border-none overflow-hidden mt-6">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-[#fabd2f]">
              <Sparkles className="h-4 w-4" />
              <span>Enriched Lifetime Top 10</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[10px] sm:text-[11px] font-mono mt-1">
              Live data merged from Spotify API: Album Art, Previews, & Live Links.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="p-0">
        <AnimatePresence mode="wait">
          {error ? (
            <div className="p-6 text-center text-[10px] font-mono text-destructive">{error}</div>
          ) : (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col"
            >
              {enrichedData.map((track, idx) => {
                const isThisPlaying = isPlaying && playingTrackId === track.id;

                return (
                  <div
                    key={track.id || idx}
                    className={`flex items-center gap-3 py-3 px-3 sm:px-5 border-b border-white/5 liquid-glass-row group transition-colors ${
                      isThisPlaying ? "bg-[#fabd2f]/10" : ""
                    }`}
                  >
                    <div className="w-4 text-center font-mono text-[10px] sm:text-xs text-muted-foreground group-hover:text-[#fabd2f] shrink-0 font-bold hidden xs:block">
                      {idx + 1}
                    </div>

                    <div 
                      className="h-10 w-10 sm:h-12 sm:w-12 overflow-hidden shrink-0 relative rounded-sm cursor-pointer shadow-md group-hover:shadow-lg transition-all"
                      onClick={() => toggleTrack(track.id, track.preview_url)}
                    >
                      <img
                        src={track.album?.images?.[0]?.url || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300"}
                        alt={track.name}
                        className={`h-full w-full object-cover transition-all duration-500 ${isThisPlaying ? "scale-105" : "grayscale-[20%] group-hover:grayscale-0 group-hover:scale-105"}`}
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="h-5 w-5 text-white fill-white" />
                      </div>
                      <div className="absolute inset-0 border border-white/10 pointer-events-none rounded-sm"></div>
                    </div>

                    <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
                      <div className="flex flex-col min-w-0">
                        <h4 
                          className={`font-mono text-xs sm:text-sm font-bold truncate transition-colors cursor-pointer ${isThisPlaying ? "text-[#fabd2f]" : "text-foreground group-hover:text-[#fabd2f]"}`}
                          onClick={() => toggleTrack(track.id, track.preview_url)}
                        >
                          {track.name}
                        </h4>
                        <p className="text-[9px] sm:text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                          {track.artists?.map((a: any) => a.name).join(", ")}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right flex flex-col items-end">
                          <span className="text-[10px] sm:text-xs font-bold font-mono text-foreground">
                            {track.vaultPlays.toLocaleString()}
                          </span>
                          <span className="text-[8px] sm:text-[9px] font-mono text-muted-foreground uppercase">
                            Lifetime Plays
                          </span>
                        </div>
                        <a 
                          href={track.external_urls?.spotify} 
                          target="_blank" 
                          rel="noreferrer"
                          className="h-8 w-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-muted-foreground hover:text-white transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
