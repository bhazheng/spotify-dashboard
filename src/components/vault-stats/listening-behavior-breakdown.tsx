"use client";

import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Activity, Laptop, FastForward, CheckCircle2 } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface BehaviorData {
  reasonData: Array<{ name: string; value: number; color: string }>;
  platformData: Array<{ name: string; value: number; color: string }>;
  completionRate: number;
}

interface BehaviorBreakdownProps {
  dateRange?: DateRangeFilter | null;
}

export function ListeningBehaviorBreakdown({ dateRange }: BehaviorBreakdownProps) {
  const { data: rawBehavior, loading } = useVaultMetric<BehaviorData>("behavior", dateRange);

  const { reasonData, platformData, completionRate } = useMemo(() => {
    if (!rawBehavior) {
      return { reasonData: [], platformData: [], completionRate: 0 };
    }
    return rawBehavior;
  }, [rawBehavior]);

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden flex flex-col justify-between [content-visibility:auto] [contain-intrinsic-size:320px]">
      <CardHeader className="pb-3 border-b border-white/5">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-mono text-accent flex items-center gap-2">
              <Activity className="h-4 w-4" /> Listening Behavior & Ecosystem
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Completion vs skip habits and hardware breakdown.
            </CardDescription>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground bg-black/40 px-2 py-1 rounded border border-white/10 flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-primary" /> {completionRate.toFixed(1)}% Completed
          </span>
        </div>
      </CardHeader>

      <CardContent className="pt-4 p-3 sm:p-5 flex-1 flex flex-col justify-center">
        {loading ? (
          <div className="h-48 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Analyzing completion rates on backend...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Donut 1: Completion / Skip reasons */}
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-mono font-bold text-muted-foreground mb-1 flex items-center gap-1">
                <FastForward className="h-3 w-3 text-destructive" /> End Reasons (Skip Rate)
              </span>
              <div className="h-36 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                  <PieChart>
                    <Pie
                      data={reasonData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={36}
                      outerRadius={56}
                      paddingAngle={3}
                      stroke="rgba(0,0,0,0.5)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      {reasonData.map((entry, index) => (
                        <Cell key={"cell-reason-" + index} fill={entry.color} />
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
              {/* Mini Legend */}
              <div className="flex flex-wrap justify-center gap-x-2 gap-y-1 mt-1 text-[8px] font-mono text-muted-foreground">
                {reasonData.map(item => (
                  <span key={item.name} className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name.split(" ")[0]}
                  </span>
                ))}
              </div>
            </div>

            {/* Donut 2: Platform Distribution */}
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-mono font-bold text-muted-foreground mb-1 flex items-center gap-1">
                <Laptop className="h-3 w-3 text-secondary" /> Hardware & Platform
              </span>
              <div className="h-36 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
                  <PieChart>
                    <Pie
                      data={platformData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={36}
                      outerRadius={56}
                      paddingAngle={3}
                      stroke="rgba(0,0,0,0.5)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      {platformData.map((entry, index) => (
                        <Cell key={"cell-plat-" + index} fill={entry.color} />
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
              {/* Mini Legend */}
              <div className="flex flex-wrap justify-center gap-x-2 gap-y-1 mt-1 text-[8px] font-mono text-muted-foreground">
                {platformData.map(item => (
                  <span key={item.name} className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
