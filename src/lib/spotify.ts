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

export async function spotifyFetch<T>(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const url = endpoint.startsWith("http")
    ? endpoint
    : `https://api.spotify.com/v1${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("Retry-After") || "5");
    throw new SpotifyError(
      `Rate limit exceeded. Please retry after ${retryAfter} seconds.`,
      429,
      retryAfter
    );
  }

  if (!res.ok) {
    let errorMessage = `Spotify API error: ${res.status} ${res.statusText}`;
    try {
      const errorJson = await res.json();
      if (errorJson.error?.message) {
        errorMessage = `Spotify API error (${res.status}): ${errorJson.error.message}`;
      }
    } catch {
      // ignore json parse error
    }
    throw new SpotifyError(errorMessage, res.status);
  }

  return res.json();
}
