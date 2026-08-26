"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { UserCheck, Sparkles, Loader2, Compass, Shield, Moon, Clock } from "lucide-react";
import { useServerMLModel } from "@/lib/use-server-ml";
import { PersonalityProfile } from "@/server/ml/personality-profiler-service";
import { DateRangeFilter } from "@/shared/types";

export function MusicalArchetypeProfiler({
  isDataInDatabase,
  dateRange,
}: {
  isDataInDatabase: boolean;
  dateRange?: DateRangeFilter | null;
}) {
  const { data: profile, loading: isProcessing } = useServerMLModel<PersonalityProfile>(
    "personality",
    isDataInDatabase,
    dateRange
  );

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden group">
      <CardHeader className="pb-4 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg font-mono text-primary flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-primary" />
              <span>Musical Personality & Archetype Profiler</span>
              <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary text-[8px] font-mono">
                MBTI Audio AI
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs font-mono mt-1">
              Multi-dimensional psychological classification decoding your auditory identity.
            </CardDescription>
          </div>

          {profile && (
            <Badge className="bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border-primary font-mono text-xs px-2.5 py-1 self-start sm:self-auto">
              <Sparkles className="h-3 w-3 mr-1" /> {profile.archetypeBadge}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {isProcessing && !profile ? (
          <div className="h-[240px] flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-7 w-7 text-primary animate-spin" />
            <span className="text-xs font-mono text-muted-foreground animate-pulse">
              Synthesizing multi-dimensional personality dimensions on backend...
            </span>
          </div>
        ) : profile ? (
          <>
            {/* Archetype Hero Box */}
            <div className="p-4 sm:p-5 rounded-xl bg-black/30 border border-primary/20 space-y-2 relative overflow-hidden">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <h3 className="text-lg sm:text-xl font-mono font-bold text-foreground">
                  {profile.archetypeTitle}
                </h3>
              </div>
              <p className="text-xs font-mono text-primary italic font-semibold">
                "{profile.tagline}"
              </p>
              <p className="text-xs font-mono text-muted-foreground leading-relaxed pt-1">
                {profile.summary}
              </p>

              <div className="flex flex-wrap gap-2 pt-2">
                {profile.dominantTraits.map((trait) => (
                  <span
                    key={trait}
                    className="px-2.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] font-mono text-foreground"
                  >
                    ✓ {trait}
                  </span>
                ))}
              </div>
            </div>

            {/* Psychological Trait Dimension Sliders */}
            <div className="space-y-4">
              <h4 className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                Auditory Behavioral Spectrums:
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {profile.dimensions.map((dim) => (
                  <div
                    key={dim.name}
                    className="p-3.5 rounded-xl bg-black/20 border border-white/5 space-y-2"
                  >
                    <div className="flex justify-between items-center text-xs font-mono font-bold text-foreground">
                      <span>{dim.name}</span>
                      <span className="text-primary">{dim.score}%</span>
                    </div>

                    {/* Bi-directional Progress Slider */}
                    <div className="space-y-1">
                      <div className="w-full bg-black/50 h-2 rounded-full overflow-hidden relative border border-white/5">
                        <div
                          className="bg-primary h-full rounded-full transition-all duration-500"
                          style={{ width: `${dim.score}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[9px] font-mono text-muted-foreground">
                        <span>{dim.leftLabel}</span>
                        <span>{dim.rightLabel}</span>
                      </div>
                    </div>

                    <p className="text-[10px] font-mono text-muted-foreground/80 pt-1">
                      {dim.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Audio Metabolism Quick Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-black/30 border border-white/5 flex flex-col gap-1">
                <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Compass className="h-3 w-3 text-secondary" /> Loyalty Rate
                </span>
                <span className="text-base font-mono font-bold text-foreground">
                  {profile.musicSignature.loyaltyRate}%
                </span>
              </div>
              <div className="p-3 rounded-lg bg-black/30 border border-white/5 flex flex-col gap-1">
                <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Moon className="h-3 w-3 text-accent" /> Night Hours
                </span>
                <span className="text-base font-mono font-bold text-foreground">
                  {profile.musicSignature.nocturnalRatio}%
                </span>
              </div>
              <div className="p-3 rounded-lg bg-black/30 border border-white/5 flex flex-col gap-1">
                <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3 text-primary" /> Avg Session
                </span>
                <span className="text-base font-mono font-bold text-foreground">
                  {profile.musicSignature.sessionEnduranceMins}m
                </span>
              </div>
              <div className="p-3 rounded-lg bg-black/30 border border-white/5 flex flex-col gap-1">
                <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-rose-400" /> Completion
                </span>
                <span className="text-base font-mono font-bold text-foreground">
                  {profile.musicSignature.skipTolerance}%
                </span>
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}


