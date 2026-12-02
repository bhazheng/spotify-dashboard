export interface PlayLog {
  ts: string | number;
  ms_played: number;
  master_metadata_album_artist_name: string;
  master_metadata_track_name: string;
  master_metadata_album_album_name?: string;
  album_image_url?: string;
  reason_start?: string;
  reason_end?: string;
  platform?: string;
  spotify_track_uri?: string;
}

export interface ArtistSummary {
  name: string;
  plays: number;
  ms: number;
  imageUrl?: string;
  genres?: string[];
  followers?: number;
  popularity?: number;
  spotifyUri?: string;
}

export interface TrackSummary {
  name: string;
  artist: string;
  plays: number;
  ms: number;
  uri?: string;
  albumName?: string;
  albumImageUrl?: string;
  audioPreviewUrl?: string;
}

export interface AlbumSummary {
  name: string;
  artist: string;
  plays: number;
  ms: number;
  imageUrl?: string;
  topTrack?: string;
  topTrackPlays?: number;
}

export interface VaultStats {
  totalPlays: number;
  totalMsPlayed: number;
  firstPlayDate: string;
  lastPlayDate: string;
  userId?: string;
  topArtists?: ArtistSummary[];
  topTracks?: TrackSummary[];
  isDataInDatabase: boolean;
  storageTarget?: 'indexeddb' | 'cloudflare-d1-r2' | 'hybrid';
  source?: string;
}

export interface DateRangeFilter {
  start: number;
  end: number;
}

export interface ClientTimezoneInfo {
  offsetMinutes: number;
  timeZone?: string;
}

export interface ProgressionPoint {
  month: string;
  plays: number;
  hours: number;
}

export interface TrackDiveResult {
  name: string;
  artist: string;
  albumName: string;
  albumImageUrl: string | null;
  audioPreviewUrl: string | null;
  spotifyUri: string;
  totalPlays: number;
  totalMs: number;
  firstPlayed: string;
  lastPlayed: string;
  skips: number;
  completions: number;
  skipRate: number;
  completionRate: number;
  progressionTimeline: ProgressionPoint[];
}

export interface AlbumDiveResult {
  id: string;
  name: string;
  artist: string;
  imageUrl: string | null;
  releaseDate: string;
  totalPlays: number;
  totalMs: number;
  firstPlayed: string;
  lastPlayed: string;
  tracklist: Array<{
    name: string;
    spotifyUri: string;
    plays: number;
    hours: number;
  }>;
  monthlyProgression: ProgressionPoint[];
}

export interface ArtistDiveResult {
  name: string;
  imageUrl: string | null;
  genres: string[];
  spotifyUri: string | null;
  totalPlays: number;
  totalMs: number;
  topTracks: Array<{
    name: string;
    uri: string;
    albumImageUrl?: string | null;
    audioPreviewUrl?: string | null;
    plays: number;
    hours: number;
  }>;
  topAlbums: Array<{
    name: string;
    plays: number;
    hours: number;
  }>;
  timeline: ProgressionPoint[];
}

export interface PreprocessedPlayRecord {
  ts: string;
  timestamp: number;
  ms_played: number;
  master_metadata_track_name: string;
  master_metadata_album_artist_name: string;
  master_metadata_album_album_name: string;
  spotify_track_uri: string;
  reason_start: string;
  reason_end: string;
  shuffle: boolean;
  skipped: boolean;
  platform: string;
}

export interface PreprocessedCatalogTrack {
  id: string;
  name: string;
  artist: string;
  album_name: string;
}

export interface PreprocessedCatalogArtist {
  name: string;
  total_plays: number;
  total_ms_played: number;
}

export interface PreprocessedCatalogAlbum {
  id: string;
  name: string;
  artist: string;
  total_plays: number;
  total_ms_played: number;
}

export interface PreprocessingResult {
  validPlays: PreprocessedPlayRecord[];
  catalogTracks: PreprocessedCatalogTrack[];
  catalogArtists: PreprocessedCatalogArtist[];
  catalogAlbums: PreprocessedCatalogAlbum[];
  stats: {
    totalRawRecords: number;
    validPlayCount: number;
    filteredCount: number;
    uniqueTracks: number;
    uniqueArtists: number;
    uniqueAlbums: number;
  };
}
