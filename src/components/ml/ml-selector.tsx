"use client";

import React, { useState } from "react";
import { BrainCircuit, Compass, Network, Activity, FastForward, Telescope, Orbit, DatabaseZap } from "lucide-react";
import { NextTrackRecommender, ContextClusterer, DeepSkipClassifier, TasteEvolutionGalaxy, ObsessionLifecycleRadar, AudioBiorhythmRadar, AnomalyRediscoveryEngine, GenreMigrationFlow } from "@/components/ml";
import { TfjsPredictor } from "@/components/tfjs-predictor";
import { motion, AnimatePresence } from "motion/react";

const mlModels = [
  {
    id: "predictor",
    name: "Neural Volume Predictor",
    icon: <DatabaseZap className="h-5 w-5" />,
    description: "Forecasts future listening volume via TensorFlow sequential modeling.",
    component: TfjsPredictor
  },
  {
    id: "anomaly",
    name: "Anomaly Rediscovery",
    icon: <Compass className="h-5 w-5" />,
    description: "Finds high-obsession tracks you completely abandoned.",
    component: AnomalyRediscoveryEngine
  },
  {
    id: "biorhythm",
    name: "Audio Biorhythm Radar",
    icon: <Activity className="h-5 w-5" />,
    description: "Analyzes your circadian listening metabolism and daily energy spikes.",
    component: AudioBiorhythmRadar
  },
  {
    id: "evolution",
    name: "Identity Migration Flow",
    icon: <Network className="h-5 w-5" />,
    description: "Visualizes the tectonic shifts in your musical identity over years.",
    component: GenreMigrationFlow
  },
  {
    id: "skip",
    name: "Deep Skip Classifier",
    icon: <FastForward className="h-5 w-5" />,
    description: "Detects tracks that cause listening fatigue or get skipped the fastest.",
    component: DeepSkipClassifier
  },
  {
    id: "markov",
    name: "Markov Recommender",
    icon: <BrainCircuit className="h-5 w-5" />,
    description: "Predicts the mathematically most likely next track you will play.",
    component: NextTrackRecommender
  },
  {
    id: "cluster",
    name: "Context Clusterer",
    icon: <Orbit className="h-5 w-5" />,
    description: "Groups your listening habits into unsupervised K-Means clusters.",
    component: ContextClusterer
  },
  {
    id: "obsession",
    name: "Obsession Lifecycle",
    icon: <Telescope className="h-5 w-5" />,
    description: "Maps the lifecycle of your hyper-fixation on specific tracks.",
    component: ObsessionLifecycleRadar
  },
  {
    id: "taste",
    name: "Taste Evolution Galaxy",
    icon: <Orbit className="h-5 w-5" />,
    description: "Maps your taste expanding through 10 years in a visual galaxy.",
    component: TasteEvolutionGalaxy
  }
];

export function MLSelector({ isDataInDatabase, dateRange }: { isDataInDatabase: boolean, dateRange?: { start: number, end: number } | null }) {
  const [activeModel, setActiveModel] = useState<string | null>(null);

  if (!isDataInDatabase) return null;

  const ActiveComponent = mlModels.find(m => m.id === activeModel)?.component;

  return (
    <div className="space-y-6">
      {/* Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {mlModels.map((model) => {
          const isActive = activeModel === model.id;
          return (
            <div
              key={model.id}
              onClick={() => setActiveModel(isActive ? null : model.id)}
              className={"p-4 rounded-xl border cursor-pointer transition-all duration-300 relative overflow-hidden group " + (isActive ? "bg-primary/10 border-primary/30 shadow-[0_0_15px_rgba(var(--primary),0.1)]" : "bg-black/20 border-white/5 hover:border-white/20 hover:bg-white/5")}
            >
              {/* Highlight gradient for active state */}
              {isActive && (
                <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent pointer-events-none" />
              )}
              
              <div className="flex flex-col gap-2 relative z-10">
                <div className={"flex items-center gap-2 " + (isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground transition-colors")}>
                  {model.icon}
                  <span className="font-mono text-xs font-bold leading-tight">{model.name}</span>
                </div>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed line-clamp-2">
                  {model.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Model Render Area */}
      <AnimatePresence mode="wait">
        {activeModel && ActiveComponent && (
          <motion.div
            key={activeModel}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="w-full pt-4 border-t border-white/5"
          >
            <ActiveComponent isDataInDatabase={isDataInDatabase} dateRange={dateRange} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


