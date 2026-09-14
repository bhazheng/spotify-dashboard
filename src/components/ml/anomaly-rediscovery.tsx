"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, Loader2, Sparkles, AlertCircle, Disc3, ExternalLink, Flame, CheckCircle2 } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { Artifact } from "@/server/ml/anomaly-rediscovery-service";
import { DateRangeFilter } from "@/shared/types";
import { honoClient } from "@/lib/hono-client";
export function AnomalyRediscoveryEngine({
  isDataInDatabase,
  dateRange,
  onSelectTrack,
}: {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
  onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
}) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);

  const { data, loading: isProcessing } = useServerMLModel<Artifact[]>(
    "anomaly",
    isDataInDatabase,
    dateRange
  );

  const handleExportPlaylist = async (items: Artifact[]) => {
    const uris = items.map((t) => t.uri).filter((u): u is string => typeof u === "string" && u.length > 0);
    if (uris.length === 0) return;
    setIsExporting(true);
    try {
      const res = await honoClient.api.spotify.playlists.$post({
        json: {
          name: "Buried Treasures & Forgotten Loops [Spotify Vault]",
          description: "High-obsession anthems you once looped heavily but abruptly abandoned • Excavated by Spotify Audio Vault OS",
          trackUris: uris,
        },
      });
      if (res.ok) {
        const resData = (await res.json()) as { url?: string };
        if (resData?.url) {
          setExportedUrl(resData.url);
        }
      }
    } catch (e) {
      console.error("[AnomalyRediscovery] Export playlist error:", e);
    } finally {
      setIsExporting(false);
    }
  };
  if (!isDataInDatabase) return null;

  const artifacts = data || [];

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden group">
      <CardHeader className="pb-3 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono text-secondary flex items-center gap-2">
              <Search className="h-5 w-5 text-secondary" />
              <span>Anomaly Rediscovery Engine</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Backend Outlier Isolation
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Excavating high-obsession tracks you once heavily looped but abruptly abandoned.
            </CardDescription>
          </div>

          {artifacts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary font-mono text-xs px-2.5 py-1">
                <Sparkles className="h-3 w-3 mr-1" /> {artifacts.length} Abandoned Gems Detected
              </Badge>

              {exportedUrl ? (
                <a
                  href={exportedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-mono font-bold hover:bg-emerald-500/30 transition-colors"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Saved! Open</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <Button
                  size="sm"
                  disabled={isExporting}
                  onClick={() => handleExportPlaylist(artifacts)}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-mono text-xs font-bold px-3 py-1 h-7 rounded-md shadow-sm border border-primary flex items-center gap-1.5"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <Disc3 className="h-3.5 w-3.5" />
                      <span>Save as Playlist</span>
                    </>
                  )}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6">
        {isProcessing && !data ? (
          <div className="h-[240px] flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-7 w-7 text-secondary animate-spin" />
            <span className="text-xs font-mono text-muted-foreground animate-pulse">
              Running Isolation anomaly detection algorithms on backend...
            </span>
          </div>
        ) : artifacts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[500px] overflow-y-auto custom-scrollbar pr-1">
            {artifacts.map((art, idx) => {
              const spotifyId = art.uri ? art.uri.replace("spotify:track:", "") : "";

              return (
                <div
                  key={art.trackName + art.artistName + idx}
                  onClick={() => onSelectTrack?.({ name: art.trackName, artist: art.artistName, uri: art.uri })}
                  className="p-3.5 rounded-xl bg-black/25 border border-white/5 hover:border-secondary/40 hover:bg-white/5 transition-all duration-300 flex flex-col justify-between gap-3 group relative overflow-hidden cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Album Art Frame */}
                    <div className="h-12 w-12 rounded-lg bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative shadow-sm">
                      {art.albumImageUrl ? (
                        <img
                          src={art.albumImageUrl}
                          alt={art.trackName}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <Disc3 className="h-6 w-6 text-secondary/40" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1">
                        <h5 className="font-mono text-xs sm:text-sm font-bold text-foreground truncate group-hover:text-secondary transition-colors">
                          {art.trackName}
                        </h5>
                        <Badge
                          className={`text-[8px] font-mono font-bold shrink-0 px-2 py-0.5 shadow-sm ${
                            art.status === "COLD_TURKEY"
                              ? "bg-[#fb4934] text-white border border-[#fb4934] shadow-rose-950/40"
                              : art.status === "BURIED_TREASURE"
                              ? "bg-[#fabd2f] text-black border border-[#fabd2f] shadow-amber-950/40"
                              : art.status === "SUDDEN_DROP"
                              ? "bg-[#fe8019] text-white border border-[#fe8019]"
                              : "bg-[#83a598] text-black border border-[#83a598]"
                          }`}
                        >
                          {(art.status || "BURIED_TREASURE").replace("_", " ")}
                        </Badge>
                      </div>
                      <p className="font-mono text-[10px] text-muted-foreground truncate mt-0.5">
                        {art.artistName}
                      </p>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-2 gap-2 text-[9px] font-mono p-2 rounded-lg bg-black/30 border border-white/5">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Flame className="h-3 w-3 text-amber-400 shrink-0" />
                      <span>
                        Peak ({art.peakPeriod}): <strong className="text-foreground">{art.peakPlays}x</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <AlertCircle className="h-3 w-3 text-rose-400 shrink-0" />
                      <span>
                        Recent: <strong className="text-rose-400">{art.recentPlays}x</strong>
                      </span>
                    </div>
                  </div>

                  {/* Dropoff Progress Bar & Action */}
                  <div className="space-y-2 pt-1">
                    <div className="flex justify-between text-[9px] font-mono">
                      <span className="text-muted-foreground">Dropoff Rate</span>
                      <span className="text-secondary font-bold">{art.dropoffPct}% Abandoned</span>
                    </div>
                    <div className="w-full bg-black/40 h-1 rounded-full overflow-hidden">
                      <div
                        className="bg-secondary h-full rounded-full transition-all duration-300"
                        style={{ width: `${art.dropoffPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[9px] font-mono text-muted-foreground">
                        {art.totalPlays} total plays ({art.totalHours}h)
                      </span>
                      {spotifyId ? (
                        <a
                          href={`https://open.spotify.com/track/${spotifyId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[9px] font-mono px-2.5 py-1 rounded hover:bg-primary/90 transition-all"
                        >
                          <span>Rediscover</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-[220px] flex flex-col items-center justify-center gap-2 p-6 text-center">
            <Search className="h-8 w-8 text-muted-foreground/30 mb-2" />
            <p className="text-xs font-mono font-bold text-muted-foreground">No buried artifacts found.</p>
            <p className="text-[10px] font-mono text-muted-foreground/60 max-w-sm">
              You maintain a remarkably consistent relationship with your top tracks in this period.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}


