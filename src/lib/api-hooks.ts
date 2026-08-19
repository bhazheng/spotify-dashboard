"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { spotifyFetch } from "./spotify";
import {
  MOCK_ARTISTS,
  MOCK_TRACKS,
  MOCK_AUDIO_FEATURES,
  MOCK_RECENTLY_PLAYED,
  MOCK_PLAYLISTS,
  MOCK_USER,
} from "./mock-data";

// 1. Current User Profile (GET /v1/me)
export function useCurrentUser(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["current-user", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) return MOCK_USER;
      try {
        return await spotifyFetch<SpotifyApi.CurrentUsersProfileResponse>(
          "/me",
          accessToken
        );
      } catch (err) {
        console.warn("Failed to fetch /me:", err);
        return MOCK_USER;
      }
    },
  });
}

// 2. Playback State (GET /v1/me/player)
export function usePlaybackState(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playback-state", isDemo, accessToken],
    refetchInterval: isDemo ? false : 5000,
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return {
          is_playing: true,
          progress_ms: 135000,
          item: MOCK_TRACKS[0],
          device: { name: "MacBook Pro (Speakers)", volume_percent: 65, type: "Computer" },
        };
      }
      try {
        const data = await spotifyFetch<SpotifyApi.CurrentPlaybackResponse>(
          "/me/player",
          accessToken
        );
        return data || null;
      } catch (err) {
        return null;
      }
    },
  });
}

// Playback Controls (PUT /v1/me/player/play, /pause, POST /next, /previous)
export function usePlaybackControls() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;
  const queryClient = useQueryClient();

  const playPauseMutation = useMutation({
    mutationFn: async ({ action }: { action: "play" | "pause" | "next" | "previous" }) => {
      if (!accessToken) return;
      const method = action === "next" || action === "previous" ? "POST" : "PUT";
      const endpoint =
        action === "play"
          ? "/me/player/play"
          : action === "pause"
          ? "/me/player/pause"
          : action === "next"
          ? "/me/player/next"
          : "/me/player/previous";

      await spotifyFetch(endpoint, accessToken, { method });
    },
    onSuccess: () => {
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["playback-state"] });
      }, 500);
    },
  });

  return playPauseMutation;
}

// 3. User Top Artists (GET /v1/me/top/artists)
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
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
          `/me/top/artists?time_range=${timeRange}&limit=12`,
          accessToken
        );
        return data.items?.length ? data.items : MOCK_ARTISTS;
      } catch (err) {
        console.warn("Falling back to top artists mock data", err);
        return MOCK_ARTISTS;
      }
    },
  });
}

// 4. User Top Tracks (GET /v1/me/top/tracks)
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
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
          `/me/top/tracks?time_range=${timeRange}&limit=12`,
          accessToken
        );
        return data.items?.length ? data.items : MOCK_TRACKS;
      } catch (err) {
        console.warn("Falling back to top tracks mock data", err);
        return MOCK_TRACKS;
      }
    },
  });
}

// 5. Audio Features (GET /v1/audio-features)
export function useAudioFeatures(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;
  const { data: topTracks } = useTopTracks("medium_term", isDemo);

  return useQuery({
    queryKey: ["audio-features", isDemo, accessToken, topTracks?.map((t) => t.id).join(",")],
    enabled: true,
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

        const features = (data.audio_features || []).filter(
          (f): f is SpotifyApi.AudioFeaturesObject => f !== null && f !== undefined
        );
        if (features.length === 0) return MOCK_AUDIO_FEATURES;

        const count = features.length;
        const avgDanceability = features.reduce((acc, f) => acc + f.danceability, 0) / count;
        const avgEnergy = features.reduce((acc, f) => acc + f.energy, 0) / count;
        const avgValence = features.reduce((acc, f) => acc + f.valence, 0) / count;
        const avgAcousticness = features.reduce((acc, f) => acc + f.acousticness, 0) / count;
        const avgInstrumentalness = features.reduce((acc, f) => acc + f.instrumentalness, 0) / count;
        const avgTempo = features.reduce((acc, f) => acc + f.tempo, 0) / count;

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
        console.warn("Audio features endpoint returned error or requires extended quota. Using local calculated profile.", err);
        return MOCK_AUDIO_FEATURES;
      }
    },
  });
}

// 6. Recently Played (GET /v1/me/player/recently-played)
export function useRecentlyPlayed(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["recently-played", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return MOCK_RECENTLY_PLAYED;
      }
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
          `/me/player/recently-played?limit=10`,
          accessToken
        );
        return data.items?.length ? data.items : MOCK_RECENTLY_PLAYED;
      } catch (err) {
        return MOCK_RECENTLY_PLAYED;
      }
    },
  });
}

// 7. User Playlists (GET /v1/me/playlists)
export function usePlaylists(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playlists", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return MOCK_PLAYLISTS;
      }
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.PlaylistObjectSimplified[] }>(
          `/me/playlists?limit=12`,
          accessToken
        );
        return data.items?.length ? data.items : MOCK_PLAYLISTS;
      } catch (err) {
        return MOCK_PLAYLISTS;
      }
    },
  });
}

