import { getGlobalTrackMap, getAllValidPlaysFromDB } from "./vault-db";

export interface AlbumTrackItem {
  name: string;
  plays: number;
  ms: number;
  uri?: string;
  audioPreviewUrl?: string;
}

export interface AlbumDeepDiveData {
  albumName: string;
  artistName: string;
  imageUrl?: string;
  spotifyUri?: string;
  totalPlays: number;
  totalMs: number;
  firstPlayed: string;
  lastPlayed: string;
  tracklist: AlbumTrackItem[];
  monthlyTimeline: { month: string; plays: number; ms: number }[];
}

/**
 * High-speed in-memory Album Deep Dive (< 3ms)
 */
export async function getAlbumDeepDive(
  albumName: string,
  artistName: string,
  startTimestamp?: number,
  endTimestamp?: number
): Promise<AlbumDeepDiveData> {
  const trackMap = await getGlobalTrackMap();
  const allPlays = await getAllValidPlaysFromDB();

  const targetArtistLower = artistName.toLowerCase();
  const targetAlbumLower = albumName.toLowerCase();

  let albumImageUrl: string | undefined;
  let spotifyUri: string | undefined;

  for (const [_, t] of trackMap.entries()) {
    if (
      t.artist.toLowerCase() === targetArtistLower &&
      (t.albumName?.toLowerCase() === targetAlbumLower || albumName === t.artist)
    ) {
      if (t.albumImageUrl && !albumImageUrl) {
        albumImageUrl = t.albumImageUrl;
      }
    }
  }

  let totalPlays = 0;
  let totalMs = 0;
  let firstTime = Infinity;
  let lastTime = 0;

  const trackAgg: Record<string, { plays: number; ms: number; uri?: string; audioPreviewUrl?: string }> = {};
  const monthlyMap: Record<string, { plays: number; ms: number }> = {};

  const hasRange = startTimestamp !== undefined && endTimestamp !== undefined && startTimestamp > 0;

  // Initialize months if a specific year/range is chosen so progression displays seamlessly
  if (hasRange) {
    const startD = new Date(startTimestamp);
    const endD = new Date(endTimestamp);
    let curr = new Date(startD.getFullYear(), startD.getMonth(), 1);
    while (curr <= endD) {
      const ym = curr.toISOString().slice(0, 7);
      monthlyMap[ym] = { plays: 0, ms: 0 };
      curr.setMonth(curr.getMonth() + 1);
    }
  }

  for (let i = 0; i < allPlays.length; i++) {
    const p = allPlays[i];
    if (p.master_metadata_album_artist_name?.toLowerCase() === targetArtistLower) {
      const time = new Date(p.ts).getTime();
      if (hasRange && (time < startTimestamp! || time > endTimestamp!)) {
        continue;
      }

      const pAlbum = p.master_metadata_album_album_name || p.master_metadata_album_artist_name || "";
      const cachedTrack = p.spotify_track_uri ? trackMap.get(p.spotify_track_uri) : undefined;
      const isMatchingAlbum =
        pAlbum.toLowerCase() === targetAlbumLower ||
        cachedTrack?.albumName?.toLowerCase() === targetAlbumLower ||
        albumName === p.master_metadata_album_artist_name;

      if (isMatchingAlbum) {
        totalPlays++;
        totalMs += p.ms_played;
        if (time < firstTime) firstTime = time;
        if (time > lastTime) lastTime = time;

        if (p.album_image_url && !albumImageUrl) albumImageUrl = p.album_image_url;

        const ym = p.ts.slice(0, 7);
        if (!monthlyMap[ym]) monthlyMap[ym] = { plays: 0, ms: 0 };
        monthlyMap[ym].plays++;
        monthlyMap[ym].ms += p.ms_played;

        const tName = p.master_metadata_track_name || "Unknown";
        if (!trackAgg[tName]) {
          trackAgg[tName] = {
            plays: 0,
            ms: 0,
            uri: p.spotify_track_uri,
            audioPreviewUrl: cachedTrack?.audioPreviewUrl,
          };
        }
        trackAgg[tName].plays++;
        trackAgg[tName].ms += p.ms_played;
      }
    }
  }

  const tracklist: AlbumTrackItem[] = Object.entries(trackAgg)
    .map(([name, stat]) => ({
      name,
      plays: stat.plays,
      ms: stat.ms,
      uri: stat.uri,
      audioPreviewUrl: stat.audioPreviewUrl,
    }))
    .sort((a, b) => b.plays - a.plays);

  const timeline = Object.keys(monthlyMap)
    .sort()
    .map((month) => ({
      month,
      plays: monthlyMap[month].plays,
      ms: monthlyMap[month].ms,
    }));

  return {
    albumName,
    artistName,
    imageUrl: albumImageUrl,
    spotifyUri,
    totalPlays,
    totalMs,
    firstPlayed: firstTime !== Infinity ? new Date(firstTime).toISOString().slice(0, 10) : "Unknown",
    lastPlayed: lastTime > 0 ? new Date(lastTime).toISOString().slice(0, 10) : "Unknown",
    tracklist,
    monthlyTimeline: timeline,
  };
}
