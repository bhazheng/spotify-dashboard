import React, { useMemo, useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrainCircuit, PlayCircle, SkipForward } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
  Legend
} from "recharts";
import { Button } from "@/components/ui/button";

import { getVaultDB, getAllValidPlaysFromDB } from "@/lib/vault-db";

interface SkipPredictorProps {
  isDataInDatabase: boolean;
}

export function SkipPredictor({ isDataInDatabase }: SkipPredictorProps) {
  const [minPlaysThreshold, setMinPlaysThreshold] = useState(20);
  const [analysisData, setAnalysisData] = useState<any>(null);

  // Analyze the skip patterns
  useEffect(() => {
    if (!isDataInDatabase) return;

    let isMounted = true;

    const runAnalysis = async () => {
      const historyData = await getAllValidPlaysFromDB();
      if (!historyData || historyData.length === 0) return;

      // Map: ArtistName -> { total: number, skipped: number }
      const artistStats: Record<string, { total: number; skipped: number }> = {};
      // Map: Hour (0-23) -> { total: number, skipped: number }
      const hourStats: Record<number, { total: number; skipped: number }> = {};

      historyData.forEach((item) => {
        const isSkip = item.reason_end === "fwdbtn" || item.ms_played < 30000;

        const artist = item.master_metadata_album_artist_name;
        const date = new Date(item.ts);
        const hour = date.getHours();

        if (artist) {
          if (!artistStats[artist]) artistStats[artist] = { total: 0, skipped: 0 };
          artistStats[artist].total++;
          if (isSkip) artistStats[artist].skipped++;
        }

        if (!isNaN(hour)) {
          if (!hourStats[hour]) hourStats[hour] = { total: 0, skipped: 0 };
          hourStats[hour].total++;
          if (isSkip) hourStats[hour].skipped++;
        }
      });

      const artistInsights = Object.entries(artistStats)
        .filter(([_, stats]) => stats.total >= minPlaysThreshold)
        .map(([name, stats]) => ({
          name,
          total: stats.total,
          skipped: stats.skipped,
          completed: stats.total - stats.skipped,
          skipRate: (stats.skipped / stats.total) * 100,
          completionRate: ((stats.total - stats.skipped) / stats.total) * 100,
        }))
        .sort((a, b) => b.skipRate - a.skipRate)
        .slice(0, 10);

      const mostCompletedArtists = Object.entries(artistStats)
        .filter(([_, stats]) => stats.total >= minPlaysThreshold)
        .map(([name, stats]) => ({
          name,
          total: stats.total,
          skipped: stats.skipped,
          completed: stats.total - stats.skipped,
          skipRate: (stats.skipped / stats.total) * 100,
          completionRate: ((stats.total - stats.skipped) / stats.total) * 100,
        }))
        .sort((a, b) => b.completionRate - a.completionRate)
        .slice(0, 5);

      const timeInsights = Object.entries(hourStats)
        .map(([hourStr, stats]) => {
          const hour = parseInt(hourStr, 10);
          const ampm = hour >= 12 ? 'PM' : 'AM';
          const displayHour = hour % 12 || 12;
          return {
            hour,
            label: `${displayHour} ${ampm}`,
            skipRate: (stats.skipped / stats.total) * 100,
          };
        })
        .sort((a, b) => a.hour - b.hour);

      if (isMounted) {
        setAnalysisData({ artistInsights, mostCompletedArtists, timeInsights });
      }
    };

    runAnalysis();

    return () => {
      isMounted = false;
    };
  }, [isDataInDatabase, minPlaysThreshold]);

  if (!analysisData || analysisData.artistInsights.length === 0) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden mt-6">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-destructive">
              <BrainCircuit className="h-4 w-4" />
              <span>The Skip Predictor (Behavioral ML)</span>
            </CardTitle>
            <CardDescription className="text-[10px] sm:text-[11px] font-mono">
              Analyzing `reason_end` and `ms_played` to classify completion vs skip rates.
            </CardDescription>
          </div>
          
          <div className="flex items-center gap-2 text-[10px] font-mono">
            <span className="text-muted-foreground">Min Plays:</span>
            {[10, 20, 50, 100].map((num) => (
              <Button 
                key={num} 
                size="sm" 
                variant={minPlaysThreshold === num ? "default" : "outline"}
                className={`h-6 px-2 text-[9px] ${minPlaysThreshold === num ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "border-white/10 hover:bg-white/5"}`}
                onClick={() => setMinPlaysThreshold(num)}
              >
                {num}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-2 gap-8">
        
        {/* Most Skipped Artists Chart */}
        <div className="space-y-4">
          <div className="space-y-1">
            <h4 className="text-xs font-mono font-bold text-foreground flex items-center gap-1.5">
              <SkipForward className="h-3 w-3 text-destructive" /> 
              Highest Skip Probability (Artists)
            </h4>
            <p className="text-[10px] text-muted-foreground font-mono">
              Artists you frequently skip before finishing.
            </p>
          </div>
          
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analysisData.artistInsights} layout="vertical" margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={true} vertical={false} />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(val) => `${val}%`} tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fill: "var(--foreground)", fontSize: 10, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  contentStyle={{ backgroundColor: "rgba(40,40,40,0.95)", borderColor: "rgba(168,153,132,0.2)", borderRadius: "8px", fontSize: "12px", fontFamily: "monospace" }}
                  formatter={(value: any) => {
                    const num = typeof value === 'number' ? value : 0;
                    return [`${num.toFixed(1)}%`, 'Skip Rate'];
                  }}
                />
                <Bar dataKey="skipRate" radius={[0, 4, 4, 0]}>
                  {analysisData.artistInsights.map((entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={`rgba(204, 36, 29, ${0.4 + (entry.skipRate / 100) * 0.6})`} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Temporal Skip Rates & Highest Completion */}
        <div className="space-y-6 flex flex-col justify-between">
          
          {/* Highest Completion Rates */}
          <div className="space-y-3">
            <div className="space-y-1">
              <h4 className="text-xs font-mono font-bold text-foreground flex items-center gap-1.5">
                <PlayCircle className="h-3 w-3 text-[#b8bb26]" /> 
                Highest Completion Probability (Never Skipped)
              </h4>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {analysisData.mostCompletedArtists.map((artist: any, idx: number) => (
                <div key={idx} className="liquid-glass-row p-2.5 border border-white/5 flex flex-col gap-1">
                  <span className="text-[11px] font-bold font-mono truncate">{artist.name}</span>
                  <div className="flex justify-between items-center text-[10px] font-mono text-muted-foreground">
                    <span>{artist.completed} / {artist.total} played</span>
                    <span className="text-[#b8bb26] font-bold">{artist.completionRate.toFixed(1)}%</span>
                  </div>
                  {/* Progress bar */}
                  <div className="h-1 w-full bg-black/20 rounded-full mt-0.5 overflow-hidden">
                    <div className="h-full bg-[#b8bb26]" style={{ width: `${artist.completionRate}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Time of Day Skip Pattern */}
          <div className="space-y-3">
            <div className="space-y-1">
              <h4 className="text-xs font-mono font-bold text-foreground">
                Skip Rate by Time of Day
              </h4>
              <p className="text-[10px] text-muted-foreground font-mono">
                When are you most impatient?
              </p>
            </div>
            
            <div className="h-[120px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysisData.timeInsights} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 8, fontFamily: "monospace" }} axisLine={false} tickLine={false} interval={2} />
                  <YAxis domain={[0, 'auto']} tickFormatter={(val) => `${val}%`} tick={{ fill: "var(--muted-foreground)", fontSize: 9, fontFamily: "monospace" }} axisLine={false} tickLine={false} />
                  <Tooltip 
                    cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                    contentStyle={{ backgroundColor: "rgba(40,40,40,0.95)", borderColor: "rgba(168,153,132,0.2)", borderRadius: "8px", fontSize: "10px", fontFamily: "monospace" }}
                    formatter={(value: any) => {
                      const num = typeof value === 'number' ? value : 0;
                      return [`${num.toFixed(1)}%`, 'Skip Rate'];
                    }}
                  />
                  <Bar dataKey="skipRate" fill="var(--accent)" radius={[2, 2, 0, 0]} opacity={0.7} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>
      </CardContent>
    </Card>
  );
}
