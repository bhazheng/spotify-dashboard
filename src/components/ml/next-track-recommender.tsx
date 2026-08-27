"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Compass, Sparkles, Loader2, ArrowRight, Disc3 } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { MarkovModelSummary, MarkovRecommendation } from "@/server/ml/markov-service";

interface MarkovData {
  summary: MarkovModelSummary;
  recommendation?: MarkovRecommendation;
  topTrackList: string[];
}

const ART_GRADIENTS = [
  "from-amber-500/30 to-orange-600/30 text-amber-300",
  "from-emerald-500/30 to-teal-600/30 text-emerald-300",
  "from-blue-500/30 to-indigo-600/30 text-blue-300",
  "from-purple-500/30 to-pink-600/30 text-purple-300",
  "from-rose-500/30 to-red-600/30 text-rose-300",
  "from-lime-500/30 to-green-600/30 text-lime-300",
];

function getGradient(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return ART_GRADIENTS[Math.abs(hash) % ART_GRADIENTS.length];
}

export function NextTrackRecommender({ isDataInDatabase, dateRange }: { isDataInDatabase: boolean; dateRange?: any }) {
  const [selectedSeed, setSelectedSeed] = useState<string>("");

  const { data, loading: isLoading } = useServerMLModel<MarkovData>(
    "markov",
    isDataInDatabase,
    dateRange,
    selectedSeed ? { seedTrack: selectedSeed } : undefined
  );

  const summary = data?.summary;
  const recommendation = data?.recommendation;
  const topTrackList = data?.topTrackList || [];

  const handleSelectTrack = (track: string) => {
    setSelectedSeed(track);
  };

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <Compass className="h-5 w-5 text-primary" />
              <span>Next-Track Markov Recommender</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Bayesian Transfer Fine-Tuned
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Computes transition probabilities from session stream sequences with adaptive global prior fine-tuning.
            </CardDescription>
          </div>

          {summary && (
            <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground flex-wrap">
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                {summary.tuningStatus}
              </Badge>
              <span className="bg-black/30 px-2.5 py-1 rounded border border-white/5">
                Density: <strong className="text-foreground">{summary.matrixDensity}%</strong>
              </span>
              <span className="bg-black/30 px-2.5 py-1 rounded border border-white/5">
                Transitions: <strong className="text-foreground">{summary.totalTransitions.toLocaleString()}</strong>
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isLoading && !data ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Building Markov sequence transition matrix on backend...</p>
          </div>
        ) : (
          <>
            {/* Seed Selector */}
            <div>
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">
                Select Starting Seed Track:
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-1">
                {topTrackList.slice(0, 20).map((tr) => {
                  const isSelected = selectedSeed === tr;
                  return (
                    <button
                      key={tr}
                      onClick={() => handleSelectTrack(tr)}
                      className={`text-[10px] sm:text-xs font-mono px-2.5 py-1 rounded-md transition-all border ${
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm shadow-primary/25"
                          : "bg-black/30 text-muted-foreground border-white/5 hover:bg-white/5 hover:text-foreground"
                      }`}
                    >
                      {tr.replace(":::", " - ")}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Current Seed & Predictions View */}
            <div className="bg-black/20 border border-white/5 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/5 pb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-black/40 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative shadow-sm">
                    {recommendation?.seedAlbumImageUrl ? (
                      <img
                        src={recommendation.seedAlbumImageUrl}
                        alt="Seed"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-primary/30 to-amber-600/30 flex items-center justify-center text-primary">
                        <Disc3 className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-muted-foreground uppercase">Current Seed Track</span>
                    <h3 className="text-sm sm:text-base font-mono font-bold text-foreground">
                      {recommendation?.seedTrack || selectedSeed.replace(":::", " - ") || "Select a track"}
                    </h3>
                  </div>
                </div>

                <span className="text-[10px] font-mono text-primary flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> Statistical Transition Probability
                </span>
              </div>

              {!recommendation || recommendation.predictions.length === 0 ? (
                <p className="text-xs font-mono text-muted-foreground py-4 text-center">
                  No subsequent transitions recorded for this seed track yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {recommendation.predictions.map((pred: any, idx: number) => {
                    const gradient = getGradient(pred.track + pred.artist);

                    return (
                      <div
                        key={pred.track + idx}
                        onClick={() => handleSelectTrack(`${pred.track}:::${pred.artist}`)}
                        className="group bg-white/5 hover:bg-primary/10 border border-white/5 hover:border-primary/30 rounded-xl p-3 cursor-pointer transition-all flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          {/* Dynamic Track Cover or Color Vinyl Gradient */}
                          <div className="h-10 w-10 rounded-lg bg-black/40 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative shadow-sm">
                            {pred.albumImageUrl ? (
                              <img
                                src={pred.albumImageUrl}
                                alt={pred.track}
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div className={`h-full w-full bg-gradient-to-br ${gradient} flex items-center justify-center`}>
                                <Disc3 className="h-5 w-5 opacity-75" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1">
                              <h4 className="font-mono text-xs font-bold text-foreground truncate group-hover:text-primary transition-colors">
                                {pred.track}
                              </h4>
                              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary font-mono text-[8px] px-1.5 py-0.5 shrink-0">
                                {pred.probability}%
                              </Badge>
                            </div>
                            <p className="font-mono text-[10px] text-muted-foreground truncate mt-0.5">{pred.artist}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[9px] font-mono text-muted-foreground border-t border-white/5 pt-2">
                          <span>
                            Sequence: <strong className="text-foreground">{pred.count}x</strong>
                          </span>
                          <div className="flex items-center gap-1 text-primary group-hover:translate-x-0.5 transition-transform">
                            <span>Transition</span>
                            <ArrowRight className="h-2.5 w-2.5" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
