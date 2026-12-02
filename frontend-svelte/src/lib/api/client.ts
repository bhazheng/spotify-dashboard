import type {
  AnalyticsMetricType,
  MLModelType,
  AuthSessionResponse,
  EnrichedTrackPayload,
  LiveGenresResponse,
  LiveTelemetryResponse,
  SpotifyArtist,
  SpotifyFollowedArtistsResponse,
  SpotifyPlaybackState,
  SpotifyPlayHistoryItem,
  SpotifyPlaylistSimplified,
  SpotifyRecommendationsResponse,
  SpotifySavedTracksResponse,
  SpotifySearchResponse,
  SpotifyTrack,
  SpotifyUserProfile,
  TimeRange,
  VaultStats,
  ArtistSummary,
  TrackSummary,
  TrackDiveResult,
  AlbumDiveResult,
  ArtistDiveResult
} from '$lib/types';

export interface ApiErrorDetails {
  error?: string;
  message?: string;
  statusCode?: number;
  [key: string]: unknown;
}

export class ApiError extends Error {
  statusCode: number;
  endpoint: string;
  details: ApiErrorDetails;

  constructor(
    message: string,
    statusCode: number,
    endpoint: string,
    details: ApiErrorDetails = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.endpoint = endpoint;
    this.details = details;
  }
}

interface RestEnvelope<T> {
  success?: boolean;
  data?: T;
  error?: string | { message?: string };
  message?: string;
}

