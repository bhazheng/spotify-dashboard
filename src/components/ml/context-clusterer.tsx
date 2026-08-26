"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Code,
  Moon,
  Car,
  Sparkles,
  Zap,
  Clock,
  Laptop,
  Smartphone,
  Calendar,
  Layers,
  Loader2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { useServerMLModel } from "@/lib/use-server-ml";
import { ClusteringResult, ContextCluster } from "@/server/ml/kmeans-service";
import { DateRangeFilter } from "@/shared/types";

interface ContextClustererProps {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
}

export function ContextClusterer({ isDataInDatabase, dateRange }: ContextClustererProps) {
  const { data, loading: isLoading } = useServerMLModel<ClusteringResult>("kmeans", isDataInDatabase, dateRange);
  const [selectedCluster, setSelectedCluster] = useState<ContextCluster | null>(null);

  useEffect(() => {
    if (data?.clusters && data.clusters.length > 0 && !selectedCluster) {
      setSelectedCluster(data.clusters[0]);
    }
  }, [data, selectedCluster]);

  if (!isDataInDatabase) return null;

  const renderClusterIcon = (iconName: string) => {
    switch (iconName) {
      case "Code":
        return <Code className="h-4 w-4" />;
      case "Moon":
        return <Moon className="h-4 w-4" />;
      case "Car":
        return <Car className="h-4 w-4" />;
      case "Sparkles":
        return <Sparkles className="h-4 w-4" />;
      case "Zap":
        return <Zap className="h-4 w-4" />;
      default:
        return <Layers className="h-4 w-4" />;
    }
  };

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <Layers className="h-5 w-5 text-primary" />
              <span>Unsupervised Listening Context & Mood Archetypes</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                K-Means Clustering
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono text-muted-foreground mt-1">
              Discovers hidden behavioral clusters (work, late-night, commute, weekend) across 10 years of streaming.
            </CardDescription>
          </div>

          {data && (
            <div className="text-[10px] font-mono text-muted-foreground bg-black/20 px-3 py-1.5 rounded-md border border-white/5">
              Vectorized <span className="text-primary font-bold">{data.totalAnalyzed.toLocaleString()}</span> valid plays
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Converging K-Means multidimensional centroids...</p>
          </div>
        ) : data ? (
          <>
            {/* Cluster Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.clusters.map((cluster) => {
                const isSelected = selectedCluster?.id === cluster.id;
                return (
                  <div
                    key={cluster.id}
                    onClick={() => setSelectedCluster(cluster)}
                    className={`cursor-pointer rounded-xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                      isSelected
                        ? "bg-primary/10 border-primary shadow-lg shadow-primary/10"
                        : "bg-black/20 border-white/5 hover:border-white/20 hover:bg-white/5"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge className={`font-mono text-[10px] flex items-center gap-1.5 ${cluster.color}`}>
                          {renderClusterIcon(cluster.icon)}
                          {cluster.name}
                        </Badge>
                        <span className="text-xs font-mono font-bold text-foreground">{cluster.percentage}%</span>
                      </div>
                      <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">
                        {cluster.description}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/5 text-[10px] font-mono text-muted-foreground">
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Peak Hour
                        </span>
                        <span className="text-foreground font-semibold">
                          {cluster.peakHour % 12 || 12} {cluster.peakHour >= 12 ? "PM" : "AM"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-1">
                          <Laptop className="h-3 w-3" /> Hardware
                        </span>
                        <span className="text-foreground font-semibold truncate max-w-[110px] text-right">
                          {cluster.topPlatform}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected Cluster Deep Dive Panel */}
            {selectedCluster && (
              <div className="bg-black/20 border border-white/5 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm sm:text-base font-mono font-bold text-primary">
                      {selectedCluster.name} Deep Profile
                    </span>
                    <Badge variant="outline" className="text-[9px] font-mono">
                      {selectedCluster.size.toLocaleString()} plays ({selectedCluster.percentage}%)
                    </Badge>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Avg track duration: {Math.floor(selectedCluster.avgDurationSec / 60)}m {selectedCluster.avgDurationSec % 60}s
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left: Top Associated Artists in Cluster */}
                  <div className="space-y-2">
                    <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
                      Dominant Soundtrack & Artists:
                    </span>
                    <div className="space-y-2">
                      {selectedCluster.sampleArtists.map((a, idx) => (
                        <div
                          key={a.name}
                          className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 text-xs font-mono"
                        >
                          <span className="font-semibold text-foreground truncate max-w-[200px]">
                            {idx + 1}. {a.name}
                          </span>
                          <span className="text-muted-foreground text-[10px]">
                            {a.count.toLocaleString()} cluster plays
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right: Characteristic Sliders */}
                  <div className="space-y-3">
                    <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
                      Cluster Behavioral Weights:
                    </span>
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex justify-between text-[10px] font-mono text-muted-foreground mb-1">
                          <span>Night Owl Intensity (22:00 - 04:00)</span>
                          <span className="text-foreground font-bold">{selectedCluster.characteristics.nightOwlScore}%</span>
                        </div>
                        <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-purple-400 h-full rounded-full"
                            style={{ width: `${selectedCluster.characteristics.nightOwlScore}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-mono text-muted-foreground mb-1">
                          <span>Weekend Affinity (Sat & Sun)</span>
                          <span className="text-foreground font-bold">{selectedCluster.characteristics.weekendAffinity}%</span>
                        </div>
                        <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-400 h-full rounded-full"
                            style={{ width: `${selectedCluster.characteristics.weekendAffinity}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] font-mono text-muted-foreground mb-1">
                          <span>Desktop vs Mobile Ratio</span>
                          <span className="text-foreground font-bold">{selectedCluster.characteristics.desktopRatio}% Desktop</span>
                        </div>
                        <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-400 h-full rounded-full"
                            style={{ width: `${selectedCluster.characteristics.desktopRatio}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 24-Hour Overall Distribution Chart */}
            <div>
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-3">
                24-Hour Hourly Listening Heat Distribution:
              </span>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.hourlyDistribution} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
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
                    <Bar dataKey="count" fill="var(--primary)" radius={[3, 3, 0, 0]} opacity={0.8} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}





