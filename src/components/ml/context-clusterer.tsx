"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Moon, Sun, Laptop, Clock, Layers, Loader2, Music2 } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { ClusteringResult, ContextCluster } from "@/server/ml/kmeans-service";

const CLUSTER_AVATAR_GRADIENTS = [
  "from-amber-500/40 to-orange-600/40 text-amber-200",
  "from-emerald-500/40 to-teal-600/40 text-emerald-200",
  "from-blue-500/40 to-indigo-600/40 text-blue-200",
  "from-purple-500/40 to-pink-600/40 text-purple-200",
  "from-rose-500/40 to-red-600/40 text-rose-200",
  "from-lime-500/40 to-green-600/40 text-lime-200",
];

function getClusterArtistGradient(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return CLUSTER_AVATAR_GRADIENTS[Math.abs(hash) % CLUSTER_AVATAR_GRADIENTS.length];
}

export function ContextClusterer({
  isDataInDatabase,
  dateRange,
  onSelectArtist,
}: {
  isDataInDatabase: boolean;
  dateRange?: any;
  onSelectArtist?: (artistName: string) => void;
}) {
  const [selectedCluster, setSelectedCluster] = useState<ContextCluster | null>(null);

  const { data, loading: isLoading } = useServerMLModel<ClusteringResult>(
    "kmeans",
    isDataInDatabase,
    dateRange
  );

  const renderClusterIcon = (icon: string) => {
    switch (icon) {
      case "Moon": return <Moon className="h-4 w-4" />;
      case "Sun": return <Sun className="h-4 w-4" />;
      case "Laptop": return <Laptop className="h-4 w-4" />;
      default: return <Music2 className="h-4 w-4" />;
    }
  };

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-primary">
              <Layers className="h-5 w-5 text-primary" />
              <span>Contextual Listening Clusterer (K-Means)</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Unsupervised ML (k=4)
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Unsupervised clustering of your streams by time-of-day, day-of-week, skip fatigue, and hardware platform.
            </CardDescription>
          </div>

          {data && (
            <div className="text-[10px] font-mono text-muted-foreground bg-black/30 px-3 py-1.5 rounded-lg border border-white/5">
              Vectorized <span className="text-primary font-bold">{data.totalAnalyzed.toLocaleString()}</span> valid plays
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <p className="text-xs font-mono text-muted-foreground">Converging K-Means multidimensional centroids on server...</p>
          </div>
        ) : data ? (
          <>
            {/* Cluster Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.clusters.map((cluster: ContextCluster) => {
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

            {/* Selected Cluster Deep-Dive Section */}
            {selectedCluster && (
              <div className="p-4 sm:p-5 rounded-2xl bg-black/30 border border-white/10 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-foreground">
                      Deep Dive: Cluster {selectedCluster.id + 1} — {selectedCluster.name}
                    </span>
                    <Badge className={`text-[9px] font-mono ${selectedCluster.color}`}>
                      {selectedCluster.size.toLocaleString()} streams ({selectedCluster.percentage}%)
                    </Badge>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Avg Session: ~{selectedCluster.avgSessionMinutes} mins
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left: Top Artists in Cluster */}
                  <div className="space-y-3">
                    <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
                      Representative Artists:
                    </span>
                    <div className="space-y-2">
                      {selectedCluster.sampleArtists.map((a: any, idx: number) => {
                        const gradient = getClusterArtistGradient(a.name);
                        const initial = (a.name || "A").slice(0, 2).toUpperCase();

                        return (
                          <div
                            key={a.name + idx}
                            onClick={() => onSelectArtist?.(a.name)}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-black/30 border border-white/5 text-xs font-mono hover:bg-white/5 hover:border-primary/30 transition-all group cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-muted-foreground w-4 text-center">#{idx + 1}</span>
                              {/* Unique Dynamic Avatar */}
                              <div className="h-7 w-7 rounded-full bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center relative shadow-sm">
                                {a.imageUrl ? (
                                  <img
                                    src={a.imageUrl}
                                    alt={a.name}
                                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                                  />
                                ) : (
                                  <div className={`h-full w-full bg-gradient-to-br ${gradient} flex items-center justify-center font-bold text-[9px]`}>
                                    {initial}
                                  </div>
                                )}
                              </div>
                              <span className="font-bold text-foreground truncate max-w-[150px] group-hover:text-primary transition-colors">
                                {a.name}
                              </span>
                            </div>
                            <span className="text-muted-foreground text-[10px]">
                              {a.count.toLocaleString()} plays
                            </span>
                          </div>
                        );
                      })}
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
                          <span>Weekend Affinity (Sat &amp; Sun)</span>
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
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
