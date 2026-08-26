"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { spotifyFetch } from "./spotify";

// Helper to construct authorized fetch headers
function getAuthHeaders(accessToken?: string): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

// 1. Current User Profile (GET /api/spotify/me)
export function useCurrentUser() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["current-user", isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      try {
        const res = await fetch("/api/spotify/me", {
          headers: getAuthHeaders(accessToken),
        });
        if (res.ok) {
          const json = await res.json();
          if (json) return json as SpotifyApi.CurrentUsersProfileResponse;
        }
      } catch {
        // ignore
      }

      if (accessToken) {
        try {
          return await spotifyFetch<SpotifyApi.CurrentUsersProfileResponse>("/me", accessToken);
        } catch {
          // ignore
        }
      }
      return null;
    },
  });
}

// 2. Playback State (GET /api/spotify/player)
export function usePlaybackState() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playback-state", isLoggedIn, accessToken],
    enabled: isLoggedIn,
    refetchInterval: 5000,
    queryFn: async () => {
      try {
        const res = await fetch("/api/spotify/player", {
          headers: getAuthHeaders(accessToken),
        });
        if (res.ok) {
          const data = await res.json();
          return (data || null) as SpotifyApi.CurrentPlaybackResponse | null;
        }
      } catch {
        // ignore
      }

      if (accessToken) {
        try {
          const data = await spotifyFetch<SpotifyApi.CurrentPlaybackResponse>("/me/player", accessToken);
          return data || null;
        } catch {
          // ignore
        }
      }
      return null;
    },
  });
}

// Playback Controls (POST /api/spotify/player)
export function usePlaybackControls() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ action }: { action: "play" | "pause" | "next" | "previous" }) => {
      if (!isLoggedIn) return;
      try {
        await fetch("/api/spotify/player", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(accessToken),
          },
          body: JSON.stringify({ action }),
        });
      } catch {
        if (accessToken) {
          const method = action === "next" || action === "previous" ? "POST" : "PUT";
          const endpoint =
            action === "play"
              ? "/me/player/play"
              : action === "pause"
              ? "/me/player/pause"
              : action === "next"
              ? "/me/player/next"
              : "/me/player/previous";
          await spotifyFetch(endpoint, accessToken, { method }).catch(() => {});
        }
      }
    },
    onSuccess: () => {
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["playback-state"] });
      }, 500);
    },
  });
}

// 3. User Top Artists (GET /api/spotify/top-artists)
export function useTopArtists(
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term"
) {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["top-artists", timeRange, isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      try {
        const res = await fetch(`/api/spotify/top-artists?time_range=${timeRange}&limit=50`, {
          headers: getAuthHeaders(accessToken),
        });
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items.length > 0) return items as SpotifyApi.ArtistObjectFull[];
        }
      } catch {
        // ignore
      }

      if (accessToken) {
        try {
          const data = await spotifyFetch<{ items: SpotifyApi.ArtistObjectFull[] }>(
            `/me/top/artists?time_range=${timeRange}&limit=50`,
            accessToken
          );
          return data?.items || [];
        } catch {
          // ignore
        }
      }
      return [];
    },
  });
}

// 4. User Top Tracks (GET /api/spotify/top-tracks)
export function useTopTracks(
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term"
) {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["top-tracks", timeRange, isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      try {
        const res = await fetch(`/api/spotify/top-tracks?time_range=${timeRange}&limit=50`, {
          headers: getAuthHeaders(accessToken),
        });
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items.length > 0) return items as SpotifyApi.TrackObjectFull[];
        }
      } catch {
        // ignore
      }

      if (accessToken) {
        try {
          const data = await spotifyFetch<{ items: SpotifyApi.TrackObjectFull[] }>(
            `/me/top/tracks?time_range=${timeRange}&limit=50`,
            accessToken
          );
          return data?.items || [];
        } catch {
          // ignore
        }
      }
      return [];
    },
  });
}

// 5. Recently Played (GET /api/spotify/recently-played)
export function useRecentlyPlayed() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["recently-played", isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      try {
        const res = await fetch("/api/spotify/recently-played", {
          headers: getAuthHeaders(accessToken),
        });
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items.length > 0) return items as SpotifyApi.PlayHistoryObject[];
        }
      } catch {
        // ignore
      }

      if (accessToken) {
        try {
          const data = await spotifyFetch<{ items: SpotifyApi.PlayHistoryObject[] }>(
            "/me/player/recently-played?limit=50",
            accessToken
          );
          return data?.items || [];
        } catch {
          // ignore
        }
      }
      return [];
    },
  });
}

