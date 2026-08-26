"use client";

import React, { useEffect, useState } from "react";
import { MonthlyVelocityBarometer } from "./monthly-velocity-barometer";
import { CalendarStreakHeatmap } from "./calendar-streak-heatmap";
import { DiscoveryVsComfortZone } from "./discovery-vs-comfort-zone";
import { TrackDurationSpectrum } from "./track-duration-spectrum";
import { ListeningSessionAnalyzer } from "./listening-session-analyzer";
import { CircularGoldenHourClock } from "./circular-golden-hour-clock";
import { ListeningBehaviorBreakdown } from "./listening-behavior-breakdown";
import { TopAlbumsGallery } from "./top-albums-gallery";
import { VaultTopGenresSpectrum } from "./top-genres-spectrum";
import { DateRangeFilter } from "@/shared/types";
import { motion, AnimatePresence } from "motion/react";
import { Loader2 } from "lucide-react";

interface ProgressiveVaultAnalyticsProps {
  dateRange?: DateRangeFilter | null;
  accessToken?: string;
  onSelectAlbum?: (album: { name: string; artist: string }) => void;
}

export function ProgressiveVaultAnalytics({
  dateRange,
  accessToken,
  onSelectAlbum,
}: ProgressiveVaultAnalyticsProps) {
  // Staged progression: 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6
  const [renderedStage, setRenderedStage] = useState<number>(0);

  useEffect(() => {
    // Reset to stage 1 immediately on dateRange change, then progressively reveal stages
    setRenderedStage(1);

    const timer1 = setTimeout(() => setRenderedStage(2), 180);
    const timer2 = setTimeout(() => setRenderedStage(3), 380);
    const timer3 = setTimeout(() => setRenderedStage(4), 580);
    const timer4 = setTimeout(() => setRenderedStage(5), 780);
    const timer5 = setTimeout(() => setRenderedStage(6), 980);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
      clearTimeout(timer5);
    };
  }, [dateRange]);

  return (
    <div className="space-y-6 pt-2">
      {/* Stage 1: Top Albums Vinyl Gallery */}
      <AnimatePresence mode="wait">
        {renderedStage >= 1 && (
          <motion.div
            key="stage-1"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <TopAlbumsGallery
              dateRange={dateRange}
              accessToken={accessToken}
              onSelectAlbum={onSelectAlbum}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage 2: Top Genres & Sound Spectrum (Vault Edition) */}
      <AnimatePresence mode="wait">
        {renderedStage >= 2 && (
          <motion.div
            key="stage-2"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <VaultTopGenresSpectrum dateRange={dateRange} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage 3: Monthly Velocity & Peak Barometer */}
      <AnimatePresence mode="wait">
        {renderedStage >= 3 && (
          <motion.div
            key="stage-3"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <MonthlyVelocityBarometer dateRange={dateRange} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage 4: 365-Day Daily Activity Matrix */}
      <AnimatePresence mode="wait">
        {renderedStage >= 4 && (
          <motion.div
            key="stage-4"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <CalendarStreakHeatmap dateRange={dateRange} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage 5: Discovery vs Comfort Zone Timeline */}
      <AnimatePresence mode="wait">
        {renderedStage >= 5 && (
          <motion.div
            key="stage-5"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <DiscoveryVsComfortZone dateRange={dateRange} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stage 6: Deep Statistical Metrics Grid */}
      <AnimatePresence mode="wait">
        {renderedStage >= 6 && (
          <motion.div
            key="stage-6"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {/* Track Duration Histogram */}
            <TrackDurationSpectrum dateRange={dateRange} />

            {/* Listening Session & Marathon Analyzer */}
            <ListeningSessionAnalyzer dateRange={dateRange} />

            {/* 24-Hour Polar Clock / Golden Hour */}
            <CircularGoldenHourClock dateRange={dateRange} />

            {/* Listening Behavior & Platform Breakdown */}
            <ListeningBehaviorBreakdown dateRange={dateRange} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progressive Processing Indicator when not all stages are finished */}
      {renderedStage > 0 && renderedStage < 6 && (
        <div className="flex items-center justify-center gap-2 py-3 text-muted-foreground text-[10px] font-mono animate-pulse">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          <span>Processing remaining visual telemetry stages ({renderedStage}/6)...</span>
        </div>
      )}
    </div>
  );
}
