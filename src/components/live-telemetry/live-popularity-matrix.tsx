"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Globe, Flame } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from "recharts";
import { useLiveTelemetry } from "@/lib/api-hooks";

export function LivePopularityMatrix() {
  const { data: telemetry, isLoading } = useLiveTelemetry("medium_term");

  const matrix = telemetry?.matrix;
  const chartData = matrix?.chartData || [];
  const topMainstream = matrix?.topMainstream || null;
  const topUnderground = matrix?.topUnderground || null;
  const avgPopularity = matrix?.avgPopularity || 0;

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-6 shadow-xl overflow-hidden">
      <CardHeader className="p-0 pb-4 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Globe className="h-4 w-4 text-accent" />
              <span>Mainstream vs. Obscurity Matrix</span>
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Global Spotify popularity score distribution (0-100%) calculated on server.
            </CardDescription>
          </div>

          <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary font-mono text-[9px] px-2 py-0.5 self-start sm:self-auto">
            Avg Popularity: {avgPopularity}%
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-5 space-y-4">
        {/* Highlight Capsules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {topMainstream && (
            <div className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
              <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                <Flame className="h-3 w-3 text-accent" /> Global Giant
              </span>
              <p className="text-xs sm:text-sm font-mono font-bold text-accent truncate">
                {topMainstream.name} ({topMainstream.popularity}%)
              </p>
              <span className="text-[9px] font-mono text-muted-foreground">
                {topMainstream.followers?.toLocaleString()} followers
              </span>
            </div>
          )}

          {topUnderground && (
            <div className="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
              <span className="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-secondary" /> Niche Discovery
              </span>
              <p className="text-xs sm:text-sm font-mono font-bold text-secondary truncate">
                {topUnderground.name} ({topUnderground.popularity}%)
              </p>
              <span className="text-[9px] font-mono text-muted-foreground">
                {topUnderground.followers?.toLocaleString()} followers
              </span>
            </div>
          )}
        </div>

        {/* Popularity Bar Chart */}
        <div className="h-[200px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
            <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 5 }}>
              <XAxis type="number" domain={[0, 100]} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 9, fontFamily: 'monospace' }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fill: 'rgba(255,255,255,0.7)', fontSize: 10, fontFamily: 'monospace' }} axisLine={false} tickLine={false} width={120} />
              <Tooltip
                isAnimationActive={false}
                formatter={(val: any) => [`${val}% Popularity`, "Spotify Score"]}
                contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px', fontFamily: 'monospace' }}
              />
              <Bar dataKey="popularity" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                {chartData.map((entry: any, index: number) => (
                  <Cell key={`cell-pop-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
