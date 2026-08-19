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
    "border-primary/50 text-primary bg-primary/10 hover:bg-primary/20",
    "border-secondary/50 text-secondary bg-secondary/10 hover:bg-secondary/20",
    "border-accent/50 text-accent bg-accent/10 hover:bg-accent/20",
    "border-destructive/50 text-destructive bg-destructive/10 hover:bg-destructive/20",
    "border-border text-foreground bg-muted/40 hover:bg-muted/70",
  ];

  return (
    <Card className="border-border/80 bg-card shadow-sm">
      <CardHeader className="p-3.5 sm:p-4 pb-2 sm:pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2">
              <Tags className="h-4 w-4 text-accent" />
              <span>Sound Palette & Genre Spectrum</span>
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
            </CardTitle>
            <CardDescription className="text-[11px] font-mono">
              Frequency distribution extracted across your top artist rotation
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-accent/40 bg-accent/10 text-accent font-mono text-[9px] sm:text-[10px]">
            Cluster Analytics
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-3.5 sm:p-4 pt-1 sm:pt-1">
        {genreStats.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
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
                    className={`font-mono transition-all cursor-default text-xs py-1 px-2.5 flex items-center gap-1.5 ${colorClass} ${
                      isTop ? "font-bold tracking-tight shadow-xs" : "font-normal"
                    }`}
                  >
                    {isTop && <Sparkles className="h-2.5 w-2.5 shrink-0" />}
                    <span className="capitalize">{genre}</span>
                    <span className="text-[9px] opacity-70 font-bold bg-background/50 px-1 py-0.2 rounded border border-border/50">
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
