"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShieldAlert, CheckCircle2, AlertTriangle, PlayCircle, Loader2, Sparkles } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts";
import { useServerMLModel } from "@/lib/use-server-ml";
import { SkipInsights } from "@/server/ml/skip-classifier-service";
import { DateRangeFilter } from "@/shared/types";

interface DeepSkipClassifierProps {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
}

export function DeepSkipClassifier({ isDataInDatabase, dateRange }: DeepSkipClassifierProps) {
  const { data, loading: isLoading } = useServerMLModel<SkipInsights>("skip", isDataInDatabase, dateRange);
  const [activeTab, setActiveTab] = useState<"skipped" | "completed" | "time">("skipped");

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              <span>Predictive Skip Classifier & Fatigue Defense</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                User-Calibrated Decision Boundary
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono text-muted-foreground mt-1">
              Evaluates skip triggers, high-fatigue artists, and time-of-day attention spans with personalized sensitivity fine-tuning.
            </CardDescription>
          </div>

          {data && (
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary font-mono text-xs px-2.5 py-1">
                Threshold: {data.personalizedThreshold}% Skip
              </Badge>
              <Badge className="bg-black/40 text-muted-foreground border border-white/10 font-mono text-xs px-2.5 py-1">
                Avg: {data.overallSkipRate}% Skip Rate
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Classifying skip patterns across 124,000+ plays...</p>
          </div>
        ) : data ? (
          <>
            {/* Top Cards: Actionable Auto-Recommendations */}
            <div>
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-3">
                Actionable Fatigue & Skip Warnings:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {data.fatigueRecommendations.slice(0, 3).map((rec) => (
                  <div
                    key={rec.artist}
                    className="p-3 rounded-lg bg-black/20 border border-white/5 space-y-2 flex flex-col justify-between"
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
                    ? "bg-rose-500/20 text-rose-400 font-bold border border-rose-500/30"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Top Skipped Artists
              </button>
              <button
                onClick={() => setActiveTab("completed")}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                  activeTab === "completed"
                    ? "bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Zero-Skip Loyalty Artists
              </button>
              <button
                onClick={() => setActiveTab("time")}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                  activeTab === "time"
                    ? "bg-primary/20 text-primary font-bold border border-primary/30"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Time of Day Risk
              </button>
            </div>

            {/* Tab Views */}
            {activeTab === "skipped" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.topSkippedArtists.map((art, idx) => (
                  <div
                    key={art.artist}
                    className="flex items-center justify-between p-3 rounded-lg bg-black/20 border border-white/5 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-muted-foreground w-4 text-center">#{idx + 1}</span>
                      <span className="font-bold text-foreground truncate max-w-[170px]">{art.artist}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">{art.totalPlays} plays</span>
                      <Badge className="bg-[#fb4934] text-white border border-[#fb4934] font-mono text-[9px] font-bold px-2 py-0.5 shadow-sm">
                        {art.skipRate}% skip
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "completed" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.topCompletedArtists.map((art, idx) => (
                  <div
                    key={art.artist}
                    className="flex items-center justify-between p-3 rounded-lg bg-black/20 border border-white/5 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-muted-foreground w-4 text-center">#{idx + 1}</span>
                      <span className="font-bold text-foreground truncate max-w-[170px]">{art.artist}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">{art.totalPlays} plays</span>
                      <Badge className="bg-[#b8bb26] text-black border border-[#b8bb26] font-mono text-[9px] font-bold px-2 py-0.5 shadow-sm">
                        {art.completionRate}% completed
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "time" && (
              <div className="space-y-3">
                <span className="text-xs font-mono text-muted-foreground">
                  Skip rate percentage by hour of day (peaks indicate restlessness or distraction):
                </span>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.timeOfDayRisk} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                        axisLine={false}
                        tickLine={false}
                        interval={2}
                      />
                      <YAxis
                        tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }}
                        axisLine={false}
                        tickLine={false}
                        unit="%"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#1d2021",
                          borderColor: "rgba(255,255,255,0.1)",
                          borderRadius: "8px",
                          fontFamily: "monospace",
                          fontSize: "11px",
                        }}
                      />
                      <Bar dataKey="skipRate" fill="#fb4934" radius={[3, 3, 0, 0]} opacity={0.8} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}







