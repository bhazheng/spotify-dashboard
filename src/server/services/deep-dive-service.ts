import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";

export interface ServerArtistDeepDiveData {
  artistName: string;
  totalPlays: number;
  totalMs: number;
  imageUrl?: string;
  genres?: string[];
  followers?: number;
  popularity?: number;
  spotifyUri?: string;
  topTracks: { name: string; uri: string; plays: number; ms: number; albumImageUrl?: string }[];
  topAlbums: { name: string; plays: number; ms: number; imageUrl?: string }[];
}

export interface ServerTrackDeepDiveData {
  trackName: string;
  artistName: string;
  albumName?: string;
  albumImageUrl?: string;
  audioPreviewUrl?: string;
  spotifyUri?: string;
  totalPlays: number;
  totalMs: number;
  firstPlayed: string;
  lastPlayed: string;
  completionCount: number;
  skipCount: number;
  skipRate: number;
  topPlatform: string;
  monthlyTimeline: { month: string; plays: number; ms: number }[];
}

export interface ServerAlbumTrackItem {
  name: string;
  plays: number;
  ms: number;
  uri?: string;
  audioPreviewUrl?: string;
}

export interface ServerAlbumDeepDiveData {
  albumName: string;
  artistName: string;
  imageUrl?: string;
  spotifyUri?: string;
  totalPlays: number;
  totalMs: number;
  firstPlayed: string;
  lastPlayed: string;
  tracklist: ServerAlbumTrackItem[];
  monthlyTimeline: { month: string; plays: number; ms: number }[];
}

