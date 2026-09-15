import { hc } from "hono/client";

export interface HonoApiSchema {
  api: {
    vault: {
      stats: {
        $get: (
          args?: { query?: { userId?: string; start?: string; end?: string; sortBy?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "top-artists": {
        $get: (
          args?: { query?: { userId?: string; start?: string; end?: string; sortBy?: string; limit?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "top-tracks": {
        $get: (
          args?: { query?: { userId?: string; start?: string; end?: string; sortBy?: string; limit?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      plays: {
        $get: (
          args?: { query?: { userId?: string; start?: string; end?: string; limit?: string; offset?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
        $delete: (
          args?: { query?: { userId?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      analytics: {
        $get: (
          args?: { query?: { userId?: string; chart?: string; start?: string; end?: string; tzOffset?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      ml: {
        $get: (
          args?: { query?: { userId?: string; model?: string; start?: string; end?: string; params?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "track-dive": {
        $get: (
          args?: { query?: { id?: string; uri?: string; trackName?: string; artistName?: string; userId?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "album-dive": {
        $get: (
          args?: { query?: { id?: string; albumName?: string; artistName?: string; userId?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "artist-dive": {
        $get: (
          args?: { query?: { artistName?: string; name?: string; userId?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      enrich: {
        $post: (
          args?: { json?: { trackIds?: string[] } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "batch-ingest": {
        $post: (
          args?: { json?: any },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "catalog-sync": {
        $post: (
          args?: {
            json?: {
              artists?: Array<{ name: string }>;
              albums?: Array<{ id: string; name: string; artist: string }>;
              tracks?: Array<{ id: string; spotify_id?: string; spotify_uri?: string; name: string; artist: string; album_name?: string; duration_ms?: number }>;
            };
          },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "sync-recent": {
        $post: (
          args?: unknown,
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      health: {
        $get: (args?: any, opt?: { headers?: Record<string, string> }) => Promise<Response>;
      };
    };
    spotify: {
      me: {
        $get: (args?: any, opt?: { headers?: Record<string, string> }) => Promise<Response>;
      };
      player: {
        $get: (args?: any, opt?: { headers?: Record<string, string> }) => Promise<Response>;
        $post: (
          args?: { json?: { action?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      playlists: {
        $get: (args?: unknown, opt?: { headers?: Record<string, string> }) => Promise<Response>;
        $post: (
          args?: { json?: { name: string; description?: string; trackUris?: string[]; isPublic?: boolean } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      genres: {
        $get: (
          args?: { query?: { time_range?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      telemetry: {
        $get: (
          args?: { query?: { time_range?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "top-tracks": {
        $get: (
          args?: { query?: { time_range?: string; limit?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "top-artists": {
        $get: (
          args?: { query?: { time_range?: string; limit?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "recently-played": {
        $get: (args?: any, opt?: { headers?: Record<string, string> }) => Promise<Response>;
      };
      "track-preview": {
        $get: (
          args?: { query?: { id?: string; uri?: string; track?: string; artist?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "artist-image": {
        $get: (
          args?: { query?: { id?: string; uri?: string; artist?: string; name?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
      "album-preview": {
        $get: (
          args?: { query?: { id?: string; uri?: string; album?: string; name?: string; artist?: string } },
          opt?: { headers?: Record<string, string> }
        ) => Promise<Response>;
      };
    };
    health: {
      $get: (args?: any, opt?: { headers?: Record<string, string> }) => Promise<Response>;
    };
  };
}

const getBaseUrl = (): string => {
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:3000";
};

export const honoClient = (hc as any)(getBaseUrl()) as HonoApiSchema;
export type HonoApiClient = HonoApiSchema;
