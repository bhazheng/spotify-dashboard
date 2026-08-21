export interface SpotifyApiError {
  status: number;
  message: string;
  retryAfter?: number;
}

export interface SpotifyTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

export interface EnrichedTrackPayload {
  id: string;
  name: string;
  artist: string;
  albumName?: string;
  albumImageUrl?: string;
  audioPreviewUrl?: string;
}