function unwrapRestPayload<T>(raw: unknown): T {
  if (raw && typeof raw === 'object' && 'success' in raw && 'data' in raw) {
    const env = raw as RestEnvelope<T>;
    if (env.success && env.data !== undefined) {
      return env.data;
    }
  }
  return raw as T;
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit & { accessToken?: string | null } = {}
): Promise<T> {
  const { accessToken, headers: initHeaders, ...rest } = options;
  const headers = new Headers(initHeaders);
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (rest.body && !headers.has('Content-Type') && typeof rest.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(endpoint, {
    credentials: 'include',
    ...rest,
    headers
  });

  if (!res.ok) {
    let details: ApiErrorDetails = {};
    try {
      details = (await res.json()) as ApiErrorDetails;
    } catch {
      // ignore non-json error bodies
    }
    const message =
      (typeof details.message === 'string' && details.message) ||
      (typeof details.error === 'string' && details.error) ||
      `Request failed with HTTP ${res.status}`;
    throw new ApiError(message, res.status, endpoint, details);
  }

  if (res.status === 204 || res.headers.get('content-length') === '0') {
    return null as unknown as T;
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null as unknown as T;
  }

  const json = await res.json();
  return unwrapRestPayload<T>(json);
}

async function spotifyDirectFetch<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const url = path.startsWith('http')
    ? path
    : `https://api.spotify.com/v1${path.startsWith('/') ? path : `/${path}`}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  if (!res.ok) {
    let message = `Spotify API error: ${res.status} ${res.statusText}`;
    let details: ApiErrorDetails = {};
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json.error?.message) {
        message = json.error.message;
      }
      details = { error: 'Spotify API Error', message };
    } catch {
      // ignore
    }
    throw new ApiError(message, res.status, url, details);
  }

  if (res.status === 204 || res.headers.get('content-length') === '0') {
    return null as unknown as T;
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null as unknown as T;
  }

  return (await res.json()) as T;
}

/**
 * Sequential staggered queue runner (AGENTS.md Rule #4):
 * Executes async loaders one by one with a micro-delay between requests
 * to prevent edge isolate CPU limit exhaustion.
 */
export async function runStaggeredQueue<T>(
  tasks: Array<() => Promise<T>>,
  delayMs = 150,
  onStep?: (index: number, result: T) => void,
  signal?: AbortSignal
): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < tasks.length; i++) {
    if (signal?.aborted) break;
    const res = await tasks[i]();
    results.push(res);
    onStep?.(i, res);
    if (i < tasks.length - 1 && delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return results;
}

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, String(val));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

/* ===== Auth Endpoints (/api/auth/*) ===== */
export const authApi = {
  async getSession(): Promise<AuthSessionResponse | null> {
    try {
      const res = await fetch('/api/auth/session', { credentials: 'include' });
      if (!res.ok) return null;
      const data = (await res.json()) as AuthSessionResponse | null;
      return data;
    } catch {
      return null;
    }
  },

  getSignInUrl(callbackUrl = '/'): string {
    return `/api/auth/signin/spotify?callbackUrl=${encodeURIComponent(callbackUrl)}`;
  },

  async signOut(): Promise<void> {
    try {
      const csrfRes = await fetch('/api/auth/csrf', { credentials: 'include' });
      const csrfData = (await csrfRes.json().catch(() => ({}))) as { csrfToken?: string };
      if (csrfData.csrfToken) {
        await fetch('/api/auth/signout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            csrfToken: csrfData.csrfToken,
            callbackUrl: '/'
          })
        });
        return;
      }
    } catch {
      // fall through to GET signout
    }
    window.location.href = '/api/auth/signout';
  }
};

/* ===== Spotify Live API Endpoints (/api/spotify/*) ===== */
export const spotifyApi = {
  async getMe(accessToken?: string | null): Promise<SpotifyUserProfile | null> {
    if (accessToken) {
      try {
        return await spotifyDirectFetch<SpotifyUserProfile>('/me', accessToken);
      } catch {
        // fallback to server route
      }
    }
    return apiFetch<SpotifyUserProfile | null>('/api/spotify/me', { accessToken }).catch(() => null);
  },

  async getPlaybackState(accessToken?: string | null): Promise<SpotifyPlaybackState | null> {
    try {
      const data = await apiFetch<SpotifyPlaybackState | null>('/api/spotify/player', { accessToken });
      if (data?.item) return data;
    } catch {
      // fallback
    }
    if (accessToken) {
      return spotifyDirectFetch<SpotifyPlaybackState | null>('/me/player', accessToken).catch(() => null);
    }
    return null;
  },

  async controlPlayback(
    action: 'play' | 'pause' | 'next' | 'previous',
    accessToken?: string | null
  ): Promise<void> {
    if (accessToken) {
      const endpoint =
        action === 'play'
          ? '/me/player/play'
          : action === 'pause'
            ? '/me/player/pause'
            : action === 'next'
              ? '/me/player/next'
              : '/me/player/previous';
      const method = action === 'next' || action === 'previous' ? 'POST' : 'PUT';
      await spotifyDirectFetch(endpoint, accessToken, { method }).catch(() => {});
      return;
    }
    await apiFetch('/api/spotify/player', {
      method: 'POST',
      body: JSON.stringify({ action })
    }).catch(() => {});
  },

  async getTopArtists(
    timeRange: TimeRange = 'medium_term',
    limit = 50,
    accessToken?: string | null
  ): Promise<SpotifyArtist[]> {
    if (accessToken) {
      try {
        const res = await spotifyDirectFetch<{ items: SpotifyArtist[] }>(
          `/me/top/artists?time_range=${timeRange}&limit=${Math.min(limit, 50)}`,
          accessToken
        );
        return res?.items || [];
      } catch (err) {
        if (err instanceof ApiError && err.statusCode === 401) throw err;
      }
    }
    const items = await apiFetch<SpotifyArtist[]>(
      `/api/spotify/top-artists${buildQueryString({ time_range: timeRange, limit })}`,
      { accessToken }
    );
    return Array.isArray(items) ? items : [];
  },

  async getTopTracks(
    timeRange: TimeRange = 'medium_term',
    limit = 50,
    accessToken?: string | null
  ): Promise<SpotifyTrack[]> {
    if (accessToken) {
      try {
        const res = await spotifyDirectFetch<{ items: SpotifyTrack[] }>(
          `/me/top/tracks?time_range=${timeRange}&limit=${Math.min(limit, 50)}`,
          accessToken
        );
        return res?.items || [];
      } catch (err) {
        if (err instanceof ApiError && err.statusCode === 401) throw err;
      }
    }
    const items = await apiFetch<SpotifyTrack[]>(
      `/api/spotify/top-tracks${buildQueryString({ time_range: timeRange, limit })}`,
      { accessToken }
    );
    return Array.isArray(items) ? items : [];
  },

  async getRecentlyPlayed(accessToken?: string | null): Promise<SpotifyPlayHistoryItem[]> {
    if (accessToken) {
      try {
        const res = await spotifyDirectFetch<{ items: SpotifyPlayHistoryItem[] }>(
          '/me/player/recently-played?limit=50',
          accessToken
        );
        return res?.items || [];
      } catch {
        // fallback
      }
    }
    const items = await apiFetch<SpotifyPlayHistoryItem[]>('/api/spotify/recently-played', {
      accessToken
    }).catch(() => []);
    return Array.isArray(items) ? items : [];
  },

  async getPlaylists(accessToken?: string | null): Promise<SpotifyPlaylistSimplified[]> {
    if (accessToken) {
      try {
        const res = await spotifyDirectFetch<{ items: SpotifyPlaylistSimplified[] }>(
          '/me/playlists?limit=50',
          accessToken
        );
        return res?.items || [];
      } catch {
        // fallback
      }
    }
    const items = await apiFetch<SpotifyPlaylistSimplified[]>('/api/spotify/playlists', {
      accessToken
    }).catch(() => []);
    return Array.isArray(items) ? items : [];
  },

  async createPlaylist(
    payload: { name: string; description?: string; trackUris?: string[]; isPublic?: boolean },
    accessToken?: string | null
  ): Promise<{ success: boolean; playlistId: string; name: string; url: string; tracksAdded: number }> {
    return apiFetch('/api/spotify/playlists', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(payload)
    });
  },

  async getSavedTracks(accessToken?: string | null): Promise<SpotifySavedTracksResponse> {
    if (!accessToken) return { total: 0, items: [] };
    try {
      const data = await spotifyDirectFetch<SpotifySavedTracksResponse>(
        '/me/tracks?limit=50',
        accessToken
      );
      return data || { total: 0, items: [] };
    } catch {
      return { total: 0, items: [] };
    }
  },

  async getFollowedArtists(accessToken?: string | null): Promise<SpotifyFollowedArtistsResponse> {
    if (!accessToken) return { artists: { total: 0, items: [] } };
    try {
      const data = await spotifyDirectFetch<SpotifyFollowedArtistsResponse>(
        '/me/following?type=artist&limit=50',
        accessToken
      );
      return data || { artists: { total: 0, items: [] } };
    } catch {
      return { artists: { total: 0, items: [] } };
    }
  },

  async search(query: string, accessToken?: string | null): Promise<SpotifySearchResponse> {
    if (!accessToken || query.trim().length <= 1) {
      return { tracks: { items: [] }, artists: { items: [] } };
    }
    try {
      return await spotifyDirectFetch<SpotifySearchResponse>(
        `/search?q=${encodeURIComponent(query)}&type=track,artist,album&limit=20`,
        accessToken
      );
    } catch {
      return { tracks: { items: [] }, artists: { items: [] } };
    }
  },

  async getRecommendations(
    seedArtistName?: string,
    accessToken?: string | null
  ): Promise<SpotifyRecommendationsResponse> {
    if (!accessToken) return { tracks: [] };
    const searchQuery = seedArtistName
      ? `artist:${encodeURIComponent(seedArtistName)}`
      : 'tag:new%20genre:pop%20OR%20genre:indie';
    try {
      const searchData = await spotifyDirectFetch<SpotifySearchResponse>(
        `/search?q=${searchQuery}&type=track&limit=24`,
        accessToken
      );
      if (searchData?.tracks?.items?.length) {
        return { tracks: searchData.tracks.items };
      }
    } catch {
      // ignore
    }
    return { tracks: [] };
  },

  async getTelemetry(
    timeRange: TimeRange = 'medium_term',
    accessToken?: string | null
  ): Promise<LiveTelemetryResponse> {
    return apiFetch<LiveTelemetryResponse>(
      `/api/spotify/telemetry${buildQueryString({ time_range: timeRange })}`,
      { accessToken }
    );
  },

  async getGenres(
    timeRange: TimeRange = 'medium_term',
    accessToken?: string | null
  ): Promise<LiveGenresResponse> {
    return apiFetch<LiveGenresResponse>(
      `/api/spotify/genres${buildQueryString({ time_range: timeRange })}`,
      { accessToken }
    );
  },

  async getTrackPreview(params: {
    id?: string;
    track?: string;
    artist?: string;
  }): Promise<EnrichedTrackPayload | null> {
    return apiFetch<EnrichedTrackPayload | null>(
      `/api/spotify/track-preview${buildQueryString(params)}`
    ).catch(() => null);
  }
};

/* ===== Offline Vault Endpoints (/api/vault/*) ===== */
export interface VaultQueryParams {
  userId?: string;
  start?: number;
  end?: number;
  tzOffset?: number;
  limit?: number;
  sortBy?: 'plays' | 'ms';
  params?: Record<string, unknown>;
}

export const vaultApi = {
  getStats(q: VaultQueryParams = {}): Promise<VaultStats> {
    return apiFetch<VaultStats>(
      `/api/vault/stats${buildQueryString({
        userId: q.userId,
        start: q.start,
        end: q.end
      })}`
    );
  },

  getTopArtists(q: VaultQueryParams = {}): Promise<ArtistSummary[]> {
    return apiFetch<ArtistSummary[]>(
      `/api/vault/top-artists${buildQueryString({
        userId: q.userId,
        start: q.start,
        end: q.end,
        sortBy: q.sortBy,
        limit: q.limit
      })}`
    );
  },

  getTopTracks(q: VaultQueryParams = {}): Promise<TrackSummary[]> {
    return apiFetch<TrackSummary[]>(
      `/api/vault/top-tracks${buildQueryString({
        userId: q.userId,
        start: q.start,
        end: q.end,
        sortBy: q.sortBy,
        limit: q.limit
      })}`
    );
  },

  getAnalytics<T>(chart: AnalyticsMetricType, q: VaultQueryParams = {}): Promise<T> {
    const path = chart === 'all' ? '/api/vault/analytics' : `/api/vault/analytics/${chart}`;
    return apiFetch<T>(
      `${path}${buildQueryString({
        userId: q.userId,
        chart,
        start: q.start,
        end: q.end,
        tzOffset: q.tzOffset
      })}`
    );
  },

  getMlModel<T>(model: MLModelType, q: VaultQueryParams = {}): Promise<T> {
    return apiFetch<T>(
      `/api/vault/ml${buildQueryString({
        userId: q.userId,
        model,
        start: q.start,
        end: q.end,
        tzOffset: q.tzOffset,
        params: q.params ? JSON.stringify(q.params) : undefined
      })}`
    );
  },

  getTrackDive(params: {
    userId?: string;
    id?: string;
    trackName?: string;
    artistName?: string;
  }): Promise<TrackDiveResult | null> {
    return apiFetch<TrackDiveResult | null>(
      `/api/vault/track-dive${buildQueryString(params)}`
    );
  },

  getAlbumDive(params: {
    userId?: string;
    id?: string;
    albumName?: string;
    artistName?: string;
  }): Promise<AlbumDiveResult | null> {
    return apiFetch<AlbumDiveResult | null>(
      `/api/vault/album-dive${buildQueryString(params)}`
    );
  },

  getArtistDive(params: {
    userId?: string;
    artistName: string;
  }): Promise<ArtistDiveResult | null> {
    return apiFetch<ArtistDiveResult | null>(
      `/api/vault/artist-dive${buildQueryString(params)}`
    );
  },

  batchIngest(payload: unknown): Promise<{ success: boolean; inserted?: number }> {
    return apiFetch('/api/vault/batch-ingest', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  syncRecent(accessToken?: string | null): Promise<{ synced?: number; message?: string }> {
    return apiFetch('/api/vault/sync-recent', {
      method: 'POST',
      accessToken
    });
  },

  clearPlays(userId?: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/vault/plays${buildQueryString({ userId })}`, {
      method: 'DELETE'
    });
  },

  getHealth(): Promise<{ status: string; d1?: unknown; r2?: unknown }> {
    return apiFetch('/api/vault/health');
  }
};
