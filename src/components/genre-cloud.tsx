"use client";

import React, { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tags, Sparkles, Loader2 } from "lucide-react";
import { useTopArtists } from "@/lib/api-hooks";
import { motion } from "motion/react";

interface GenreCloudProps {
  isDemo?: boolean;
}

export function GenreCloud({ isDemo }: GenreCloudProps) {
  const { data: artists = [], isLoading } = useTopArtists("medium_term", isDemo);

  // Compute and rank genre frequencies
  const genreStats = useMemo(() => {
    const counts: Record<string, number> = {};
    artists.forEach((artist) => {
      artist.genres?.forEach((genre) => {
        const clean = genre.toLowerCase().trim();
        counts[clean] = (counts[clean] || 0) + 1;
      });
    });

    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14);
  }, [artists]);

  const gruvboxColors = [
    "border-primary/40 text-primary bg-primary/10 hover:bg-primary/20",
    "border-secondary/40 text-secondary bg-secondary/10 hover:bg-secondary/20",
    "border-accent/40 text-accent bg-accent/10 hover:bg-accent/20",
    "border-destructive/40 text-destructive bg-destructive/10 hover:bg-destructive/20",
    "border-white/10 text-foreground bg-white/5 hover:bg-white/10",
  ];

  return (
    <Card className="liquid-glass-card border border-white/10 rounded-2xl p-4 sm:p-5 shadow-lg">
      <CardHeader className="p-0 pb-3 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-foreground">
              <Tags className="h-4 w-4 text-accent" />
              <span>Sound Palette & Genre Spectrum</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Frequency distribution extracted across your top artist catalog
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
            Cluster Analytics
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0 pt-3">
        {genreStats.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {genreStats.map(([genre, count], idx) => {
              const colorClass = gruvboxColors[idx % gruvboxColors.length];
              const isTop = idx < 3;

              return (
                <motion.div
                  key={genre}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, delay: idx * 0.02 }}
                >
                  <Badge
                    variant="outline"
                    className={`font-mono transition-all cursor-default text-xs py-1 px-3 rounded-xl flex items-center gap-1.5 backdrop-blur-md ${colorClass} ${
                      isTop ? "font-bold tracking-tight shadow-sm" : "font-normal"
                    }`}
                  >
                    {isTop && <Sparkles className="h-3 w-3 shrink-0" />}
                    <span className="capitalize">{genre}</span>
                    <span className="text-[9px] opacity-80 font-bold bg-black/30 px-1.5 py-0.5 rounded-md border border-white/10">
                      {count}x
                    </span>
                  </Badge>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs font-mono text-muted-foreground py-2">
            Building genre spectrum profile...
          </p>
        )}
      </CardContent>
    </Card>
  );
}