// 6. User Playlists (GET /api/spotify/playlists with Direct Fallback)
export function usePlaylists() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["playlists", isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      // 1. Try internal proxy route
      try {
        const res = await fetch("/api/spotify/playlists", {
          headers: getAuthHeaders(accessToken),
        });
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items.length > 0) return items as SpotifyApi.PlaylistObjectSimplified[];
        }
      } catch {
        // ignore
      }

      // 2. Direct Spotify API fetch fallback
      if (accessToken) {
        try {
          const data = await spotifyFetch<{ items: SpotifyApi.PlaylistObjectSimplified[] }>(
            "/me/playlists?limit=50",
            accessToken
          );
          return data?.items || [];
        } catch {
          // ignore
        }
      }
      return [];
    },
  });
}

// 7. Saved Tracks / Liked Songs (GET /v1/me/tracks)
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

// 8. Followed Artists (GET /v1/me/following?type=artist)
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

// 9. Search Catalog (GET /v1/search)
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

// 10. Recommendations (Discovery based on Top Artists/Tracks)
export function useRecommendations(seedTracks?: string[]) {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;
  const { data: topTracks = [] } = useTopTracks("short_term");

  return useQuery({
    queryKey: ["recommendations", seedTracks?.join(","), accessToken, topTracks.length],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { tracks: [] };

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

// 11. Featured Playlists (GET /browse/featured-playlists with Search Fallback)
export function useFeaturedPlaylists() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["featured-playlists", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { message: "Featured Playlists", playlists: { items: [] } };
      try {
        const data = await spotifyFetch<SpotifyApi.ListOfFeaturedPlaylistsResponse>(
          "/browse/featured-playlists?limit=20",
          accessToken
        );
        if (data?.playlists?.items?.length) return data;
      } catch {
        // Fallback to searching top curated Spotify playlists if browse is restricted
        try {
          const searchRes = await spotifyFetch<any>(
            `/search?q=top%20hits%20OR%20today%20top&type=playlist&limit=20`,
            accessToken
          );
          if (searchRes?.playlists?.items?.length) {
            return {
              message: "Editor's Picks",
              playlists: { items: searchRes.playlists.items },
            } as any;
          }
        } catch {
          // ignore
        }
      }
      return { message: "Featured Playlists", playlists: { items: [] } };
    },
  });
}

// 12. New Album Releases (GET /browse/new-releases with Search Fallback)
export function useNewReleases() {
  const { data: session } = useSession();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["new-releases", accessToken],
    enabled: !!accessToken,
    queryFn: async () => {
      if (!accessToken) return { albums: { items: [] } };
      try {
        const data = await spotifyFetch<SpotifyApi.ListOfNewReleasesResponse>(
          "/browse/new-releases?limit=20",
          accessToken
        );
        if (data?.albums?.items?.length) return data;
      } catch {
        // Fallback to searching new releases
        try {
          const searchRes = await spotifyFetch<any>(
            `/search?q=tag:new&type=album&limit=20`,
            accessToken
          );
          if (searchRes?.albums?.items?.length) {
            return { albums: { items: searchRes.albums.items } } as any;
          }
        } catch {
          // ignore
        }
      }
      return { albums: { items: [] } };
    },
  });
}

// 13. Server-Calculated Live Telemetry Studio (GET /api/spotify/telemetry)
export function useLiveTelemetry(timeRange: "short_term" | "medium_term" | "long_term" = "medium_term") {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["live-telemetry", timeRange, isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      const res = await fetch(`/api/spotify/telemetry?time_range=${timeRange}`, {
        headers: getAuthHeaders(accessToken),
      });
      if (!res.ok) {
        const errorJson = await res.json().catch(() => ({}));
        const err = new Error(errorJson.message || `Server Telemetry Error: ${res.status}`);
        (err as any).statusCode = res.status;
        (err as any).details = errorJson;
        throw err;
      }
      return await res.json();
    },
  });
}

// 14. Server-Calculated Live Genre Spectrum (GET /api/spotify/genres)
export function useLiveGenres(timeRange: "short_term" | "medium_term" | "long_term" = "medium_term") {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ["live-genres", timeRange, isLoggedIn, accessToken],
    enabled: isLoggedIn,
    queryFn: async () => {
      const res = await fetch(`/api/spotify/genres?time_range=${timeRange}`, {
        headers: getAuthHeaders(accessToken),
      });
      if (!res.ok) {
        const errorJson = await res.json().catch(() => ({}));
        const err = new Error(errorJson.message || `Server Genres Error: ${res.status}`);
        (err as any).statusCode = res.status;
        (err as any).details = errorJson;
        throw err;
      }
      return await res.json();
    },
  });
}
