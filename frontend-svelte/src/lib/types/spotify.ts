export type TimeRange = 'short_term' | 'medium_term' | 'long_term';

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
  albumId?: string;
  albumName?: string;
  albumImageUrl?: string;
  audioPreviewUrl?: string;
  spotifyUri?: string;
  popularity?: number;
  durationMs?: number;
}

export interface SpotifyImage {
  url: string;
  height?: number | null;
  width?: number | null;
}

export interface SpotifyExternalUrls {
  spotify: string;
}

export interface SpotifyFollowers {
  href?: string | null;
  total: number;
}

export interface SpotifyUserProfile {
  id: string;
  display_name?: string | null;
  email?: string;
  country?: string;
  product?: string;
  images?: SpotifyImage[];
  followers?: SpotifyFollowers;
  external_urls?: SpotifyExternalUrls;
  image?: string;
  name?: string;
}

export interface SpotifyArtistSimplified {
  id: string;
  name: string;
  uri?: string;
  external_urls?: SpotifyExternalUrls;
}

export interface SpotifyArtist extends SpotifyArtistSimplified {
  genres?: string[];
  images?: SpotifyImage[];
  popularity?: number;
  followers?: SpotifyFollowers;
}

export interface SpotifyAlbumSimplified {
  id: string;
  name: string;
  images?: SpotifyImage[];
  release_date?: string;
  total_tracks?: number;
  uri?: string;
  external_urls?: SpotifyExternalUrls;
}

export interface SpotifyTrack {
  id: string;
  name: string;
  artists: SpotifyArtistSimplified[];
  album?: SpotifyAlbumSimplified;
  duration_ms: number;
  popularity?: number;
  preview_url?: string | null;
  uri?: string;
  external_urls?: SpotifyExternalUrls;
}

export interface SpotifyPlayHistoryItem {
  track: SpotifyTrack;
  played_at: string;
}

export interface SpotifyPlaylistSimplified {
  id: string;
  name: string;
  description?: string | null;
  images?: SpotifyImage[];
  owner?: {
    id?: string;
    display_name?: string | null;
  };
  tracks?: {
    total: number;
  };
  external_urls?: SpotifyExternalUrls;
  uri?: string;
}

export interface SpotifyPlaybackDevice {
  id?: string | null;
  name: string;
  type: string;
  volume_percent?: number | null;
  is_active?: boolean;
}

export interface SpotifyPlaybackState {
  is_playing: boolean;
  progress_ms: number | null;
  item: SpotifyTrack | null;
  device?: SpotifyPlaybackDevice | null;
}

export interface SpotifySearchResponse {
  tracks?: {
    items: SpotifyTrack[];
  };
  artists?: {
    items: SpotifyArtist[];
  };
  albums?: {
    items: SpotifyAlbumSimplified[];
  };
}

export interface SpotifySavedTrackItem {
  added_at: string;
  track: SpotifyTrack;
}

export interface SpotifySavedTracksResponse {
  total: number;
  items: SpotifySavedTrackItem[];
}

export interface SpotifyFollowedArtistsResponse {
  artists: {
    total: number;
    items: SpotifyArtist[];
  };
}

export interface SpotifyRecommendationsResponse {
  tracks: SpotifyTrack[];
}

export interface LiveRadarDatum {
  subject: string;
  value: number;
  fullMark: number;
}

export interface LiveTelemetryResponse {
  radarData: LiveRadarDatum[];
  dominantVector: LiveRadarDatum | null;
  acousticDNA: {
    energyScore: number;
    danceabilityScore: number;
    valenceScore: number;
    acousticnessScore: number;
    popularityScore: number;
    durationScore: number;
  };
  matrix: {
    chartData: Array<{
      name: string;
      popularity: number;
      followers: number;
      color: string;
    }>;
    topMainstream: {
      name: string;
      popularity: number;
      followers: number;
    } | null;
    topUnderground: {
      name: string;
      popularity: number;
      followers: number;
    } | null;
    avgPopularity: number;
  };
}

export interface LiveGenreItem {
  name: string;
  count: number;
  pct: number;
  artists: string[];
}

export interface LiveGenresResponse {
  totalGenres: number;
  totalArtistsEvaluated: number;
  genres: LiveGenreItem[];
}

export interface AuthSessionResponse {
  user?: SpotifyUserProfile | null;
  accessToken?: string;
  expires?: string;
  error?: string;
}
