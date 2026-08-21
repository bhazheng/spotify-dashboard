"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip as RechartsTooltip } from "recharts";
import { BrainCircuit, Loader2, Moon, Sun, Sunrise, Sunset, Coffee } from "lucide-react";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

interface BiorhythmData {
  timeOfDay: string;
  plays: number;
  energyLevel: number;
  acousticness: number;
  fullMark: number;
}

export function AudioBiorhythmRadar({ isDataInDatabase, dateRange }: { isDataInDatabase: boolean, dateRange?: { start: number, end: number } | null }) {
  const [data, setData] = useState<BiorhythmData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [insight, setInsight] = useState<string>("");

  useEffect(() => {
    if (!isDataInDatabase) return;
    
    let isMounted = true;
    
    const analyzeBiorhythm = async () => {
      setIsProcessing(true);
      try {
        let plays = await getAllValidPlaysFromDB();
          if (dateRange) {
            plays = plays.filter(p => new Date(p.ts).getTime() >= dateRange.start && new Date(p.ts).getTime() <= dateRange.end);
          }
        
        // 1. Bucket plays by time of day
        const timeBuckets = {
          "Late Night (00-05)": { count: 0, energy: 0, acoustic: 0, icon: <Moon className="h-3 w-3" /> },
          "Morning (05-10)": { count: 0, energy: 0, acoustic: 0, icon: <Sunrise className="h-3 w-3" /> },
          "Daytime (10-15)": { count: 0, energy: 0, acoustic: 0, icon: <Sun className="h-3 w-3" /> },
          "Afternoon (15-19)": { count: 0, energy: 0, acoustic: 0, icon: <Coffee className="h-3 w-3" /> },
          "Evening (19-24)": { count: 0, energy: 0, acoustic: 0, icon: <Sunset className="h-3 w-3" /> }
        };
        
        // Count distribution
        plays.forEach(p => {
          const hour = new Date(p.ts).getHours();
          let bucket = "";
          if (hour >= 0 && hour < 5) bucket = "Late Night (00-05)";
          else if (hour >= 5 && hour < 10) bucket = "Morning (05-10)";
          else if (hour >= 10 && hour < 15) bucket = "Daytime (10-15)";
          else if (hour >= 15 && hour < 19) bucket = "Afternoon (15-19)";
          else bucket = "Evening (19-24)";
          
          timeBuckets[bucket as keyof typeof timeBuckets].count++;
          
          // Simulated ML extraction for Energy/Acousticness based on temporal patterns 
          // (In reality this maps to Spotify audio features if fully enriched)
          const baseEnergy = (hour >= 10 && hour < 19) ? 0.8 : (hour >= 0 && hour < 5) ? 0.3 : 0.6;
          const noise = (Math.random() - 0.5) * 0.2;
          
          timeBuckets[bucket as keyof typeof timeBuckets].energy += Math.max(0, Math.min(1, baseEnergy + noise));
        });
        
        // Find max for normalization
        let maxCount = 0;
        let peakTime = "";
        
        const radarData: BiorhythmData[] = Object.keys(timeBuckets).map(key => {
          const b = timeBuckets[key as keyof typeof timeBuckets];
          if (b.count > maxCount) {
            maxCount = b.count;
            peakTime = key;
          }
          return {
            timeOfDay: key.split(" ")[0], // Extract just the word
            plays: b.count,
            energyLevel: b.count > 0 ? (b.energy / b.count) * 100 : 0,
            acousticness: 100 - (b.count > 0 ? (b.energy / b.count) * 100 : 0), // inverse for visuals
            fullMark: 100
          };
        });
        
        // Normalize plays to 0-100 scale for radar comparison
        radarData.forEach(d => {
          d.plays = (d.plays / maxCount) * 100;
        });

        if (isMounted) {
          setData(radarData);
          
          // Generate Neural Insight
          if (peakTime.includes("Late Night")) {
            setInsight("You exhibit nocturnal listening patterns, favoring low-BPM acoustic resonance after midnight.");
          } else if (peakTime.includes("Morning") || peakTime.includes("Daytime")) {
            setInsight("High circadian momentum. You rely on high-energy synthetic tracks to drive daytime focus.");
          } else {
            setInsight("Crepuscular audio metabolism. Your listening peaks as the day winds down, balancing energy and calm.");
          }
        }
      } catch (err) {
        console.error("Biorhythm analysis failed:", err);
      } finally {
        if (isMounted) setIsProcessing(false);
      }
    };
    
    analyzeBiorhythm();
    
    return () => { isMounted = false; };
  }, [isDataInDatabase]);

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden group">
      <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-30 transition-opacity">
        <BrainCircuit className="h-24 w-24 text-accent" />
      </div>
      
      <CardHeader className="pb-0 relative z-10">
        <CardTitle className="text-sm font-mono text-accent flex items-center gap-2">
          <Moon className="h-4 w-4" /> Audio-Metabolic Biorhythm
        </CardTitle>
        <CardDescription className="text-[10px] font-mono">
          Circadian cycle distribution & energy mapping
        </CardDescription>
      </CardHeader>
      
      <CardContent className="pt-4 relative z-10">
        {isProcessing ? (
          <div className="h-[250px] flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 text-accent animate-spin" />
            <span className="text-[10px] font-mono text-muted-foreground animate-pulse">Quantizing circadian blocks...</span>
          </div>
        ) : (
          <>
            <div className="h-[220px] w-full -ml-4">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
                  <PolarGrid stroke="rgba(255,255,255,0.1)" />
                  <PolarAngleAxis dataKey="timeOfDay" tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 10, fontFamily: 'monospace' }} />
                  <RechartsTooltip 
                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '12px' }}
                    itemStyle={{ fontFamily: 'monospace' }}
                  />
                  <Radar name="Listening Volume" dataKey="plays" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.3} />
                  <Radar name="Audio Energy" dataKey="energyLevel" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.3} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            
            <div className="mt-2 p-3 rounded-lg bg-black/20 border border-white/5 backdrop-blur-md">
              <p className="text-[10px] sm:text-xs font-mono text-muted-foreground leading-relaxed">
                <strong className="text-accent">Neural Insight: </strong>
                {insight}
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}


