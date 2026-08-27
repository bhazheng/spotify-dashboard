"use client";

import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Flame, Calendar, Trophy, Sparkles } from "lucide-react";
import { useVaultMetric } from "@/lib/use-vault-analytics";
import { DateRangeFilter } from "@/shared/types";

interface CalendarData {
  daysArray: Array<{ dateStr: string; plays: number; ms: number }>;
  longestStreak: number;
  busiestDay: { dateStr: string; plays: number; hours: number } | null;
  activeDaysCount: number;
  totalDaysCount: number;
  maxMs: number;
}

interface CalendarStreakHeatmapProps {
  dateRange?: DateRangeFilter | null;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function CalendarStreakHeatmap({ dateRange }: CalendarStreakHeatmapProps) {
  const { data: rawCalendar, loading } = useVaultMetric<CalendarData>("calendar", dateRange);

  const { daysArray, longestStreak, busiestDay, activeDaysCount, totalDaysCount, maxMs, displayYear } = useMemo(() => {
    if (!rawCalendar) {
      return { daysArray: [], longestStreak: 0, busiestDay: null, activeDaysCount: 0, totalDaysCount: 0, maxMs: 1, displayYear: "" };
    }

    const firstValidDay = (rawCalendar.daysArray || []).find(d => !d.dateStr.startsWith("pad-"));
    const yearStr = firstValidDay ? firstValidDay.dateStr.slice(0, 4) : "";

    return {
      ...rawCalendar,
      daysArray: rawCalendar.daysArray || [],
      displayYear: yearStr,
    };
  }, [rawCalendar]);

  const getHeatmapColor = (ms: number) => {
    if (ms === 0) return "bg-white/[0.02] border-white/5";
    const ratio = ms / (maxMs || 1);
    if (ratio < 0.2) return "bg-primary/20 border-primary/30";
    if (ratio < 0.45) return "bg-primary/45 border-primary/50";
    if (ratio < 0.75) return "bg-primary/75 border-primary/80";
    return "bg-primary border-primary shadow-[0_0_6px_rgba(250,189,47,0.4)]";
  };

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden [content-visibility:auto] [contain-intrinsic-size:300px]">
      <CardHeader className="pb-3 border-b border-white/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono text-primary flex items-center gap-2">
              <Calendar className="h-4 w-4" /> 365-Day Daily Activity &amp; Streak Matrix
              {displayYear && (
                <span className="text-xs text-muted-foreground font-normal">
                  ({displayYear})
                </span>
              )}
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              GitHub-style daily listening density and consistency records.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary text-[10px] font-mono">
              <Flame className="h-3.5 w-3.5" />
              <span>Max Streak: <strong>{longestStreak} Days</strong></span>
            </div>
            {busiestDay && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-secondary/10 border border-secondary/20 text-[10px] font-mono text-secondary">
                <Trophy className="h-3.5 w-3.5" />
                <span>Busiest: <strong>{busiestDay.dateStr}</strong> ({busiestDay.hours}h)</span>
              </div>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 p-4 sm:p-6">
        {loading ? (
          <div className="h-36 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Loading calendar streak matrix from backend...
          </div>
        ) : daysArray.length > 0 ? (
          <div className="space-y-4">
            {/* Month Header Spans */}
            <div className="w-full overflow-x-auto custom-scrollbar pb-2">
              <div className="min-w-[720px] space-y-1.5">
                <div className="flex justify-between text-[9px] font-mono text-muted-foreground/60 px-1">
                  {MONTH_LABELS.map(m => (
                    <span key={m}>{m}</span>
                  ))}
                </div>

                {/* 53 Weeks GitHub Heatmap Matrix */}
                <div className="flex gap-1">
                  {Array.from({ length: 53 }).map((_, weekIdx) => {
                    const weekDays = daysArray.slice(weekIdx * 7, (weekIdx + 1) * 7);
                    if (weekDays.length === 0) return null;
                    return (
                      <div key={weekIdx} className="flex flex-col gap-1">
                        {weekDays.map((d, dIdx) => {
                          const isPad = d.dateStr.startsWith("pad-");
                          if (isPad) {
                            return <div key={`pad-${weekIdx}-${dIdx}`} className="w-3 h-3 rounded-[2px] opacity-0" />;
                          }

                          const hours = (d.ms / 3600000).toFixed(1);
                          return (
                            <div
                              key={d.dateStr}
                              title={`${d.dateStr}: ${d.plays} plays (${hours} hours)`}
                              className={`w-3 h-3 rounded-[2px] border transition-all duration-200 hover:scale-150 hover:z-30 cursor-pointer ${getHeatmapColor(d.ms)}`}
                            />
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-muted-foreground pt-3 border-t border-white/5">
              <div className="flex items-center gap-4">
                <span>Active Days: <strong className="text-foreground">{activeDaysCount}</strong> ({((activeDaysCount / Math.max(1, totalDaysCount)) * 100).toFixed(0)}%)</span>
                <span>Rest Days: <strong className="text-muted-foreground/80">{Math.max(0, totalDaysCount - activeDaysCount)}</strong></span>
              </div>

              <div className="flex items-center gap-1.5">
                <span>0h</span>
                <div className="w-2.5 h-2.5 rounded-[1px] bg-white/[0.02] border border-white/5" />
                <div className="w-2.5 h-2.5 rounded-[1px] bg-primary/20 border border-primary/30" />
                <div className="w-2.5 h-2.5 rounded-[1px] bg-primary/50 border border-primary/60" />
                <div className="w-2.5 h-2.5 rounded-[1px] bg-primary" />
                <span>Peak</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground">
            No calendar data available for this range.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
