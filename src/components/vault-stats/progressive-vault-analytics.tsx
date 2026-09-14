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
  return (
    <div className="space-y-6 pt-2">
      {/* 1: Top Albums Vinyl Gallery */}
      <TopAlbumsGallery
        dateRange={dateRange}
        accessToken={accessToken}
        onSelectAlbum={onSelectAlbum}
      />

      {/* 2: Top Genres & Sound Spectrum (Vault Edition) */}
      <VaultTopGenresSpectrum dateRange={dateRange} />

      {/* 3: Monthly Velocity & Peak Barometer */}
      <MonthlyVelocityBarometer dateRange={dateRange} />

      {/* 4: 365-Day Daily Activity Matrix */}
      <CalendarStreakHeatmap dateRange={dateRange} />

      {/* 5: Discovery vs Comfort Zone Timeline */}
      <DiscoveryVsComfortZone dateRange={dateRange} />

      {/* 6: Deep Statistical Metrics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Track Duration Histogram */}
        <TrackDurationSpectrum dateRange={dateRange} />

        {/* Listening Session & Marathon Analyzer */}
        <ListeningSessionAnalyzer dateRange={dateRange} />

        {/* 24-Hour Polar Clock / Golden Hour */}
        <CircularGoldenHourClock dateRange={dateRange} />

        {/* Listening Behavior & Platform Breakdown */}
        <ListeningBehaviorBreakdown dateRange={dateRange} />
      </div>
    </div>
  );
}
