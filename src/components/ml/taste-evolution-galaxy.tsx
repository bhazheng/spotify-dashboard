"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Orbit, Sparkles, Calendar, Loader2 } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { TasteEvolutionResult } from "@/server/ml/taste-evolution-service";
import { DateRangeFilter } from "@/shared/types";

interface TasteEvolutionGalaxyProps {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
}

export function TasteEvolutionGalaxy({ isDataInDatabase, dateRange }: TasteEvolutionGalaxyProps) {
  const { data, loading: isLoading } = useServerMLModel<TasteEvolutionResult>("taste", isDataInDatabase, dateRange);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);

  useEffect(() => {
    if (data?.yearEras && data.yearEras.length > 0 && !selectedYear) {
      setSelectedYear(data.yearEras[data.yearEras.length - 1]);
    }
  }, [data, selectedYear]);

  if (!isDataInDatabase) return null;

  const yearNodes = data?.nodes.filter((n) => n.year === selectedYear) || [];

  return (
    <Card className="liquid-glass border-none overflow-hidden">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono flex items-center gap-2 text-secondary">
              <Orbit className="h-5 w-5 text-secondary" />
              <span>Taste Evolution Galaxy</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                Backend ML Cosine Embeddings
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Multi-year trajectory mapping shifts in your musical universe.
            </CardDescription>
          </div>

          {data && (
            <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
              <span className="bg-black/30 px-2.5 py-1 rounded border border-white/5">
                Artists Mapped: <strong className="text-foreground">{data.totalArtistsMapped}</strong>
              </span>
              <span className="bg-black/30 px-2.5 py-1 rounded border border-white/5">
                Eras: <strong className="text-foreground">{data.yearEras.length}</strong>
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-6">
        {isLoading && !data ? (
          <div className="h-48 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-secondary" />
            <span className="text-xs font-mono text-muted-foreground">Generating multi-year taste embeddings on backend...</span>
          </div>
        ) : data ? (
          <>
            {/* Year Selector */}
            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
                Select Year Era:
              </span>
              <div className="flex flex-wrap gap-2">
                {data.yearEras.map((year) => {
                  const isSelected = selectedYear === year;
                  return (
                    <button
                      key={year}
                      onClick={() => setSelectedYear(year)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all border flex items-center gap-1.5 ${
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm shadow-primary/25"
                          : "bg-black/20 text-muted-foreground border-white/5 hover:border-white/20 hover:text-foreground hover:bg-white/5"
                      }`}
                    >
                      <span>{year}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Era Deep Dive */}
            {selectedYear && (
              <div className="bg-black/20 border border-white/5 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/5 pb-3">
                  <Calendar className="h-4 w-4 text-secondary" />
                  <span className="text-base font-mono font-bold text-foreground">
                    Era {selectedYear} Core Constellation
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {yearNodes.map((node, idx) => (
                    <div
                      key={node.id}
                      className="p-3 rounded-lg bg-black/30 border border-white/5 hover:border-secondary/30 transition-colors flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 truncate pr-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: node.color }} />
                        <span className="font-mono text-xs font-bold text-foreground truncate">{node.name}</span>
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground shrink-0">{node.plays} plays ({node.hours}h)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}


