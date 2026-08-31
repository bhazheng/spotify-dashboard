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
  topArtists: ArtistSummary[];
  topTracks: TrackSummary[];
  isDataInDatabase: boolean;
  storageTarget?: "indexeddb" | "cloudflare-d1-r2" | "hybrid";
}

export interface DateRangeFilter {
  start: number;
  end: number;
}

export interface ClientTimezoneInfo {
  offsetMinutes: number; // e.g. -420 for UTC+7 (Jakarta), +300 for UTC-5 (New York)
  timeZone?: string;     // e.g. "Asia/Jakarta", "America/New_York"
}