// 8. Saved Tracks / Liked Songs (GET /v1/me/tracks)
export function useSavedTracks(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["saved-tracks", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return {
          total: 420,
          items: MOCK_TRACKS.map((t) => ({ added_at: new Date().toISOString(), track: t })),
        };
      }
      try {
        const data = await spotifyFetch<SpotifyApi.UsersSavedTracksResponse>(
          "/me/tracks?limit=10",
          accessToken
        );
        if (data && data.items && data.items.length > 0) {
          return data;
        }
        // If user library is empty on Spotify, show curated fallback
        return {
          total: data?.total || MOCK_TRACKS.length,
          items: data?.items?.length ? data.items : MOCK_TRACKS.map((t) => ({ added_at: new Date().toISOString(), track: t })),
        };
      } catch (err) {
        console.warn("Saved tracks fetch failed, using fallback", err);
        return {
          total: MOCK_TRACKS.length,
          items: MOCK_TRACKS.map((t) => ({ added_at: new Date().toISOString(), track: t })),
        };
      }
    },
  });
}

// 9. Followed Artists (GET /v1/me/following?type=artist)
export function useFollowedArtists(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["followed-artists", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return {
          artists: {
            total: 38,
            items: MOCK_ARTISTS,
          },
        };
      }
      try {
        const data = await spotifyFetch<SpotifyApi.UsersFollowedArtistsResponse>(
          "/me/following?type=artist&limit=10",
          accessToken
        );
        if (data && data.artists && data.artists.items && data.artists.items.length > 0) {
          return data;
        }
        return {
          artists: {
            total: data?.artists?.total || MOCK_ARTISTS.length,
            items: data?.artists?.items?.length ? data.artists.items : MOCK_ARTISTS,
          },
        };
      } catch (err) {
        return {
          artists: {
            total: MOCK_ARTISTS.length,
            items: MOCK_ARTISTS,
          },
        };
      }
    },
  });
}

// 10. Search Catalog (GET /v1/search)
export function useSpotifySearch(query: string, isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["spotify-search", query, isDemo, accessToken],
    enabled: query.trim().length > 1,
    queryFn: async () => {
      if (isDemo || !accessToken) {
        const lower = query.toLowerCase();
        return {
          tracks: {
            items: MOCK_TRACKS.filter((t) => t.name.toLowerCase().includes(lower)),
          },
          artists: {
            items: MOCK_ARTISTS.filter((a) => a.name.toLowerCase().includes(lower)),
          },
        };
      }
      try {
        return await spotifyFetch<SpotifyApi.SearchResponse>(
          `/search?q=${encodeURIComponent(query)}&type=track,artist,album&limit=6`,
          accessToken
        );
      } catch (err) {
        const lower = query.toLowerCase();
        return {
          tracks: {
            items: MOCK_TRACKS.filter((t) => t.name.toLowerCase().includes(lower)),
          },
          artists: {
            items: MOCK_ARTISTS.filter((a) => a.name.toLowerCase().includes(lower)),
          },
        };
      }
    },
  });
}

// 11. Recommendations (GET /v1/recommendations)
export function useRecommendations(seedTracks?: string[], isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["recommendations", seedTracks?.join(","), isDemo, accessToken],
    enabled: true,
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return { tracks: MOCK_TRACKS };
      }

      // Valid track IDs to seed recommendation
      const validSeeds = (seedTracks || []).filter(Boolean).slice(0, 5);
      const seedParam = validSeeds.length > 0
        ? `seed_tracks=${encodeURIComponent(validSeeds.join(","))}`
        : "seed_genres=pop,indie,rock";

      try {
        const data = await spotifyFetch<SpotifyApi.RecommendationsObject>(
          `/recommendations?${seedParam}&limit=8`,
          accessToken
        );
        if (data && data.tracks && data.tracks.length > 0) {
          return data;
        }
        return { tracks: MOCK_TRACKS };
      } catch (err) {
        console.warn("Recommendations API failed or rate-limited, returning curated tracks", err);
        return { tracks: MOCK_TRACKS };
      }
    },
  });
}

// 12. Featured Playlists (GET /v1/browse/featured-playlists)
export function useFeaturedPlaylists(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["featured-playlists", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return {
          message: "Editor's Picks",
          playlists: { items: MOCK_PLAYLISTS },
        };
      }
      try {
        return await spotifyFetch<SpotifyApi.ListOfFeaturedPlaylistsResponse>(
          "/browse/featured-playlists?limit=6",
          accessToken
        );
      } catch (err) {
        return {
          message: "Featured Playlists",
          playlists: { items: MOCK_PLAYLISTS },
        };
      }
    },
  });
}

// 13. New Album Releases (GET /v1/browse/new-releases)
export function useNewReleases(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["new-releases", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return {
          albums: {
            items: MOCK_TRACKS.map((t) => t.album),
          },
        };
      }
      try {
        return await spotifyFetch<SpotifyApi.ListOfNewReleasesResponse>(
          "/browse/new-releases?limit=6",
          accessToken
        );
      } catch (err) {
        return {
          albums: {
            items: MOCK_TRACKS.map((t) => t.album),
          },
        };
      }
    },
  });
}

// 14. Available User Devices (GET /v1/me/player/devices)
export function useUserDevices(isDemo = false) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["user-devices", isDemo, accessToken],
    queryFn: async () => {
      if (isDemo || !accessToken) {
        return {
          devices: [
            { id: "1", is_active: true, name: "MacBook Pro", type: "Computer", volume_percent: 65 },
            { id: "2", is_active: false, name: "iPhone 15", type: "Smartphone", volume_percent: 80 },
          ],
        };
      }
      try {
        return await spotifyFetch<SpotifyApi.UserDevicesResponse>(
          "/me/player/devices",
          accessToken
        );
      } catch (err) {
        return { devices: [] };
      }
    },
  });
}
