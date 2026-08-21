"use client";

import React, { useState, useEffect } from "react";
import { User } from "lucide-react";
import { getSpotifyArtistDetails } from "@/lib/vault-db";

interface ArtistRowProps {
  artist: {
    name: string;
    plays: number;
    ms: number;
    imageUrl?: string;
  };
  idx: number;
  accessToken?: string;
  onClick: () => void;
}

export function ArtistRowItem({ artist, idx, accessToken, onClick }: ArtistRowProps) {
  const [image, setImage] = useState<string | undefined>(artist.imageUrl);

  useEffect(() => {
    // Only auto-fetch on mount for the Top 10 items to prevent flooding the Spotify API with 100 concurrent calls
    if (image || !accessToken || idx >= 10) return;
    let isMounted = true;

    // Small staggered delay based on index to spread requests smoothly
    const timer = setTimeout(async () => {
      try {
        const details = await getSpotifyArtistDetails(artist.name, accessToken);
        if (isMounted && details?.imageUrl) {
          setImage(details.imageUrl);
        }
      } catch (e) {
        // fail silently
      }
    }, idx * 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [artist.name, accessToken, image, idx]);

  return (
    <div 
      onClick={onClick}
      className="flex items-center gap-3 py-2 px-2 border-b border-border/10 liquid-glass-row group hover:text-primary cursor-pointer transition-colors"
    >
      <span className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-primary shrink-0 hidden xs:inline-block">
        {idx + 1}
      </span>
      
      {/* Artist Avatar Image */}
      <div className="w-8 h-8 rounded-full shrink-0 overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center relative">
        {image ? (
          <img src={image} alt={artist.name} className="w-full h-full object-cover" />
        ) : (
          <User className="h-4 w-4 text-muted-foreground/30" />
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <span className="font-mono text-xs font-semibold truncate leading-tight">
          {artist.name}
        </span>
      </div>

      <span className="w-16 text-right font-mono text-[10px] text-muted-foreground shrink-0">
        {artist.plays.toLocaleString()}
      </span>
      <span className="w-16 text-right font-mono text-[10px] text-muted-foreground shrink-0 hidden sm:inline-block">
        {(artist.ms / 3600000).toFixed(1)}h
      </span>
    </div>
  );
}
