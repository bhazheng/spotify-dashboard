"use client";

import React, { useState } from "react";
import {
  BrainCircuit,
  Compass,
  FastForward,
  Telescope,
  Orbit,
  UserCheck,
  Radio,
  Network,
} from "lucide-react";
import {
  MusicalArchetypeProfiler,
  SoundCapsuleGenerator,
  AnomalyRediscoveryEngine,
  ObsessionLifecycleRadar,
  NextTrackRecommender,
  DeepSkipClassifier,
  GenreMigrationFlow,
  ContextClusterer,
} from "@/components/ml";
import { motion, AnimatePresence } from "motion/react";

const mlModels = [
  {
    id: "personality",
    name: "Musical Personality & MBTI",
    icon: <UserCheck className="h-5 w-5" />,
    badge: "AI Archetype",
    description: "Decodes your auditory psyche across 4 behavioral spectrums.",
    component: MusicalArchetypeProfiler,
  },
  {
    id: "capsule",
    name: "Time-Travel Sound Capsule",
    icon: <Radio className="h-5 w-5" />,
    badge: "Temporal AI",
    description: "Reconstructs nostalgic sound-capsules for past years of your life.",
    component: SoundCapsuleGenerator,
  },
  {
    id: "anomaly",
    name: "Anomaly Rediscovery",
    icon: <Compass className="h-5 w-5" />,
    badge: "Outlier Gem",
    description: "Excavates once-hyper-fixated tracks you abruptly abandoned.",
    component: AnomalyRediscoveryEngine,
  },
  {
    id: "obsession",
    name: "Obsession Lifecycle",
    icon: <Telescope className="h-5 w-5" />,
    badge: "Half-Life Decay",
    description: "Models the surge, peak, and burnout decay curve of songs.",
    component: ObsessionLifecycleRadar,
  },
  {
    id: "markov",
    name: "Markov Next-Track Predictor",
    icon: <BrainCircuit className="h-5 w-5" />,
    badge: "Markov Chain",
    description: "Predicts the mathematically most likely next track you will play.",
    component: NextTrackRecommender,
  },
  {
    id: "skip",
    name: "Deep Skip Classifier",
    icon: <FastForward className="h-5 w-5" />,
    badge: "Fatigue Analysis",
    description: "Detects track fatigue and predicts high-skip probability songs.",
    component: DeepSkipClassifier,
  },
  {
    id: "evolution",
    name: "Musical DNA Evolution",
    icon: <Network className="h-5 w-5" />,
    badge: "Taste Drift",
    description: "Visualizes the multi-year drift of your acoustic universe.",
    component: GenreMigrationFlow,
  },
  {
    id: "cluster",
    name: "Context Lifestyle Clusterer",
    icon: <Orbit className="h-5 w-5" />,
    badge: "K-Means",
    description: "Unsupervised clustering of your daily listening rituals.",
    component: ContextClusterer,
  },
];

export function MLSelector({
  isDataInDatabase,
  dateRange,
  onSelectTrack,
  onSelectArtist,
  onSelectAlbum,
}: {
  isDataInDatabase: boolean;
  dateRange?: any;
  onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  onSelectArtist?: (artistName: string) => void;
  onSelectAlbum?: (album: { name: string; artist: string; id?: string }) => void;
}) {
  const [selectedModelId, setSelectedModelId] = useState<string | null>("personality");

  if (!isDataInDatabase) return null;

  const ActiveComponent = mlModels.find((m) => m.id === selectedModelId)?.component;

  return (
    <div className="space-y-6">
      {/* Interactive Model Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
        {mlModels.map((m) => {
          const isSelected = selectedModelId === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setSelectedModelId(isSelected ? null : m.id)}
              className={`p-2.5 sm:p-3.5 rounded-xl text-left transition-all border flex flex-col justify-between gap-2 sm:gap-3 relative overflow-hidden group ${
                isSelected
                  ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20 scale-[1.01]"
                  : "liquid-glass border-white/5 hover:border-white/20 hover:bg-white/5 text-foreground"
              }`}
            >
              <div className="flex items-start justify-between w-full">
                <div
                  className={`p-1.5 sm:p-2 rounded-lg ${
                    isSelected ? "bg-black/20 text-primary-foreground" : "bg-black/30 text-primary"
                  }`}
                >
                  {m.icon}
                </div>
                <span
                  className={`text-[8px] sm:text-[9px] font-mono font-bold px-1 sm:px-1.5 py-0.5 rounded truncate max-w-[85px] sm:max-w-none ${
                    isSelected
                      ? "bg-black/30 text-primary-foreground"
                      : "bg-white/5 text-muted-foreground border border-white/10"
                  }`}
                >
                  {m.badge}
                </span>
              </div>

              <div>
                <h4 className="font-mono text-[11px] sm:text-xs md:text-sm font-bold truncate leading-tight">{m.name}</h4>
                <p
                  className={`text-[9px] sm:text-[10px] font-mono line-clamp-1 sm:line-clamp-2 mt-0.5 sm:mt-1 leading-tight sm:leading-snug ${
                    isSelected ? "text-primary-foreground/80" : "text-muted-foreground"
                  }`}
                >
                  {m.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Render Active Selected ML Presenter */}
      <AnimatePresence mode="wait">
        {selectedModelId && ActiveComponent && (
          <motion.div
            key={selectedModelId}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          >
            {React.createElement(ActiveComponent as React.ComponentType<any>, {
              isDataInDatabase,
              dateRange,
              onSelectTrack,
              onSelectArtist,
              onSelectAlbum,
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
