"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { GitMerge, Loader2 } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { EraMigrationNode } from "@/server/ml/genre-migration-service";
import { DateRangeFilter } from "@/shared/types";

export function GenreMigrationFlow({
  isDataInDatabase,
  dateRange,
}: {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
}) {
  const { data, loading: isProcessing } = useServerMLModel<EraMigrationNode[]>(
    "migration",
    isDataInDatabase,
    dateRange
  );

  if (!isDataInDatabase) return null;

  const flows = data || [];

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden group">
      <CardHeader className="pb-3 border-b border-white/5">
        <CardTitle className="text-sm font-mono text-primary flex items-center gap-2">
          <GitMerge className="h-4 w-4" /> Identity & Sound Migration Flow
        </CardTitle>
        <CardDescription className="text-[10px] font-mono">
          Visualizing the tectonic shifts in your dominant artist soundscapes (Backend Sequence Modeler).
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-4 p-4">
        {isProcessing && !data ? (
          <div className="h-[200px] flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin" />
            <span className="text-[10px] font-mono text-muted-foreground animate-pulse">
              Computing era migration flows on backend...
            </span>
          </div>
        ) : flows.length > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {flows.map((flow) => (
                <div
                  key={flow.year}
                  className="p-3 rounded-lg bg-black/30 border border-white/10 hover:border-primary/30 transition-colors"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
                    <span className="font-mono text-[10px] font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/25 border border-primary px-2 py-0.5 rounded-md">Era {flow.year}</span>
                    <span className="font-mono text-[9px] text-muted-foreground">{flow.soundDominance}</span>
                  </div>

                  <div className="space-y-1.5">
                    {(flow.topArtists || []).map((a) => (
                      <div key={a.name} className="flex justify-between text-[10px] font-mono">
                        <span className="text-foreground truncate max-w-[140px]">{a.name}</span>
                        <span className="text-muted-foreground font-bold">{a.share}%</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/5 flex justify-between text-[8px] font-mono text-muted-foreground">
                    <span>Sonic Diversity</span>
                    <span className="text-primary font-bold">{flow.diversityIndex}/100</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="h-[180px] flex flex-col items-center justify-center gap-2 text-center">
            <GitMerge className="h-8 w-8 text-muted-foreground/30 mb-1" />
            <p className="text-xs font-mono font-bold text-muted-foreground">Insufficient era span.</p>
            <p className="text-[10px] font-mono text-muted-foreground/60">
              Requires at least 2 distinct calendar years of stream history.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

