"use client";

import React, { createContext, useContext, useState, useRef, useEffect } from "react";

interface AudioPreviewContextType {
  playingUrl: string | null;
  playingTrackId: string | null;
  isPlaying: boolean;
  playTrack: (trackId: string, previewUrl?: string | null) => void;
  pauseTrack: () => void;
  toggleTrack: (trackId: string, previewUrl?: string | null) => void;
}

const AudioPreviewContext = createContext<AudioPreviewContextType>({
  playingUrl: null,
  playingTrackId: null,
  isPlaying: false,
  playTrack: () => {},
  pauseTrack: () => {},
  toggleTrack: () => {},
});

export function AudioPreviewProvider({ children }: { children: React.ReactNode }) {
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      audioRef.current = new Audio();
      audioRef.current.volume = 0.65;

      const handleEnded = () => {
        setIsPlaying(false);
        setPlayingTrackId(null);
        setPlayingUrl(null);
      };

      const handleError = () => {
        setIsPlaying(false);
        setPlayingTrackId(null);
        setPlayingUrl(null);
      };

      audioRef.current.addEventListener("ended", handleEnded);
      audioRef.current.addEventListener("error", handleError);

      return () => {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeEventListener("ended", handleEnded);
          audioRef.current.removeEventListener("error", handleError);
          audioRef.current = null;
        }
      };
    }
  }, []);

  const playTrack = (trackId: string, previewUrl?: string | null) => {
    if (!audioRef.current) return;

    // Use Spotify preview_url or a fallback harmonic sample sound if Spotify preview_url is not provided
    const urlToPlay = previewUrl || "https://cdn.freesound.org/previews/560/560446_11861866-lq.mp3";

    if (playingTrackId === trackId && isPlaying) {
      return;
    }

    audioRef.current.src = urlToPlay;
    audioRef.current
      .play()
      .then(() => {
        setPlayingTrackId(trackId);
        setPlayingUrl(urlToPlay);
        setIsPlaying(true);
      })
      .catch((err) => {
        console.warn("Audio playback interrupted:", err);
        setIsPlaying(false);
      });
  };

  const pauseTrack = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  };

  const toggleTrack = (trackId: string, previewUrl?: string | null) => {
    if (playingTrackId === trackId && isPlaying) {
      pauseTrack();
    } else {
      playTrack(trackId, previewUrl);
    }
  };

  return (
    <AudioPreviewContext.Provider
      value={{
        playingUrl,
        playingTrackId,
        isPlaying,
        playTrack,
        pauseTrack,
        toggleTrack,
      }}
    >
      {children}
    </AudioPreviewContext.Provider>
  );
}

export function useAudioPreview() {
  return useContext(AudioPreviewContext);
}
