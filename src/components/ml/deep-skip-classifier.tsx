"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FastForward, Loader2 } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { useServerMLModel } from "@/lib/use-server-ml";
import { SkipInsights } from "@/server/ml/skip-classifier-service";

const AVATAR_GRADIENTS = [
  "from-amber-500/40 to-orange-600/40 text-amber-200",
  "from-emerald-500/40 to-teal-600/40 text-emerald-200",
  "from-blue-500/40 to-indigo-600/40 text-blue-200",
  "from-purple-500/40 to-pink-600/40 text-purple-200",
  "from-rose-500/40 to-red-600/40 text-rose-200",
  "from-lime-500/40 to-green-600/40 text-lime-200",
];

function getArtistGradient(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export function DeepSkipClassifier({
  isDataInDatabase,
  dateRange,
  onSelectArtist,
}: {
  isDataInDatabase: boolean;
  dateRange?: any;
  onSelectArtist?: (artistName: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<"skipped" | "completed" | "time">("skipped");

  const { data, loading: isLoading } = useServerMLModel<SkipInsights>(
    "skip",
    isDataInDatabase,
    dateRange
  );

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <FastForward className="h-5 w-5 text-primary" />
              <span>Deep Skip &amp; Completion Classifier</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Supervised Multi-Class
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Classifies listen-through loyalty, high-friction skips, and time-of-day fatigue patterns.
            </CardDescription>
          </div>

          {data && (
            <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground flex-wrap">
              <span className="bg-black/30 px-2.5 py-1 rounded border border-white/5">
                Evaluated: <strong className="text-foreground">{data.totalAnalyzed.toLocaleString()} plays</strong>
              </span>
              <Badge className="bg-[#b8bb26] text-black font-bold border border-[#b8bb26] text-[9px] font-mono">
                {Math.round(100 - data.overallSkipRate)}% Loyal Completion
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isLoading || !data ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Running supervised skip classifier on server...</p>
          </div>
        ) : (
          <>
            {/* Top Cards: Actionable Auto-Recommendations */}
            <div>
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-3">
                Actionable Fatigue &amp; Skip Warnings:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {data.fatigueRecommendations.slice(0, 3).map((rec: any) => (
                  <div
                    key={rec.artist}
                    className="p-3.5 rounded-xl bg-black/25 border border-white/5 space-y-2 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-foreground truncate max-w-[150px]">
                        {rec.artist}
                      </span>
                      <Badge
                        className={`text-[8px] font-mono font-bold px-2 py-0.5 shadow-sm ${
                          rec.riskLevel === "HIGH"
                            ? "bg-[#fb4934] text-white border border-[#fb4934]"
                            : "bg-[#fabd2f] text-black border border-[#fabd2f]"
                        }`}
                      >
                        {rec.riskLevel} FATIGUE
                      </Badge>
                    </div>
                    <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                      {rec.advice}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Selector Buttons */}
            <div className="flex items-center gap-2 border-b border-white/5 pb-3">
              <button
                onClick={() => setActiveTab("skipped")}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                  activeTab === "skipped"
                    ? "bg-[#fb4934] text-white font-bold border border-[#fb4934]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Top Skipped Artists
              </button>
              <button
                onClick={() => setActiveTab("completed")}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                  activeTab === "completed"
                    ? "bg-[#b8bb26] text-black font-bold border border-[#b8bb26]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Zero-Skip Loyalty Artists
              </button>
              <button
                onClick={() => setActiveTab("time")}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                  activeTab === "time"
                    ? "bg-primary text-primary-foreground font-bold border border-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Time of Day Risk
              </button>
            </div>

            {/* Tab Views */}
            {activeTab === "skipped" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.topSkippedArtists.map((art: any, idx: number) => {
                  const gradient = getArtistGradient(art.artist);
                  const initial = (art.artist || "A").slice(0, 2).toUpperCase();

                  return (
                    <div
                      key={art.artist + idx}
                      onClick={() => onSelectArtist?.(art.artist)}
                      className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/5 text-xs font-mono hover:bg-white/5 hover:border-primary/30 transition-all group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-muted-foreground w-4 text-center">#{idx + 1}</span>
                        {/* Unique Color Gradient Avatar */}
                        <div className="h-8 w-8 rounded-full bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative shadow-sm">
                          {art.imageUrl ? (
                            <img
                              src={art.imageUrl}
                              alt={art.artist}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className={`h-full w-full bg-gradient-to-br ${gradient} flex items-center justify-center font-bold text-[10px]`}>
                              {initial}
                            </div>
                          )}
                        </div>
                        <span className="font-bold text-foreground truncate max-w-[150px] group-hover:text-primary transition-colors">
                          {art.artist}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-muted-foreground">{art.totalPlays} plays</span>
                        <Badge className="bg-[#fb4934] text-white border border-[#fb4934] font-mono text-[9px] font-bold px-2 py-0.5 shadow-sm">
                          {art.skipRate}% skip
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "completed" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.topCompletedArtists.map((art: any, idx: number) => {
                  const gradient = getArtistGradient(art.artist);
                  const initial = (art.artist || "A").slice(0, 2).toUpperCase();

                  return (
                    <div
                      key={art.artist + idx}
                      onClick={() => onSelectArtist?.(art.artist)}
                      className="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/5 text-xs font-mono hover:bg-white/5 hover:border-primary/30 transition-all group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-muted-foreground w-4 text-center">#{idx + 1}</span>
                        <div className="h-8 w-8 rounded-full bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative shadow-sm">
                          {art.imageUrl ? (
                            <img
                              src={art.imageUrl}
                              alt={art.artist}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className={`h-full w-full bg-gradient-to-br ${gradient} flex items-center justify-center font-bold text-[10px]`}>
                              {initial}
                            </div>
                          )}
                        </div>
                        <span className="font-bold text-foreground truncate max-w-[150px] group-hover:text-[#b8bb26] transition-colors">
                          {art.artist}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-muted-foreground">{art.totalPlays} plays</span>
                        <Badge className="bg-[#b8bb26] text-black border border-[#b8bb26] font-mono text-[9px] font-bold px-2 py-0.5 shadow-sm">
                          {art.completionRate}% completed
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "time" && (
              <div className="space-y-3">
                <span className="text-xs font-mono text-muted-foreground">
                  Skip rate percentage by hour of day (peaks indicate restlessness or distraction):
                </span>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                    <BarChart data={data.timeOfDayRisk} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="timeSlot" tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }} />
                      <YAxis tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 9, fontFamily: "monospace" }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "rgba(0,0,0,0.85)",
                          borderColor: "rgba(255,255,255,0.1)",
                          borderRadius: "8px",
                          fontSize: "11px",
                          fontFamily: "monospace",
                        }}
                        formatter={(val: any) => [`${val}% Skip Rate`, "Risk"]}
                      />
                      <Bar dataKey="skipRate" radius={[4, 4, 0, 0]}>
                        {data.timeOfDayRisk.map((entry: any, index: number) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.skipRate > 40 ? "#fb4934" : entry.skipRate > 20 ? "#fabd2f" : "#b8bb26"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
