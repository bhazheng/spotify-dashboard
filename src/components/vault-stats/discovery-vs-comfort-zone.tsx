"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Compass, Sparkles, Heart, User, Disc3 } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface DiscoveryData {
  tracksTimeline: Array<{ month: string; newPlays: number; repeatPlays: number; discoveryRate: number }>;
  artistsTimeline: Array<{ month: string; newPlays: number; repeatPlays: number; discoveryRate: number }>;
  overallTrackDiscoveryPct: number;
  overallArtistDiscoveryPct: number;
  totalNewTracks: number;
  totalNewArtists: number;
}

interface DiscoveryVsComfortZoneProps {
  dateRange?: DateRangeFilter | null;
}

export function DiscoveryVsComfortZone({ dateRange }: DiscoveryVsComfortZoneProps) {
  const [targetType, setTargetType] = useState<"artists" | "tracks">("tracks");
  const { data: rawDiscovery, loading } = useVaultMetric<DiscoveryData>("discovery", dateRange);

  const timelineData = useMemo(() => {
    if (!rawDiscovery) return [];
    return targetType === "tracks" ? (rawDiscovery.tracksTimeline || []) : (rawDiscovery.artistsTimeline || []);
  }, [rawDiscovery, targetType]);

  const totalNewItems = useMemo(() => {
    if (!rawDiscovery) return 0;
    return targetType === "tracks" ? (rawDiscovery.totalNewTracks || 0) : (rawDiscovery.totalNewArtists || 0);
  }, [rawDiscovery, targetType]);

  const comfortPct = useMemo(() => {
    if (!rawDiscovery) return 100;
    const discPct = targetType === "tracks" ? (rawDiscovery.overallTrackDiscoveryPct || 0) : (rawDiscovery.overallArtistDiscoveryPct || 0);
    return Math.max(0, 100 - discPct);
  }, [rawDiscovery, targetType]);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden [content-visibility:auto] [contain-intrinsic-size:350px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-secondary flex items-center gap-2">
              <Compass className="h-4 w-4" /> Discovery vs. Comfort Zone
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Explore your ratio of brand new {targetType === "tracks" ? "songs" : "artists"} vs familiar comfort rotations.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1 shrink-0">
              <button
                onClick={() => setTargetType("tracks")}
                className={`px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 ${targetType === "tracks" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
              >
                <Disc3 className="h-3 w-3" /> By Tracks
              </button>
              <button
                onClick={() => setTargetType("artists")}
                className={`px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 ${targetType === "artists" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
              >
                <User className="h-3 w-3" /> By Artists
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{totalNewItems.toLocaleString()} New {targetType === "tracks" ? "Tracks" : "Artists"}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
                <Heart className="h-3.5 w-3.5" />
                <span>{comfortPct}% Comfort</span>
              </div>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6 relative z-10">
        <div className="h-[280px] w-full min-w-0">
          {loading ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
              Tracing chronological {targetType} discovery timeline on backend...
            </div>
          ) : timelineData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
              <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorComfort" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fabd2f" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#fabd2f" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorDiscovery" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8ec07c" stopOpacity={0.6} />
                    <stop offset="95%" stopColor="#8ec07c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis 
                  dataKey="month" 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                  axisLine={false}
                  tickLine={false}
                  minTickGap={25}
                />
                <YAxis 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip 
                  isAnimationActive={false}
                  contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px', backdropFilter: 'blur(10px)', pointerEvents: 'none' }}
                  itemStyle={{ fontFamily: 'monospace' }}
                />
                <Legend wrapperStyle={{ fontSize: '10px', fontFamily: 'monospace', paddingTop: '8px' }} />
                <Area 
                  type="monotone" 
                  dataKey="repeatPlays" 
                  name={`Comfort Zone (Repeat ${targetType === "tracks" ? "Tracks" : "Artists"})`} 
                  stroke="#fabd2f" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorComfort)" 
                  isAnimationActive={false}
                />
                <Area 
                  type="monotone" 
                  dataKey="newPlays" 
                  name={`Discovery (New ${targetType === "tracks" ? "Tracks" : "Artists"})`} 
                  stroke="#8ec07c" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorDiscovery)" 
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-mono text-muted-foreground">
              No discovery data available for this range.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}


