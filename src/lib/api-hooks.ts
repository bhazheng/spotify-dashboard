"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { spotifyFetch } from "./spotify";

// 1. Current User Profile (GET /v1/me)
export function useCurrentUser() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["current-user", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return null;
      try {
        return await spotifyFetch<SpotifyApi.CurrentUsersProfileResponse>(
          "/me",
          accessToken
        );
      } catch {
        return null;
      }
    },
  });
}

// 2. Playback State (GET /v1/me/player)
export function usePlaybackState() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playback-state", accessToken],
    enabled: !!accessToken,
    refetchInterval: 5000,
    queryFn: async () => {
      if (!accessToken) return null;
      try {
        const data = await spotifyFetch<SpotifyApi.CurrentPlaybackResponse>(
          "/me/player",
          accessToken
        );
        return data || null;
      } catch {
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

  return useMutation({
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
}

// 3. User Top Artists (GET /v1/me/top/artists)
export function useTopArtists(
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term"
) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["top-artists", timeRange, accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return [];
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
          `/me/top/artists?time_range=${timeRange}&limit=50`,
          accessToken
        );
        return data.items || [];
      } catch {
        return [];
      }
    },
  });
}

// 4. User Top Tracks (GET /v1/me/top/tracks)
export function useTopTracks(
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term"
) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["top-tracks", timeRange, accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return [];
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
          `/me/top/tracks?time_range=${timeRange}&limit=50`,
          accessToken
        );
        return data.items || [];
      } catch {
        return [];
      }
    },
  });
}



// 6. Recently Played (GET /v1/me/player/recently-played)
export function useRecentlyPlayed() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["recently-played", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return [];
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
          `/me/player/recently-played?limit=50`,
          accessToken
        );
        return data.items || [];
      } catch {
        return [];
      }
    },
  });
}

// 7. User Playlists (GET /v1/me/playlists)
export function usePlaylists() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playlists", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return [];
      try {
        const data = await spotifyFetch<{ items: SpotifyApi.PlaylistObjectSimplified[] }>(
          `/me/playlists?limit=50`,
          accessToken
        );
        return data.items || [];
      } catch {
        return [];
      }
    },
  });
}

// 8. Saved Tracks / Liked Songs (GET /v1/me/tracks)
export function useSavedTracks() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["saved-tracks", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { total: 0, items: [] };
      try {
        const data = await spotifyFetch<SpotifyApi.UsersSavedTracksResponse>(
          "/me/tracks?limit=50",
          accessToken
        );
        return data || { total: 0, items: [] };
      } catch {
        return { total: 0, items: [] };
      }
    },
  });
}

// 9. Followed Artists (GET /v1/me/following?type=artist)
export function useFollowedArtists() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["followed-artists", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { artists: { total: 0, items: [] } };
      try {
        const data = await spotifyFetch<SpotifyApi.UsersFollowedArtistsResponse>(
          "/me/following?type=artist&limit=50",
          accessToken
        );
        return data || { artists: { total: 0, items: [] } };
      } catch {
        return { artists: { total: 0, items: [] } };
      }
    },
  });
}

// 10. Search Catalog (GET /v1/search)
export function useSpotifySearch(query: string) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["spotify-search", query, accessToken],
    enabled: !!accessToken && query.trim().length > 1,
    queryFn: async () => {
      if (!accessToken) return { tracks: { items: [] }, artists: { items: [] } };
      try {
        return await spotifyFetch<SpotifyApi.SearchResponse>(
          `/search?q=${encodeURIComponent(query)}&type=track,artist,album&limit=20`,
          accessToken
        );
      } catch {
        return { tracks: { items: [] }, artists: { items: [] } };
      }
    },
  });
}

// 11. Recommendations (Spotify Search Discovery based on Top Artists/Tracks)
export function useRecommendations(seedTracks?: string[]) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;
  const { data: topTracks = [] } = useTopTracks("short_term");

  return useQuery({
    queryKey: ["recommendations", seedTracks?.join(","), accessToken, topTracks.length],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { tracks: [] };

      // Discover real tracks based on user's current top artist rotation
      const seedArtist = topTracks[0]?.artists?.[0]?.name;
      const searchQuery = seedArtist
        ? `artist:${encodeURIComponent(seedArtist)}`
        : `tag:new%20genre:pop%20OR%20genre:indie`;

      try {
        const searchData = await spotifyFetch<SpotifyApi.SearchResponse>(
          `/search?q=${searchQuery}&type=track&limit=24`,
          accessToken
        );
        if (searchData && searchData.tracks && searchData.tracks.items.length > 0) {
          return { tracks: searchData.tracks.items };
        }
      } catch {
        // Return empty tracks if search fails
      }

      return { tracks: [] };
    },
  });
}

// 12. Featured Playlists (GET /v1/browse/featured-playlists)
export function useFeaturedPlaylists() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["featured-playlists", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { message: "Featured Playlists", playlists: { items: [] } };
      try {
        return await spotifyFetch<SpotifyApi.ListOfFeaturedPlaylistsResponse>(
          "/browse/featured-playlists?limit=50",
          accessToken
        );
      } catch {
        return { message: "Featured Playlists", playlists: { items: [] } };
      }
    },
  });
}

// 13. New Album Releases (GET /v1/browse/new-releases)
export function useNewReleases() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["new-releases", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { albums: { items: [] } };
      try {
        return await spotifyFetch<SpotifyApi.ListOfNewReleasesResponse>(
          "/browse/new-releases?limit=50",
          accessToken
        );
      } catch {
        return { albums: { items: [] } };
      }
    },
  });
}

// 14. Available User Devices (GET /v1/me/player/devices)
export function useUserDevices() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["user-devices", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { devices: [] };
      try {
        return await spotifyFetch<SpotifyApi.UserDevicesResponse>(
          "/me/player/devices",
          accessToken
        );
      } catch {
        return { devices: [] };
      }
    },
  });
}
