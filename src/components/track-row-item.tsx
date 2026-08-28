"use client";

import React, { useState, useEffect, useRef } from "react";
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

export const TrackRowItem = React.memo(
  function TrackRowItem({ track, idx, accessToken, onClick }: TrackRowProps) {
    const [image, setImage] = useState<string | undefined>(track.albumImageUrl);
    const [visible, setVisible] = useState(idx < 10); // Top 10 load immediately
    const rowRef = useRef<HTMLDivElement>(null);

    // Sync state if prop changes
    useEffect(() => {
      if (track.albumImageUrl && track.albumImageUrl !== image) {
        setImage(track.albumImageUrl);
      }
    }, [track.albumImageUrl]);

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
        { rootMargin: "150px" }
      );

      if (rowRef.current) observer.observe(rowRef.current);

      return () => observer.disconnect();
    }, [idx, visible]);

    // Fetch track album art only when visible and not yet loaded
    useEffect(() => {
      if (image || !visible) return;
      let isMounted = true;

      // Stagger by index to spread requests smoothly
      const delay = idx < 10 ? idx * 120 : Math.min(idx * 60, 3000);
      const timer = setTimeout(async () => {
        try {
          const rawUri = track.uri || "";
          const cleanId = rawUri.replace("spotify:track:", "").trim();

          // 1. If 22-char Spotify ID is available, call track-preview with id
          if (cleanId && cleanId.length === 22 && !cleanId.startsWith("local:")) {
            const res = await fetch(
              `/api/spotify/track-preview?id=${encodeURIComponent(cleanId)}`,
              accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}
            );
            if (res.ok && isMounted) {
              const data = await res.json();
              if (data?.albumImageUrl) {
                setImage(data.albumImageUrl);
                updateEnrichedTracks([data]);
              }
            }
          } else if (track.name && track.artist) {
            // 2. Fallback to /api/spotify/track-preview search
            const res = await fetch(
              `/api/spotify/track-preview?track=${encodeURIComponent(track.name)}&artist=${encodeURIComponent(track.artist)}`,
              accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}
            );
            if (res.ok && isMounted) {
              const result = await res.json();
              if (result?.albumImageUrl) {
                setImage(result.albumImageUrl);
              }
            }
          }
        } catch (e) {
          // Handled silently
        }
      }, delay);

      return () => {
        isMounted = false;
        clearTimeout(timer);
      };
    }, [track.uri, track.name, track.artist, accessToken, image, visible, idx]);

    return (
      <div
        ref={rowRef}
        onClick={onClick}
        className="flex items-center gap-3 py-2 px-2 border-b border-border/10 liquid-glass-row group hover:text-accent transition-colors cursor-pointer"
      >
        <span className="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent shrink-0 hidden xs:inline-block">
          {idx + 1}
        </span>
        
        {/* Track Album Art Image */}
        <div className="w-8 h-8 rounded shrink-0 overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center relative shadow-sm">
          {image ? (
            <img src={image} alt={track.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
          ) : (
            <Disc3 className="h-4 w-4 text-muted-foreground/30 animate-spin-slow" />
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <span className="font-mono text-xs font-semibold truncate leading-tight group-hover:text-primary transition-colors">
            {track.name}
          </span>
          <span className="font-mono text-[9px] text-muted-foreground truncate">
            {track.artist}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-bold text-primary w-16 text-right">
            {track.plays.toLocaleString()}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground/80 w-16 text-right hidden sm:inline-block">
            {(track.ms / 3600000).toFixed(1)}h
          </span>
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.idx === next.idx &&
    prev.track.name === next.track.name &&
    prev.track.plays === next.track.plays &&
    prev.track.ms === next.track.ms &&
    prev.track.albumImageUrl === next.track.albumImageUrl &&
    prev.track.uri === next.track.uri
);
