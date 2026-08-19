export interface SpotifyApiError {
  status: number;
  message: string;
  retryAfter?: number;
}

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

/**
 * Executes a Spotify Web API fetch with automatic rate limit backoff (HTTP 429),
 * Retry-After header adherence, and transient error recovery (HTTP 5xx).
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
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      // Handle Rate Limiting (HTTP 429) per Spotify developer guidelines
      if (res.status === 429) {
        const retryAfterHeader = res.headers.get("Retry-After");
        const retryAfterSec = retryAfterHeader
          ? Number(retryAfterHeader)
          : Math.min(30, Math.pow(2, attempt + 1));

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

      // Handle transient Server Errors (HTTP 5xx) with exponential backoff
      if (res.status >= 500 && attempt < maxRetries) {
        attempt++;
        await wait(Math.pow(2, attempt) * 1000);
        continue;
      }

      // Handle HTTP error statuses documented in OpenAPI schema
      if (!res.ok) {
        let errorMessage = `Spotify API error: ${res.status} ${res.statusText}`;
        try {
          const errorJson = await res.json();
          if (errorJson.error?.message) {
            errorMessage = errorJson.error.message;
          }
        } catch {
          // ignore json parse error
        }
        throw new SpotifyError(errorMessage, res.status);
      }

      // Handle 204 No Content (e.g. PUT/POST /me/player controls)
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
        continue;
      }
      throw error;
    }
  }

  throw new SpotifyError("Request failed after maximum retry attempts.", 500);
}
