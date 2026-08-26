"use client";

import React from "react";
import { Search, Disc3, Heart, Sparkles, Compass, ListMusic, Database } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRouter } from "next/navigation";

export function SectionDock() {
  const router = useRouter();
  
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const sections = [
    { id: "section-telemetry", label: "Live Telemetry Studio", icon: Sparkles },
    { id: "section-search", label: "Catalog Search", icon: Search },
    { id: "section-recommendations", label: "Smart Discovery", icon: Compass },
    { id: "section-top-items", label: "Top Tracks & Artists", icon: Disc3 },
    { id: "section-genres", label: "Sound Spectrum", icon: Sparkles },
    { id: "section-library", label: "Library & Saved", icon: Heart },
    { id: "section-playlists", label: "Playlists & History", icon: ListMusic },
  ];

  return (
    <div className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-40 hidden 2xl:flex flex-col gap-2 p-2 rounded-2xl border border-white/10 bg-[#1e1e1e]/70 backdrop-blur-2xl shadow-2xl ring-1 ring-white/5">
      {sections.map((sec) => {
        const Icon = sec.icon;
        return (
          <Tooltip key={sec.id}>
            <TooltipTrigger
              onClick={() => scrollToSection(sec.id)}
              className="h-8 w-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-white/10 transition-all hover:scale-110 active:scale-95"
            >
              <Icon className="h-4 w-4" />
            </TooltipTrigger>
            <TooltipContent side="left" className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
              {sec.label}
            </TooltipContent>
          </Tooltip>
        );
      })}
      
      {/* Separator */}
      <div className="h-px bg-white/10 w-6 mx-auto my-1" />

      {/* Vault Link */}
      <Tooltip>
        <TooltipTrigger
          onClick={() => router.push('/vault')}
          className="h-8 w-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-[#fabd2f] hover:bg-[#fabd2f]/10 transition-all hover:scale-110 active:scale-95"
        >
          <Database className="h-4 w-4" />
        </TooltipTrigger>
        <TooltipContent side="left" className="bg-popover text-popover-foreground border-white/10 text-[10px] font-mono">
          Local Data Vault
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
