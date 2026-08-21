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

// Global Concurrency Queue for Spotify OpenAPI compliance
let activeRequests = 0;
const MAX_CONCURRENT_REQUESTS = 3;
const requestQueue: Array<() => void> = [];
let globalBlockedUntil = 0;

function acquireSlot(): Promise<void> {
  return new Promise((resolve) => {
    const tryRun = () => {
      const now = Date.now();
      if (now < globalBlockedUntil) {
        const delay = globalBlockedUntil - now;
        setTimeout(tryRun, delay);
        return;
      }
      if (activeRequests < MAX_CONCURRENT_REQUESTS) {
        activeRequests++;
        resolve();
      } else {
        requestQueue.push(tryRun);
      }
    };
    tryRun();
  });
}

function releaseSlot() {
  activeRequests = Math.max(0, activeRequests - 1);
  if (requestQueue.length > 0) {
    const next = requestQueue.shift();
    if (next) next();
  }
}

/**
 * Server/Client Spotify Web API client with rate-limiting, exponential backoff,
 * Retry-After header adherence, and OpenAPI error handling.
 */
export async function spotifyFetch<T>(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {},
  maxRetries = 3
): Promise<T> {
  const url = endpoint.startsWith("http")
    ? endpoint
    : `https://api.spotify.com/v1${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  let attempt = 0;

  while (attempt <= maxRetries) {
    await acquireSlot();
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      // HTTP 429 Rate Limiting
      if (res.status === 429) {
        const retryAfterHeader = res.headers.get("Retry-After");
        const retryAfterSec = retryAfterHeader
          ? Number(retryAfterHeader)
          : Math.min(30, Math.pow(2, attempt + 1));

        globalBlockedUntil = Date.now() + retryAfterSec * 1000;
        console.warn(`[Spotify API] Rate limited (429). Throttling for ${retryAfterSec}s.`);

        if (attempt < maxRetries) {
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
      if (res.status >= 500 && attempt < maxRetries) {
        attempt++;
        await wait(Math.pow(2, attempt) * 1000);
        continue;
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

      // 204 No Content
      if (res.status === 204) {
        return null as unknown as T;
      }

      return (await res.json()) as T;
    } catch (error) {
      if (error instanceof SpotifyError) {
        throw error;
      }
      if (attempt < maxRetries) {
        attempt++;
        await wait(Math.pow(2, attempt) * 1000);
      } else {
        throw new SpotifyError(
          error instanceof Error ? error.message : "Network error occurred",
          0
        );
      }
    } finally {
      releaseSlot();
    }
  }

  throw new SpotifyError("Max retries reached", 0);
}
