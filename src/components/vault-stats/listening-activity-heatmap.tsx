"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Grid, Clock, Sparkles } from "lucide-react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface ActivityHeatmapProps {
  dateRange?: { start: number; end: number } | null;
}

export function ListeningActivityHeatmap({ dateRange }: ActivityHeatmapProps) {
  // 7 days x 24 hours grid matrix: matrix[day][hour] = play count
  const [matrix, setMatrix] = useState<number[][]>(() => 
    Array.from({ length: 7 }, () => Array(24).fill(0))
  );
  const [maxCount, setMaxCount] = useState(1);
  const [totalFilteredPlays, setTotalFilteredPlays] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const computeHeatmap = async () => {
      setLoading(true);
      try {
        let plays = await getAllValidPlaysFromDB();
        if (dateRange) {
          plays = plays.filter(p => {
            const time = new Date(p.ts).getTime();
            return time >= dateRange.start && time <= dateRange.end;
          });
        }

        const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
        let max = 0;
        let total = 0;

        plays.forEach(p => {
          if (p.ms_played < 10000) return;
          const d = new Date(p.ts);
          if (isNaN(d.getTime())) return;
          const day = d.getDay(); // 0 = Sun, 6 = Sat
          const hour = d.getHours(); // 0 - 23

          grid[day][hour] += 1;
          total += 1;
          if (grid[day][hour] > max) {
            max = grid[day][hour];
          }
        });

        if (isMounted) {
          setMatrix(grid);
          setMaxCount(max > 0 ? max : 1);
          setTotalFilteredPlays(total);
        }
      } catch (err) {
        console.error("Heatmap calculation failed:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    computeHeatmap();
    return () => { isMounted = false; };
  }, [dateRange]);

  // Color intensity scale based on Gruvbox yellow/green
  const getCellBg = (count: number) => {
    if (count === 0) return "bg-white/[0.02] border-white/5";
    const ratio = count / maxCount;
    if (ratio < 0.25) return "bg-primary/20 border-primary/30";
    if (ratio < 0.5) return "bg-primary/45 border-primary/50 text-white";
    if (ratio < 0.75) return "bg-primary/75 border-primary/80 text-black";
    return "bg-primary border-primary text-primary-foreground shadow-[0_0_8px_rgba(250,189,47,0.4)]";
  };

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden flex flex-col justify-between">
      <CardHeader className="pb-3 border-b border-white/5">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-mono text-secondary flex items-center gap-2">
              <Grid className="h-4 w-4" /> 24×7 Activity Punchcard
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-0.5">
              Listening density by day of week & hour of day.
            </CardDescription>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground bg-black/40 px-2 py-1 rounded border border-white/10">
            {totalFilteredPlays.toLocaleString()} plays mapped
          </span>
        </div>
      </CardHeader>

      <CardContent className="pt-4 p-3 sm:p-5 flex-1 flex flex-col justify-center">
        {loading ? (
          <div className="h-48 flex items-center justify-center text-xs font-mono text-muted-foreground animate-pulse">
            Mapping circadian punchcard...
          </div>
        ) : (
          <div className="w-full overflow-x-auto custom-scrollbar pb-2">
            <div className="min-w-[480px]">
              {/* Hour Labels */}
              <div className="grid grid-cols-[36px_repeat(24,1fr)] gap-1 mb-1.5 text-[8px] font-mono text-muted-foreground/60 text-center">
                <span></span>
                {HOURS.map(h => (
                  <span key={h} className={h % 4 === 0 ? "font-bold text-muted-foreground" : ""}>
                    {h % 4 === 0 ? String(h).padStart(2, "0") : "·"}
                  </span>
                ))}
              </div>

              {/* Day Rows */}
              {DAYS.map((dayName, dayIdx) => (
                <div key={dayName} className="grid grid-cols-[36px_repeat(24,1fr)] gap-1 mb-1 items-center">
                  <span className="text-[9px] font-mono font-bold text-muted-foreground/80 text-right pr-2">
                    {dayName}
                  </span>
                  {HOURS.map(hour => {
                    const count = matrix[dayIdx][hour];
                    return (
                      <div
                        key={hour}
                        title={dayName + " at " + hour + ":00 — " + count + " plays"}
                        className={"h-4 rounded-[2px] border transition-all duration-200 hover:scale-125 hover:z-20 cursor-pointer " + getCellBg(count)}
                      />
                    );
                  })}
                </div>
              ))}

              {/* Legend */}
              <div className="flex items-center justify-end gap-1.5 mt-3 pt-2 border-t border-white/5 text-[9px] font-mono text-muted-foreground">
                <span>Less</span>
                <div className="w-2.5 h-2.5 rounded-[1px] bg-white/[0.02] border border-white/5" />
                <div className="w-2.5 h-2.5 rounded-[1px] bg-primary/20 border border-primary/30" />
                <div className="w-2.5 h-2.5 rounded-[1px] bg-primary/50 border border-primary/60" />
                <div className="w-2.5 h-2.5 rounded-[1px] bg-primary" />
                <span>More</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
