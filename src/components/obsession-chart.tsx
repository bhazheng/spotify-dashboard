import React, { useEffect, useState, useRef } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity } from "lucide-react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

interface ObsessionChartProps {
  artistName: string;
  isDataInDatabase: boolean;
}

export function ObsessionChart({ artistName, isDataInDatabase }: ObsessionChartProps) {
  const [chartData, setChartData] = useState<any[]>([]);

  // Aggregate data by month-year
  useEffect(() => {
    if (!isDataInDatabase || !artistName) return;

    let isMounted = true;

    const processData = async () => {
      const historyData = await getAllValidPlaysFromDB();
      if (!historyData || historyData.length === 0) return;

      const monthlyCounts: Record<string, number> = {};

      historyData.forEach((item) => {
        if (item.master_metadata_album_artist_name !== artistName) return;
        if (item.ms_played < 30000) return; // Ignore skips

        // Extract "YYYY-MM"
        const date = new Date(item.ts);
        if (isNaN(date.getTime())) return;

        const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        
        if (!monthlyCounts[yearMonth]) {
          monthlyCounts[yearMonth] = 0;
        }
        monthlyCounts[yearMonth]++;
      });

      // Convert to sorted array
      const sorted = Object.keys(monthlyCounts)
        .sort()
        .map((key) => {
          // Format to something like "Jan '24" for the X Axis
          const [yyyy, mm] = key.split("-");
          const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          const label = `${monthNames[parseInt(mm, 10) - 1]} '${yyyy.substring(2)}`;
          
          return {
            rawDate: key,
            dateLabel: label,
            plays: monthlyCounts[key],
          };
        });

      if (isMounted) setChartData(sorted);
    };

    processData();

    return () => {
      isMounted = false;
    };
  }, [isDataInDatabase, artistName]);

  if (chartData.length === 0) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-primary">
          <Activity className="h-4 w-4" />
          <span>Obsession Timeline: {artistName}</span>
        </CardTitle>
        <CardDescription className="text-[10px] sm:text-[11px] font-mono">
          Monthly listening volume. Peaks indicate heavy obsession phases.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0 pt-4 pb-4">
        <div className="h-[250px] sm:h-[300px] w-full px-2 sm:px-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorPlays" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis 
                dataKey="dateLabel" 
                tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "monospace" }}
                tickLine={false}
                axisLine={false}
                minTickGap={30}
              />
              <YAxis 
                tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "monospace" }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: "rgba(40,40,40,0.95)", 
                  borderColor: "rgba(168,153,132,0.2)",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontFamily: "monospace"
                }}
                itemStyle={{ color: "var(--primary)" }}
              />
              <Area 
                type="monotone" 
                dataKey="plays" 
                stroke="var(--primary)" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorPlays)" 
                activeDot={{ r: 4, fill: "var(--primary)", stroke: "rgba(40,40,40,1)", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
