"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { spotifyFetch } from "./spotify";
import {
  MOCK_ARTISTS,
  MOCK_TRACKS,
  MOCK_AUDIO_FEATURES,
  MOCK_RECENTLY_PLAYED,
  MOCK_PLAYLISTS,
} from "./mock-data";

export function useTopArtists(
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term",
  isDemo = false
) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["top-artists", timeRange, isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return MOCK_ARTISTS;
      }
      const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
        `/me/top/artists?time_range=${timeRange}&limit=12`,
        accessToken
      );
      return data.items || [];
    },
  });
}

export function useTopTracks(
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term",
  isDemo = false
) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["top-tracks", timeRange, isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return MOCK_TRACKS;
      }
      const data = await spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
        `/me/top/tracks?time_range=${timeRange}&limit=10`,
        accessToken
      );
      return data.items || [];
    },
  });
}

export function useAudioFeatures(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;
  const { data: topTracks } = useTopTracks("medium_term", isDemo);

  return useQuery({
    queryKey: ["audio-features", isDemo, accessToken, topTracks?.map((t) => t.id).join(",")],
    enabled: isDemo || (!!accessToken && !!topTracks && topTracks.length > 0),
    queryFn: async () => {
      if (isDemo || !accessToken || !topTracks || topTracks.length === 0) {
        return MOCK_AUDIO_FEATURES;
      }

      const trackIds = topTracks.map((t) => t.id).filter(Boolean).slice(0, 20).join(",");
      if (!trackIds) return MOCK_AUDIO_FEATURES;

      try {
        const data = await spotifyFetch<{ audio_features: (SpotifyApi.AudioFeaturesObject | null)[] }>(
          `/audio-features?ids=${encodeURIComponent(trackIds)}`,
          accessToken
        );

        const features = (data.audio_features || []).filter((f): f is SpotifyApi.AudioFeaturesObject => f !== null && f !== undefined);
        if (features.length === 0) return MOCK_AUDIO_FEATURES;

        const count = features.length;
        const avgDanceability = features.reduce((acc, f) => acc + f.danceability, 0) / count;
        const avgEnergy = features.reduce((acc, f) => acc + f.energy, 0) / count;
        const avgValence = features.reduce((acc, f) => acc + f.valence, 0) / count;
        const avgAcousticness = features.reduce((acc, f) => acc + f.acousticness, 0) / count;
        const avgInstrumentalness = features.reduce((acc, f) => acc + f.instrumentalness, 0) / count;
        const avgTempo = features.reduce((acc, f) => acc + f.tempo, 0) / count;

        // Find peaks
        let maxEnergy = -1;
        let mostEnergeticName = "Unknown";
        let maxValence = -1;
        let happiestName = "Unknown";

        features.forEach((f, idx) => {
          if (f.energy > maxEnergy) {
            maxEnergy = f.energy;
            mostEnergeticName = topTracks[idx]?.name || "Track";
          }
          if (f.valence > maxValence) {
            maxValence = f.valence;
            happiestName = topTracks[idx]?.name || "Track";
          }
        });

        let mood = "Balanced & Eclectic";
        if (avgEnergy > 0.7) mood = "High-Octane & Intense";
        else if (avgDanceability > 0.7) mood = "Groovy & Rhythm-Driven";
        else if (avgAcousticness > 0.6) mood = "Organic & Intimate";
        else if (avgValence < 0.4) mood = "Moody & Melancholic";

        return {
          danceability: avgDanceability,
          energy: avgEnergy,
          valence: avgValence,
          acousticness: avgAcousticness,
          instrumentalness: avgInstrumentalness,
          tempo: Math.round(avgTempo * 10) / 10,
          topFeaturesSummary: {
            mostEnergetic: mostEnergeticName,
            happiest: happiestName,
            avgBpm: Math.round(avgTempo),
            mood,
          },
        };
      } catch (err) {
        console.warn("Failed to fetch audio features, falling back to mock features", err);
        return MOCK_AUDIO_FEATURES;
      }
    },
  });
}

export function useRecentlyPlayed(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["recently-played", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return MOCK_RECENTLY_PLAYED;
      }
      const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
        `/me/player/recently-played?limit=6`,
        accessToken
      );
      return data.items || [];
    },
  });
}

export function usePlaylists(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playlists", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return MOCK_PLAYLISTS;
      }
      const data = await spotifyFetch<{ items: SpotifyApi.PlaylistObjectSimplified[] }>(
        `/me/playlists?limit=6`,
        accessToken
      );
      return data.items || [];
    },
  });
}
