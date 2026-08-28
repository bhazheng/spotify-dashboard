"use client";

import React, { useState, useEffect, useRef } from "react";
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

export const ArtistRowItem = React.memo(
  function ArtistRowItem({ artist, idx, accessToken, onClick }: ArtistRowProps) {
    const [image, setImage] = useState<string | undefined>(artist.imageUrl);
    const [visible, setVisible] = useState(idx < 10); // Top 10 load immediately
    const rowRef = useRef<HTMLDivElement>(null);

    // Sync image state if prop changes
    useEffect(() => {
      if (artist.imageUrl && artist.imageUrl !== image) {
        setImage(artist.imageUrl);
      }
    }, [artist.imageUrl]);

    // IntersectionObserver: trigger image fetch when row scrolls into view
    useEffect(() => {
      if (visible || idx < 10) return;

      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        },
        { rootMargin: "100px" }
      );

      if (rowRef.current) observer.observe(rowRef.current);

      return () => observer.disconnect();
    }, [idx, visible]);

    // Fetch artist image only when visible and not yet loaded
    useEffect(() => {
      if (image || !visible) return;
      let isMounted = true;

      // Stagger by index to spread requests smoothly
      const delay = idx < 10 ? idx * 150 : Math.min(idx * 80, 4000);
      const timer = setTimeout(async () => {
        try {
          const res = await fetch(
            `/api/spotify/artist-image?artist=${encodeURIComponent(artist.name)}`,
            accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}
          );
          if (res.ok && isMounted) {
            const details = await res.json();
            if (details?.imageUrl) {
              setImage(details.imageUrl);
            }
          }
        } catch (e) {
          // fail silently
        }
      }, delay);

      return () => {
        isMounted = false;
        clearTimeout(timer);
      };
    }, [artist.name, accessToken, image, visible, idx]);

    return (
      <div
        ref={rowRef}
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
  },
  (prev, next) =>
    prev.idx === next.idx &&
    prev.artist.name === next.artist.name &&
    prev.artist.plays === next.artist.plays &&
    prev.artist.ms === next.artist.ms &&
    prev.artist.imageUrl === next.artist.imageUrl
);
