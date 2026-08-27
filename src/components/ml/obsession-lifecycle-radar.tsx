"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Flame, Sparkles, Loader2, Clock } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { TrackLifecycle } from "@/server/ml/obsession-lifecycle-service";
import { DateRangeFilter } from "@/shared/types";

interface ObsessionLifecycleRadarProps {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
  onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
}

export function ObsessionLifecycleRadar({ isDataInDatabase, dateRange, onSelectTrack }: ObsessionLifecycleRadarProps) {
  const { data, loading: isLoading } = useServerMLModel<TrackLifecycle[]>("obsession", isDataInDatabase, dateRange);
  const [filterStage, setFilterStage] = useState<string>("ALL");

  if (!isDataInDatabase) return null;

  const lifecycles = data || [];
  const filtered = lifecycles.filter((item) => {
    if (filterStage === "ALL") return true;
    return item.status === filterStage;
  });

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <Flame className="h-5 w-5 text-primary" />
              <span>Obsession Lifecycle & Burnout Predictor</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Backend ML Exponential Decay
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Half-life decay analysis modeling track hyper-fixation vs burnout.
            </CardDescription>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
            {["ALL", "SURGING", "PEAK", "DECAYING", "DORMANT_LEGEND", "EVERGREEN"].map((stage) => (
              <button
                key={stage}
                onClick={() => setFilterStage(stage)}
                className={`text-[10px] font-mono px-2.5 py-1 rounded-md transition-colors ${
                  filterStage === stage
                    ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary"
                    : "bg-black/30 text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent"
                }`}
              >
                {stage.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5">
        {isLoading && !data ? (
          <div className="h-48 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-xs font-mono text-muted-foreground">Calculating exponential decay models on backend...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((item, idx) => (
              <div
                key={item.trackName + item.artistName + idx}
                onClick={() => onSelectTrack?.({ name: item.trackName, artist: item.artistName, uri: item.uri })}
                className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-3 hover:border-primary/30 hover:bg-white/5 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h4 className="font-mono text-xs sm:text-sm font-bold text-foreground truncate">{item.trackName}</h4>
                    <p className="font-mono text-[10px] text-muted-foreground truncate">{item.artistName}</p>
                  </div>
                  <Badge
                    className={`font-mono text-[8px] font-bold px-2 py-0.5 shadow-sm ${
                      item.status === "SURGING"
                        ? "bg-[#b8bb26] text-black border border-[#b8bb26]"
                        : item.status === "PEAK"
                        ? "bg-[#fabd2f] text-black border border-[#fabd2f]"
                        : item.status === "DECAYING"
                        ? "bg-[#fb4934] text-white border border-[#fb4934]"
                        : "bg-[#83a598] text-black border border-[#83a598]"
                    }`}
                  >
                    {item.status.replace("_", " ")}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[9px] font-mono py-1.5 rounded bg-black/30 border border-white/5">
                  <div>
                    <span className="text-muted-foreground block text-[8px]">TOTAL</span>
                    <strong className="text-foreground">{item.totalPlays} plays</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[8px]">PEAK MO</span>
                    <strong className="text-foreground">{item.peakMonth}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[8px]">HALF-LIFE</span>
                    <strong className="text-foreground">{item.halfLifeDays}d</strong>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[9px] font-mono">
                    <span className="text-muted-foreground">Decay Momentum</span>
                    <span className="text-primary font-bold">{item.decayRate}%</span>
                  </div>
                  <div className="w-full bg-black/40 h-1 rounded-full overflow-hidden">
                    <div
                      className="bg-primary h-full rounded-full transition-all duration-300"
                      style={{ width: `${item.decayRate}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}



