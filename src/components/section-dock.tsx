"use client";

import React from "react";
import { Search, Gauge, Disc3, Heart, Sparkles, Compass } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function SectionDock() {
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const sections = [
    { id: "section-search", label: "Catalog Search", icon: Search },
    { id: "section-recommendations", label: "Smart Discovery", icon: Compass },
    { id: "section-audio-features", label: "Taste Radar & Audio", icon: Gauge },
    { id: "section-top-items", label: "Top Tracks & Artists", icon: Disc3 },
    { id: "section-genres", label: "Genre Spectrum", icon: Sparkles },
    { id: "section-library", label: "Library & Saved", icon: Heart },
  ];

  return (
    <div className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-40 hidden xl:flex flex-col gap-2 p-1.5 rounded-full border border-border/80 bg-card/85 backdrop-blur-md shadow-lg ring-1 ring-white/5">
      {sections.map((sec) => {
        const Icon = sec.icon;
        return (
          <Tooltip key={sec.id}>
            <TooltipTrigger
              onClick={() => scrollToSection(sec.id)}
              className="h-8 w-8 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-all hover:scale-110 active:scale-95"
            >
              <Icon className="h-4 w-4" />
            </TooltipTrigger>
            <TooltipContent side="left" className="bg-popover text-popover-foreground border-border text-[10px] font-mono">
              {sec.label}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
