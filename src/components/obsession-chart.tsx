"use client";

import React, { useEffect, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, Loader2, Music } from "lucide-react";
import { ApiErrorCard } from "@/components/ui/api-error-card";
import { honoClient } from "@/lib/hono-client";
import { useSession } from "next-auth/react";

interface ObsessionChartProps {
  artistName: string;
  isDataInDatabase: boolean;
}

export function ObsessionChart({ artistName, isDataInDatabase }: ObsessionChartProps) {
  const { data: session } = useSession();
  const userObj = session?.user as Record<string, unknown> | undefined;
  const userId = (userObj?.id as string) || session?.user?.email || undefined;

  const [chartData, setChartData] = useState<Array<{ month: string; ym: string; plays: number; hours: number }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorDetails, setErrorDetails] = useState<any>(null);

  useEffect(() => {
    if (!isDataInDatabase || !artistName) return;

    let isMounted = true;

    const fetchTimelineData = async () => {
      setIsLoading(true);
      setErrorDetails(null);
      try {
        const res = await honoClient.api.vault["artist-dive"].$get({
          query: {
            artistName,
            userId: userId || undefined,
          },
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { message?: string };
          throw {
            statusCode: res.status,
            error: "Timeline Computation Failed",
            message: errJson.message || `Server returned HTTP ${res.status}`,
          };
        }

        const data = await res.json();
        
        if (isMounted && data?.timeline) {
          const formatted = data.timeline.map((item: any) => ({
            month: item.month || item.ym || "",
            ym: item.ym || item.month || "",
            plays: Number(item.plays) || 0,
            hours: Number(item.hours) || 0,
          }));
          setChartData(formatted);
        }
      } catch (err: any) {
        if (isMounted) {
          setErrorDetails(err);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchTimelineData();

    return () => {
      isMounted = false;
    };
  }, [artistName, isDataInDatabase, userId]);

  if (!isDataInDatabase) {
    return null;
  }

  return (
    <Card className="liquid-glass border-none overflow-hidden shadow-none rounded-none bg-transparent">
      <CardHeader className="px-4 py-3 sm:px-5 sm:py-4 border-b border-white/5 bg-black/10">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xs sm:text-sm font-mono flex items-center gap-2 text-foreground">
              <Activity className="h-4 w-4 text-accent" />
              <span>Obsession Velocity</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[10px] sm:text-[11px] font-mono text-muted-foreground mt-0.5">
              Monthly stream frequency curve
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {errorDetails ? (
          <div className="p-4">
            <ApiErrorCard
              statusCode={errorDetails.statusCode}
              error={errorDetails.error}
              message={errorDetails.message}
              endpoint={`/api/vault/artist-dive?artistName=${artistName}`}
            />
          </div>
        ) : (
          <div className="h-[180px] sm:h-[220px] w-full pt-4">
            {isLoading ? (
              <div className="h-full w-full flex items-center justify-center text-xs font-mono text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-accent mr-2" />
                Calculating timeline...
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-full w-full flex flex-col items-center justify-center text-xs font-mono text-muted-foreground gap-1.5 p-4">
                <Music className="h-5 w-5 text-muted-foreground/40" />
                <span>No playback events recorded for {artistName} yet.</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="obsessionColor" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8ec07c" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#8ec07c" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 10, fontFamily: "monospace" }}
                    minTickGap={30}
                    tickFormatter={(val) => {
                      const d = new Date(val + "-01T00:00:00Z");
                      return isNaN(d.getTime()) ? val : d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
                    }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 10, fontFamily: "monospace" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(0,0,0,0.85)",
                      borderColor: "rgba(142,192,124,0.3)",
                      borderRadius: "8px",
                      fontSize: "11px",
                      fontFamily: "monospace",
                      color: "#8ec07c",
                    }}
                    itemStyle={{ color: "#8ec07c" }}
                    labelFormatter={(val) => {
                      const d = new Date(val + "-01T00:00:00Z");
                      return isNaN(d.getTime()) ? val : d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
                    }}
                    formatter={(val: any) => [`${Number(val).toLocaleString()} plays`, "Frequency"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="plays"
                    stroke="#8ec07c"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#obsessionColor)"
                    isAnimationActive={true}
                    animationDuration={800}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
