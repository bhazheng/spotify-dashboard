import { SpotifyApiError } from "@/shared/types";

export class SpotifyError extends Error {
  status: number;
  retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = "SpotifyError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Rate limit throttle timestamp (safe scalar value across requests)
let globalBlockedUntil = 0;

let appTokenCache: { token: string; expiresAt: number } | null = null;

/**
 * Obtain a Spotify App-Level Client Credentials Token (for public catalog lookups)
 */
export async function getClientCredentialsToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID || process.env.AUTH_SPOTIFY_ID || "";
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || process.env.AUTH_SPOTIFY_SECRET || "";

  if (!clientId || !clientSecret) {
    return null;
  }

  const now = Date.now();
  if (appTokenCache && now < appTokenCache.expiresAt) {
    return appTokenCache.token;
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      console.warn("[Spotify Client Credentials] Failed to obtain token:", res.status, res.statusText);
      return null;
    }

    const data: any = await res.json();
    if (data?.access_token) {
      appTokenCache = {
        token: data.access_token,
        expiresAt: now + (data.expires_in ?? 3600) * 1000 - 60000, // 1m margin
      };
      return appTokenCache.token;
    }
  } catch (err) {
    console.error("[Spotify Client Credentials] Error fetching app token:", err);
  }

  return null;
}

/**
 * Server/Client Spotify Web API client with rate-limiting, exponential backoff,
 * Retry-After header adherence, and OpenAPI error handling.
 * Designed safely for serverless edge isolates (no cross-request promise queues).
 */
export async function spotifyFetch<T>(
  endpoint: string,
  accessToken?: string | null,
  options: RequestInit = {},
  maxRetries = 2
): Promise<T> {
  let effectiveToken = accessToken;

  // If no user token or if user token is empty/undefined, attempt to use Client Credentials token
  if (!effectiveToken || effectiveToken === "undefined" || effectiveToken === "null") {
    const clientToken = await getClientCredentialsToken();
    if (clientToken) {
      effectiveToken = clientToken;
    }
  }

  if (!effectiveToken) {
    throw new SpotifyError("Missing/invalid/expired access token", 401);
  }

  const url = endpoint.startsWith("http")
    ? endpoint
    : `https://api.spotify.com/v1${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  const isMutation = options.method && options.method !== "GET" && options.method !== "HEAD";
  const retriesLimit = isMutation ? 0 : maxRetries;
  let attempt = 0;

  while (attempt <= retriesLimit) {
    // Check if Spotify API globally throttled us
    const now = Date.now();
    if (now < globalBlockedUntil) {
      const waitTime = Math.min(globalBlockedUntil - now, 3000);
      if (waitTime > 0) {
        await wait(waitTime);
      }
    }

    try {
      // 8s timeout safeguard so no request ever hangs the edge isolate
      const signal = options.signal || AbortSignal.timeout(8000);

      const res = await fetch(url, {
        ...options,
        signal,
        headers: {
          Authorization: `Bearer ${effectiveToken}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      // HTTP 429 Rate Limiting
      if (res.status === 429) {
        const retryAfterHeader = res.headers.get("Retry-After");
        const retryAfterSec = retryAfterHeader
          ? Number(retryAfterHeader)
          : Math.min(10, Math.pow(2, attempt + 1));

        globalBlockedUntil = Date.now() + retryAfterSec * 1000;
        console.warn(`[Spotify API] Rate limited (429). Throttling for ${retryAfterSec}s.`);

        if (!isMutation && attempt < retriesLimit) {
          attempt++;
          await wait(retryAfterSec * 1000);
          continue;
        }

        throw new SpotifyError(
          `Rate limit exceeded. Please retry after ${retryAfterSec} seconds.`,
          429,
          retryAfterSec
        );
      }

      // Transient HTTP 5xx Server Errors
      if (!isMutation && res.status >= 500 && attempt < retriesLimit) {
        attempt++;
        await wait(Math.pow(2, attempt) * 500);
        continue;
      }
      // Transparent Client Credentials fallback on 401 for public catalog lookups
      if (res.status === 401) {
        const isPublicEndpoint =
          endpoint.includes("/tracks/") ||
          endpoint.includes("/artists/") ||
          endpoint.includes("/albums/") ||
          endpoint.includes("/search");

        if (isPublicEndpoint && attempt < retriesLimit) {
          const appToken = await getClientCredentialsToken();
          if (appToken && appToken !== effectiveToken) {
            effectiveToken = appToken;
            attempt++;
            continue;
          }
        }
      }

      // OpenAPI Error status codes
      if (!res.ok) {
        let errorMessage = `Spotify API error: ${res.status} ${res.statusText}`;
        try {
          const errorJson = await res.json();
          if (errorJson.error?.message) {
            errorMessage = errorJson.error.message;
          }
        } catch {
          // ignore
        }
        throw new SpotifyError(errorMessage, res.status);
      }
      // 204 No Content (Standard for next, previous, play, pause, etc.)
      if (res.status === 204 || res.headers.get("content-length") === "0") {
        return null as unknown as T;
      }

      // Check if response has JSON body before trying to parse
      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        return (await res.json()) as T;
      }

      return null as unknown as T;
    } catch (err: any) {
      if (err instanceof SpotifyError) {
        throw err;
      }

      // Handle fetch timeout or abort
      if (err?.name === "TimeoutError" || err?.name === "AbortError") {
        console.warn(`[Spotify API] Request timed out for ${url}`);
        throw new SpotifyError("Spotify API request timed out", 504);
      }

      if (!isMutation && attempt < retriesLimit) {
        attempt++;
        await wait(Math.pow(2, attempt) * 500);
        continue;
      }

      throw err;
    }
  }

  throw new SpotifyError("Max retries reached for Spotify request", 500);
}
