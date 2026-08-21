"use client";

import React, { useState, useEffect } from "react";
import { Disc3 } from "lucide-react";
import { updateEnrichedTracks } from "@/lib/vault-db";
import { spotifyFetch } from "@/lib/spotify";

interface TrackRowProps {
  track: {
    name: string;
    artist: string;
    plays: number;
    ms: number;
    uri?: string;
    albumImageUrl?: string;
  };
  idx: number;
  accessToken?: string;
  onClick?: () => void;
}

export function TrackRowItem({ track, idx, accessToken, onClick }: TrackRowProps) {
  const [image, setImage] = useState<string | undefined>(track.albumImageUrl);

  useEffect(() => {
    // Only auto-fetch for top 10 rows on initial view to avoid 100 simultaneous calls
    // The rest can be synced in bulk via the 50-track batch Enrichment Engine
    if (image || !accessToken || !track.uri || !track.uri.startsWith("spotify:track:") || idx >= 10) return;
    let isMounted = true;

    const timer = setTimeout(async () => {
      try {
        const id = track.uri!.replace("spotify:track:", "");
        const data = await spotifyFetch<any>(`/tracks/${id}`, accessToken);
        
        if (data) {
          const imgUrl = data.album?.images?.[0]?.url;
          if (imgUrl && isMounted) {
            setImage(imgUrl);
            updateEnrichedTracks([data]);
          }
        }
      } catch (e) {
        // Handled by global queue / rate limiter
      }
    }, idx * 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [track.uri, accessToken, image, idx]);

  return (
    <div
      onClick={onClick}
      className="flex items-center gap-3 py-2 px-2 border-b border-border/10 liquid-glass-row group hover:text-accent transition-colors cursor-pointer"
    >
      <span className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent shrink-0 hidden xs:inline-block">
        {idx + 1}
      </span>
      
      {/* Track Album Art Image */}
      <div className="w-8 h-8 rounded shrink-0 overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center relative">
        {image ? (
          <img src={image} alt={track.name} className="w-full h-full object-cover" />
        ) : (
          <Disc3 className="h-4 w-4 text-muted-foreground/30" />
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <span className="font-mono text-xs font-semibold truncate leading-tight">
          {track.name}
        </span>
        <span className="font-mono text-[9px] text-muted-foreground truncate">
          {track.artist}
        </span>
      </div>

      <span className="w-16 text-right font-mono text-[10px] text-muted-foreground shrink-0">
        {track.plays.toLocaleString()}
      </span>
      <span className="w-16 text-right font-mono text-[10px] text-muted-foreground shrink-0 hidden sm:inline-block">
        {(track.ms / 3600000).toFixed(1)}h
      </span>
    </div>
  );
}
