"use client";

import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Coffee, Flame } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface SessionData {
  sessionCategories: Array<{ name: string; count: number; hours: number; color: string }>;
  totalSessions: number;
  avgSessionMins: number;
  longestMarathon: { duration: string; date: string; trackCount: number } | null;
}

interface ListeningSessionAnalyzerProps {
  dateRange?: DateRangeFilter | null;
}

export function ListeningSessionAnalyzer({ dateRange }: ListeningSessionAnalyzerProps) {
  const { data: rawSessions, loading } = useVaultMetric<SessionData>("sessions", dateRange);

  const { sessionCategories, totalSessions, avgSessionMins, longestMarathon } = useMemo(() => {
    if (!rawSessions) {
      return { sessionCategories: [], totalSessions: 0, avgSessionMins: 0, longestMarathon: null };
    }
    return rawSessions;
  }, [rawSessions]);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden flex flex-col justify-between [content-visibility:auto] [contain-intrinsic-size:320px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-primary flex items-center gap-2">
              <Coffee className="h-4 w-4" /> Listening Session & Binge Analyzer
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Continuous playback session lengths and binge duration distribution.
            </CardDescription>
          </div>
          {longestMarathon && (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
              <Flame className="h-3.5 w-3.5" />
              <span>Record Marathon: <strong>{longestMarathon.duration}</strong> ({longestMarathon.trackCount} tracks)</span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-4 p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
        {loading ? (
          <div className="h-48 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Analyzing listening sessions on backend...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              {/* Donut Chart */}
              <div className="h-40 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                  <PieChart>
                    <Pie
                      data={sessionCategories}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={65}
                      paddingAngle={3}
                      stroke="rgba(0,0,0,0.5)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      {sessionCategories.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      isAnimationActive={false}
                      contentStyle={{ backgroundColor: 'rgba(0,0,0,0.85)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '10px', fontFamily: 'monospace', pointerEvents: 'none' }}
                      itemStyle={{ color: '#fff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Category Breakdown list */}
              <div className="space-y-2 text-xs font-mono">
                {sessionCategories.map((cat) => (
                  <div key={cat.name} className="flex items-center justify-between text-[11px] p-1.5 rounded bg-black/20 border border-white/5">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                      <span className="text-muted-foreground truncate">{cat.name}</span>
                    </div>
                    <span className="font-bold text-foreground shrink-0">{cat.count.toLocaleString()} sessions</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-white/5 text-[10px] font-mono">
              <div className="p-2 rounded bg-black/20 border border-white/5">
                <span className="text-muted-foreground text-[9px] block">Total Discrete Sessions</span>
                <strong className="text-foreground text-xs">{totalSessions.toLocaleString()}</strong>
              </div>
              <div className="p-2 rounded bg-black/20 border border-white/5">
                <span className="text-muted-foreground text-[9px] block">Average Session Duration</span>
                <strong className="text-foreground text-xs">{avgSessionMins} minutes</strong>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