// Server-side LRU Cache for Modal Deep Dives
const deepDiveCache = new Map<string, { timestamp: number; data: any }>();
const DIVE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export class DeepDiveService {
  /**
   * Server-Side Artist Deep Dive calculation.
   */
  static getArtistDeepDive(
    artistName: string,
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    timezone?: ClientTimezoneInfo | null
  ): ServerArtistDeepDiveData {
    const tzKey = timezone?.offsetMinutes ?? 0;
    const cacheKey = `artist_${artistName}_${allPlays.length}_${dateRange ? `${dateRange.start}_${dateRange.end}` : "all"}_tz${tzKey}`;
    const cached = deepDiveCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < DIVE_CACHE_TTL_MS) {
      return cached.data;
    }

    const targetLower = artistName.toLowerCase();
    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;
    const offsetMs = (timezone?.offsetMinutes ?? 0) * -60000;

    let totalPlays = 0;
    let totalMs = 0;
    let fallbackImage: string | undefined;

    const trackMap = new Map<string, { name: string; uri: string; plays: number; ms: number; albumImageUrl?: string }>();
    const albumMap = new Map<string, { name: string; plays: number; ms: number; imageUrl?: string }>();

    for (let i = 0; i < allPlays.length; i++) {
      const p = allPlays[i];
      if (p.master_metadata_album_artist_name?.toLowerCase() === targetLower) {
        const time = new Date(p.ts).getTime();
        if (hasRange && (time < rangeStart || time > rangeEnd)) continue;

        totalPlays++;
        totalMs += p.ms_played;

        if (p.album_image_url && !fallbackImage) {
          fallbackImage = p.album_image_url;
        }

        const trackName = p.master_metadata_track_name;
        if (trackName) {
          let t = trackMap.get(trackName);
          if (!t) {
            t = { name: trackName, uri: p.spotify_track_uri || "", plays: 0, ms: 0, albumImageUrl: p.album_image_url };
            trackMap.set(trackName, t);
          }
          t.plays++;
          t.ms += p.ms_played;
          if (!t.albumImageUrl && p.album_image_url) t.albumImageUrl = p.album_image_url;
        }

        const albumName = p.master_metadata_album_album_name || "Unknown Album";
        if (albumName && albumName !== "Unknown Album") {
          let al = albumMap.get(albumName);
          if (!al) {
            al = { name: albumName, plays: 0, ms: 0, imageUrl: p.album_image_url };
            albumMap.set(albumName, al);
          }
          al.plays++;
          al.ms += p.ms_played;
          if (!al.imageUrl && p.album_image_url) al.imageUrl = p.album_image_url;
        }
      }
    }

    const topTracks = Array.from(trackMap.values())
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 15);

    const topAlbums = Array.from(albumMap.values())
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 10);

    const result: ServerArtistDeepDiveData = {
      artistName,
      totalPlays,
      totalMs,
      imageUrl: fallbackImage,
      topTracks,
      topAlbums,
    };

    deepDiveCache.set(cacheKey, { timestamp: Date.now(), data: result });
    return result;
  }

  /**
   * Server-Side Track Deep Dive calculation.
   */
  static getTrackDeepDive(
    trackName: string,
    artistName: string,
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    timezone?: ClientTimezoneInfo | null
  ): ServerTrackDeepDiveData {
    const tzKey = timezone?.offsetMinutes ?? 0;
    const cacheKey = `track_${trackName}_${artistName}_${allPlays.length}_${dateRange ? `${dateRange.start}_${dateRange.end}` : "all"}_tz${tzKey}`;
    const cached = deepDiveCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < DIVE_CACHE_TTL_MS) {
      return cached.data;
    }

    const targetTrackLower = trackName.toLowerCase();
    const targetArtistLower = artistName.toLowerCase();

    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;
    const offsetMs = (timezone?.offsetMinutes ?? 0) * -60000;

    let totalPlays = 0;
    let totalMs = 0;
    let firstTime = Infinity;
    let lastTime = 0;
    let completed = 0;
    let skipped = 0;
    let spotifyUri: string | undefined;
    let albumName: string | undefined;
    let albumImageUrl: string | undefined;

    const platformCounts: Record<string, number> = {};
    const monthlyMap: Record<string, { plays: number; ms: number }> = {};

    for (let i = 0; i < allPlays.length; i++) {
      const p = allPlays[i];
      if (
        p.master_metadata_track_name?.toLowerCase() === targetTrackLower &&
        p.master_metadata_album_artist_name?.toLowerCase() === targetArtistLower
      ) {
        const time = new Date(p.ts).getTime();
        if (hasRange && (time < rangeStart || time > rangeEnd)) continue;

        totalPlays++;
        totalMs += p.ms_played;
        if (time < firstTime) firstTime = time;
        if (time > lastTime) lastTime = time;

        if (p.master_metadata_album_album_name && !albumName) albumName = p.master_metadata_album_album_name;
        if (p.album_image_url && !albumImageUrl) albumImageUrl = p.album_image_url;
        if (p.spotify_track_uri && !spotifyUri) spotifyUri = p.spotify_track_uri;

        const localIso = new Date(time + offsetMs).toISOString();
        const ym = localIso.slice(0, 7);
        if (!monthlyMap[ym]) monthlyMap[ym] = { plays: 0, ms: 0 };
        monthlyMap[ym].plays++;
        monthlyMap[ym].ms += p.ms_played;

        const reason = (p.reason_end || "").toLowerCase();
        if (reason === "fwdbtn" || (p.ms_played < 30000 && reason !== "trackdone")) {
          skipped++;
        } else if (reason === "trackdone" || p.ms_played >= 30000) {
          completed++;
        }

        const plat = p.platform || "Unknown";
        platformCounts[plat] = (platformCounts[plat] || 0) + 1;
      }
    }

    let topPlat = "Unknown";
    let maxPlatCount = 0;
    Object.entries(platformCounts).forEach(([plat, count]) => {
      if (count > maxPlatCount) {
        maxPlatCount = count;
        topPlat = plat;
      }
    });

    const timeline = Object.keys(monthlyMap)
      .sort()
      .map((month) => ({
        month,
        plays: monthlyMap[month].plays,
        ms: monthlyMap[month].ms,
      }));

    const result: ServerTrackDeepDiveData = {
      trackName,
      artistName,
      albumName,
      albumImageUrl,
      spotifyUri,
      totalPlays,
      totalMs,
      firstPlayed: firstTime !== Infinity ? new Date(firstTime + offsetMs).toISOString().slice(0, 10) : "Unknown",
      lastPlayed: lastTime > 0 ? new Date(lastTime + offsetMs).toISOString().slice(0, 10) : "Unknown",
      completionCount: completed,
      skipCount: skipped,
      skipRate: totalPlays > 0 ? Math.round((skipped / totalPlays) * 100) : 0,
      topPlatform: topPlat,
      monthlyTimeline: timeline,
    };

    deepDiveCache.set(cacheKey, { timestamp: Date.now(), data: result });
    return result;
  }

  /**
   * Server-Side Album Deep Dive calculation.
   */
  static getAlbumDeepDive(
    albumName: string,
    artistName: string,
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    timezone?: ClientTimezoneInfo | null
  ): ServerAlbumDeepDiveData {
    const tzKey = timezone?.offsetMinutes ?? 0;
    const cacheKey = `album_${albumName}_${artistName}_${allPlays.length}_${dateRange ? `${dateRange.start}_${dateRange.end}` : "all"}_tz${tzKey}`;
    const cached = deepDiveCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < DIVE_CACHE_TTL_MS) {
      return cached.data;
    }

    const targetArtistLower = artistName.toLowerCase();
    const targetAlbumLower = albumName.toLowerCase();

    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;
    const offsetMs = (timezone?.offsetMinutes ?? 0) * -60000;

    let totalPlays = 0;
    let totalMs = 0;
    let firstTime = Infinity;
    let lastTime = 0;
    let albumImageUrl: string | undefined;

    const trackAgg: Record<string, { plays: number; ms: number; uri?: string }> = {};
    const monthlyMap: Record<string, { plays: number; ms: number }> = {};

    // If dateRange is a specific year or bounded range, initialize months so progression curve shows the full period
    if (hasRange && rangeStart > 0 && rangeEnd < Infinity) {
      const startD = new Date(rangeStart + offsetMs);
      const endD = new Date(rangeEnd + offsetMs);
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
        if (hasRange && (time < rangeStart || time > rangeEnd)) continue;

        const pAlbum = p.master_metadata_album_album_name || p.master_metadata_album_artist_name || "";
        const isMatch = pAlbum.toLowerCase() === targetAlbumLower || albumName === p.master_metadata_album_artist_name;

        if (isMatch) {
          totalPlays++;
          totalMs += p.ms_played;
          if (time < firstTime) firstTime = time;
          if (time > lastTime) lastTime = time;

          if (p.album_image_url && !albumImageUrl) albumImageUrl = p.album_image_url;

          const localIso = new Date(time + offsetMs).toISOString();
          const ym = localIso.slice(0, 7);
          if (!monthlyMap[ym]) monthlyMap[ym] = { plays: 0, ms: 0 };
          monthlyMap[ym].plays++;
          monthlyMap[ym].ms += p.ms_played;

          const tName = p.master_metadata_track_name || "Unknown";
          if (!trackAgg[tName]) {
            trackAgg[tName] = { plays: 0, ms: 0, uri: p.spotify_track_uri };
          }
          trackAgg[tName].plays++;
          trackAgg[tName].ms += p.ms_played;
        }
      }
    }

    const tracklist: ServerAlbumTrackItem[] = Object.entries(trackAgg)
      .map(([name, stat]) => ({
        name,
        plays: stat.plays,
        ms: stat.ms,
        uri: stat.uri,
      }))
      .sort((a, b) => b.plays - a.plays);

    const timeline = Object.keys(monthlyMap)
      .sort()
      .map((month) => ({
        month,
        plays: monthlyMap[month].plays,
        ms: monthlyMap[month].ms,
      }));

    const result: ServerAlbumDeepDiveData = {
      albumName,
      artistName,
      imageUrl: albumImageUrl,
      totalPlays,
      totalMs,
      firstPlayed: firstTime !== Infinity ? new Date(firstTime + offsetMs).toISOString().slice(0, 10) : "Unknown",
      lastPlayed: lastTime > 0 ? new Date(lastTime + offsetMs).toISOString().slice(0, 10) : "Unknown",
      tracklist,
      monthlyTimeline: timeline,
    };

    deepDiveCache.set(cacheKey, { timestamp: Date.now(), data: result });
    return result;
  }
}
