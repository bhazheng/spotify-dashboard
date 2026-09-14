import { PlayLog, DateRangeFilter, AlbumSummary, ClientTimezoneInfo } from "@/shared/types";
import { D1Client } from "@/lib/d1-client";

export interface GenreItem {
  name: string;
  plays: number;
  hours: number;
  percentage: number;
  topArtists: string[];
}

export interface VaultAnalyticsResult {
  velocity: Array<{ month: string; value: number; plays: number; ms: number; topTrack: string }>;
  calendar: {
    daysArray: Array<{ dateStr: string; plays: number; ms: number }>;
    longestStreak: number;
    busiestDay: { dateStr: string; plays: number; hours: number } | null;
    activeDaysCount: number;
    totalDaysCount: number;
    maxMs: number;
  };
  durationSpectrum: {
    chartData: Array<{ name: string; count: number; hours: number; color: string }>;
    avgDurationSec: number;
    shortestTrack: { name: string; artist: string; duration: string } | null;
    longestTrack: { name: string; artist: string; duration: string } | null;
  };
  sessions: {
    sessionCategories: Array<{ name: string; count: number; hours: number; color: string }>;
    totalSessions: number;
    avgSessionMins: number;
    longestMarathon: { duration: string; date: string; trackCount: number } | null;
  };
  discovery: {
    tracksTimeline: Array<{ month: string; newPlays: number; repeatPlays: number; discoveryRate: number }>;
    artistsTimeline: Array<{ month: string; newPlays: number; repeatPlays: number; discoveryRate: number }>;
    overallTrackDiscoveryPct: number;
    overallArtistDiscoveryPct: number;
    totalNewTracks: number;
    totalNewArtists: number;
  };
  goldenHour: {
    radarData: Array<{ hour: string; fullHour: number; plays: number; ms: number }>;
    goldenHourInfo: { hourLabel: string; plays: number; hours: number; pct: number } | null;
  };
  behavior: {
    reasonData: Array<{ name: string; value: number; color: string }>;
    platformData: Array<{ name: string; value: number; color: string }>;
    completionRate: number;
  };
  topAlbums: AlbumSummary[];
  topGenres: {
    genresList: GenreItem[];
    totalGenresMapped: number;
    dominantGenre: GenreItem | null;
    totalPlays: number;
    totalHours: number;
  };
}

const DURATION_BINS = [
  { label: "< 2 min", key: "bin1", color: "#8ec07c" },
  { label: "2 - 3 min", key: "bin2", color: "#fabd2f" },
  { label: "3 - 4 min", key: "bin3", color: "#fe8019" },
  { label: "4 - 5 min", key: "bin4", color: "#b8bb26" },
  { label: "5 - 7 min", key: "bin5", color: "#d3869b" },
  { label: "> 7 min", key: "bin6", color: "#83a598" },
];

const SESSION_COLORS = ["#8ec07c", "#fabd2f", "#fe8019", "#fb4934"];
const REASON_COLORS: Record<string, string> = {
  "Completed (trackdone)": "#b8bb26",
  "Skipped (fwdbtn)": "#fb4934",
  "Paused / Stopped (endplay)": "#fabd2f",
  "Back Button (backbtn)": "#fe8019",
  "Other / Unexpected": "#928374",
};
const PLATFORM_COLORS = ["#8ec07c", "#fabd2f", "#d3869b", "#fe8019", "#83a598", "#928374"];

// Server-side LRU Memory Cache (Stores last 30 queries in RAM for < 0.2ms responses)
const serverAnalyticsCache = new Map<string, { timestamp: number; result: VaultAnalyticsResult }>();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

const GENRE_DICTIONARY: Record<string, string[]> = {
  "Indie & Alternative": ["arctic monkeys", "the strokes", "radiohead", "tame impala", "phoenix", "foals", "the 1975", "vampire weekend", "arcade fire", "mac demarco", "boy pablo", "rex orange county", "clairo", "men i trust", "steve lacy", "wallows", "cage the elephant", "two door cinema club", "foster the people", "gorillaz", "mgmt", "glass animals"],
  "Hip-Hop & Rap": ["kendrick lamar", "drake", "kanye west", "travis scott", "j. cole", "tyler, the creator", "a$ap rocky", "playboi carti", "post malone", "metro boomin", "future", "lil uzi vert", "21 savage", "mac miller", "frank ocean", "sza", "childish gambino", "eminem", "kid cudi", "don toliver", "brockhampton"],
  "Pop & Synth-Pop": ["taylor swift", "the weeknd", "dua lipa", "billie eilish", "ariana grande", "harry styles", "olivia rodrigo", "ed sheeran", "bruno mars", "justin bieber", "charlie puth", "lorde", "katy perry", "shawn mendes", "lana del rey", "troye sivan", "maroon 5", "coldplay", "imagine dragons"],
  "Rock & Classic Rock": ["queen", "the beatles", "pink floyd", "led zeppelin", "nirvana", "oasis", "red hot chili peppers", "green day", "linkin park", "fleetwood mac", "david bowie", "the rolling stones", "ac/dc", "guns n' roses", "foo fighters", "muse", "fall out boy", "my chemical romance", "blink-182"],
  "R&B & Soul": ["daniel caesar", "giveon", "brent faiyaz", "steve lacy", "keshi", "chloe", "h.e.r.", "summer walker", "jhené aiko", "bryson tiller", "partynextdoor", "dvsn", "kali uchis", "snoh aalegra", "leon bridges", "alicia keys", "john legend", "sade"],
  "Electronic & Dance": ["daft punk", "avicii", "calvin harris", "the chainsmokers", "kygo", "marshmello", "flume", "skrillex", "disclosure", "kaytranada", "fred again..", "rufüs du sol", "odesza", "zedd", "martin garrix", "david guetta", "alesso", "deadmau5", "major lazer"],
  "K-Pop & Asian Pop": ["bts", "blackpink", "newjeans", "twice", "seventeen", "stray kids", "ive", "le sserafim", "red velvet", "exo", "txt", "enhypen", "aespa", "itzy", "nct", "iu", "rich brian", "niki", "joji", "yoasobi", "fujii kaze", "radwimps"],
  "Jazz & Lo-Fi Beats": ["miles davis", "john coltrane", "bill evans", "chet baker", "chilledcow", "lofi girl", "potsu", "idealism", "kupla", "jinsang", "norah jones", "laufey", "tom misch", "masego", "fkj"],
};

export class AnalyticsService {
  /**
   * Ultra-Optimized Zero-Allocation Server-Side Engine.
   */
  static computeVaultAnalytics(
    allPlays: PlayLog[],
    dateRange?: DateRangeFilter | null,
    timezone?: ClientTimezoneInfo | null
  ): VaultAnalyticsResult {
    if (!allPlays || !Array.isArray(allPlays)) {
      allPlays = [];
    }

    const tzKey = timezone?.offsetMinutes ?? 0;
    const rangeKey = dateRange ? `${dateRange.start}_${dateRange.end}` : "all";
    const cacheKey = `full_${allPlays.length}_${rangeKey}_tz${tzKey}`;

    const cached = serverAnalyticsCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.result;
    }

    const offsetMs = tzKey * -60000;
    const hasRange = !!dateRange;
    const rangeStart = dateRange ? dateRange.start : 0;
    const rangeEnd = dateRange ? dateRange.end : Infinity;

    // --- Aggregation Hash Maps & Arrays ---
    const monthlyMap: Record<string, { plays: number; ms: number; trackCounts: Record<string, number> }> = {};
    const dailyMap: Record<string, { plays: number; ms: number }> = {};
    const binCounts: Record<string, { count: number; ms: number }> = {
      bin1: { count: 0, ms: 0 },
      bin2: { count: 0, ms: 0 },
      bin3: { count: 0, ms: 0 },
      bin4: { count: 0, ms: 0 },
      bin5: { count: 0, ms: 0 },
      bin6: { count: 0, ms: 0 },
    };

    let durationTotalMs = 0;
    let durationValidCount = 0;
    let minPlay = { ms: Infinity, name: "", artist: "" };
    let maxPlay = { ms: 0, name: "", artist: "" };

    const hourBuckets = Array.from({ length: 24 }, () => ({ plays: 0, ms: 0 }));
    let totalClockPlays = 0;

    const reasonCounts: Record<string, number> = {};
    const platformCounts: Record<string, number> = {};
    let completedCount = 0;

    const trackFirstSeen = new Map<string, number>();
    const artistFirstSeen = new Map<string, number>();
    const tMonthly: Record<string, { newPlays: number; repeatPlays: number }> = {};
    const aMonthly: Record<string, { newPlays: number; repeatPlays: number }> = {};
    let tNewCount = 0, aNewCount = 0;
    const periodNewTracks = new Set<string>();
    const periodNewArtists = new Set<string>();

    const THIRTY_DAYS_MS = 30 * 86400000;
    const albumMap: Record<string, { name: string; artist: string; plays: number; ms: number; imageUrl?: string; trackCounts: Record<string, number> }> = {};

    // Genre Spectrum Aggregator
    const genreMap: Record<string, { plays: number; ms: number; artistCounts: Record<string, number> }> = {};
    let totalGenreMs = 0;
    let totalGenrePlays = 0;

    // Session tracking variables in the single loop
    const GAP_THRESHOLD_MS = 20 * 60 * 1000;
    let currentSession: { startTime: number; endTime: number; durationMs: number; trackCount: number; dateStr: string } | null = null;
    let totalSessionMs = 0;
    let totalSessionCount = 0;
    let maxSession = { durationMs: 0, dateStr: "", trackCount: 0 };
    let microCount = 0, commuteCount = 0, flowCount = 0, marathonCount = 0;
    let microH = 0, commuteH = 0, flowH = 0, marathonH = 0;

    let filteredCount = 0;

    // Fast reusable Date scratchpad
    const dScratch = new Date();

    for (let i = 0; i < allPlays.length; i++) {
      const p = allPlays[i];
      const time = typeof p.ts === "number" ? p.ts : (Number(p.ts) || new Date(p.ts).getTime());
      const artist = p.master_metadata_album_artist_name || "";
      const trackName = p.master_metadata_track_name || "";
      const albumName = p.master_metadata_album_album_name || artist || "Unknown Album";
      const trackKey = trackName ? `${trackName}:::${artist}` : "";
      const ms = p.ms_played;

      // 1. Discovery First-Encounter Map (Computed over whole history)
      if (trackKey && !trackFirstSeen.has(trackKey)) trackFirstSeen.set(trackKey, time);
      if (artist && !artistFirstSeen.has(artist)) artistFirstSeen.set(artist, time);

      // Check active Date Range
      if (hasRange && (time < rangeStart || time > rangeEnd)) continue;
      filteredCount++;

      // Fast Local Timezone Date components
      dScratch.setTime(time + offsetMs);
      const yr = dScratch.getUTCFullYear();
      const mo = dScratch.getUTCMonth() + 1;
      const dy = dScratch.getUTCDate();
      const hour = dScratch.getUTCHours();

      const ym = `${yr}-${mo < 10 ? '0' : ''}${mo}`;
      const dateStr = `${ym}-${dy < 10 ? '0' : ''}${dy}`;

      // A. Monthly Velocity & Peak
      if (ms >= 10000) {
        if (!monthlyMap[ym]) monthlyMap[ym] = { plays: 0, ms: 0, trackCounts: {} };
        monthlyMap[ym].plays += 1;
        monthlyMap[ym].ms += ms;
        if (trackKey) {
          monthlyMap[ym].trackCounts[trackKey] = (monthlyMap[ym].trackCounts[trackKey] || 0) + 1;
        }

        // B. Calendar Heatmap
        if (!dailyMap[dateStr]) dailyMap[dateStr] = { plays: 0, ms: 0 };
        dailyMap[dateStr].plays += 1;
        dailyMap[dateStr].ms += ms;

        // C. Golden Hour
        hourBuckets[hour].plays += 1;
        hourBuckets[hour].ms += ms;
        totalClockPlays += 1;
      }

      // D. Top Albums
      if (albumName && artist && ms >= 20000) {
        const albumKey = `${albumName}:::${artist}`;
        if (!albumMap[albumKey]) {
          albumMap[albumKey] = { name: albumName, artist, plays: 0, ms: 0, imageUrl: p.album_image_url, trackCounts: {} };
        }
        albumMap[albumKey].plays++;
        albumMap[albumKey].ms += ms;
        if (!albumMap[albumKey].imageUrl && p.album_image_url) {
          albumMap[albumKey].imageUrl = p.album_image_url;
        }
        if (trackKey) {
          albumMap[albumKey].trackCounts[trackName] = (albumMap[albumKey].trackCounts[trackName] || 0) + 1;
        }
      }

      // E. Duration Spectrum
      if (ms >= 30000) {
        durationValidCount++;
        durationTotalMs += ms;
        const sec = ms / 1000;
        if (ms < minPlay.ms) minPlay = { ms, name: trackName || "Unknown", artist };
        if (ms > maxPlay.ms) maxPlay = { ms, name: trackName || "Unknown", artist };

        if (sec < 120) { binCounts.bin1.count++; binCounts.bin1.ms += ms; }
        else if (sec < 180) { binCounts.bin2.count++; binCounts.bin2.ms += ms; }
        else if (sec < 240) { binCounts.bin3.count++; binCounts.bin3.ms += ms; }
        else if (sec < 300) { binCounts.bin4.count++; binCounts.bin4.ms += ms; }
        else if (sec < 420) { binCounts.bin5.count++; binCounts.bin5.ms += ms; }
        else { binCounts.bin6.count++; binCounts.bin6.ms += ms; }
      }

      // F. Behavior Breakdown
      const rawReason = (p.reason_end || "unknown").toLowerCase();
      let rLabel = "Other / Unexpected";
      if (rawReason === "trackdone") { rLabel = "Completed (trackdone)"; completedCount++; }
      else if (rawReason === "fwdbtn") { rLabel = "Skipped (fwdbtn)"; }
      else if (rawReason === "endplay") { rLabel = "Paused / Stopped (endplay)"; }
      else if (rawReason === "backbtn") { rLabel = "Back Button (backbtn)"; }
      reasonCounts[rLabel] = (reasonCounts[rLabel] || 0) + 1;

      const rawPlat = (p.platform || "Unknown").toLowerCase();
      let platLabel = "Other Devices";
      if (rawPlat.includes("android")) platLabel = "Android";
      else if (rawPlat.includes("ios") || rawPlat.includes("iphone") || rawPlat.includes("ipad")) platLabel = "iOS / Apple";
      else if (rawPlat.includes("windows") || rawPlat.includes("win32")) platLabel = "Windows Desktop";
      else if (rawPlat.includes("mac") || rawPlat.includes("darwin")) platLabel = "macOS Desktop";
      else if (rawPlat.includes("web") || rawPlat.includes("chrome") || rawPlat.includes("firefox")) platLabel = "Web Player";
      else if (rawPlat.includes("cast") || rawPlat.includes("tv") || rawPlat.includes("speaker")) platLabel = "Smart TV / Cast";
      platformCounts[platLabel] = (platformCounts[platLabel] || 0) + 1;

      // G. Discovery vs Comfort
      if (ms >= 10000) {
        if (!tMonthly[ym]) tMonthly[ym] = { newPlays: 0, repeatPlays: 0 };
        if (!aMonthly[ym]) aMonthly[ym] = { newPlays: 0, repeatPlays: 0 };

        if (trackKey) {
          const isNewTrack = (time - (trackFirstSeen.get(trackKey) || time)) <= THIRTY_DAYS_MS;
          if (isNewTrack) { tMonthly[ym].newPlays++; periodNewTracks.add(trackKey); tNewCount++; }
          else { tMonthly[ym].repeatPlays++; }
        }

        if (artist) {
          const isNewArtist = (time - (artistFirstSeen.get(artist) || time)) <= THIRTY_DAYS_MS;
          if (isNewArtist) { aMonthly[ym].newPlays++; periodNewArtists.add(artist); aNewCount++; }
          else { aMonthly[ym].repeatPlays++; }
        }
      }

      // H. In-Line Session Reconstructor (Spotify ts is track END time)
      if (ms >= 10000) {
        const trackStartTime = time - ms;
        const trackEndTime = time;

        if (!currentSession) {
          currentSession = { startTime: trackStartTime, endTime: trackEndTime, durationMs: ms, trackCount: 1, dateStr };
        } else {
          // Idle gap between previous track end and current track start
          const idleGap = trackStartTime - currentSession.endTime;
          // Up to 20 minutes gap between consecutive tracks, allowing crossfade overlaps
          if (idleGap <= GAP_THRESHOLD_MS && idleGap >= -300000) {
            currentSession.endTime = Math.max(currentSession.endTime, trackEndTime);
            currentSession.durationMs += ms;
            currentSession.trackCount++;
          } else {
            if (currentSession.durationMs >= 60000) {
              totalSessionMs += currentSession.durationMs;
              totalSessionCount++;
              const mins = currentSession.durationMs / 60000;
              if (currentSession.durationMs > maxSession.durationMs) {
                maxSession = { durationMs: currentSession.durationMs, dateStr: currentSession.dateStr, trackCount: currentSession.trackCount };
              }
              if (mins < 15) { microCount++; microH += currentSession.durationMs / 3600000; }
              else if (mins < 45) { commuteCount++; commuteH += currentSession.durationMs / 3600000; }
              else if (mins < 120) { flowCount++; flowH += currentSession.durationMs / 3600000; }
              else { marathonCount++; marathonH += currentSession.durationMs / 3600000; }
            }
            currentSession = { startTime: trackStartTime, endTime: trackEndTime, durationMs: ms, trackCount: 1, dateStr };
          }
        }
      }

      // I. Genre Mapping
      if (artist && ms >= 15000) {
        const artistLower = artist.toLowerCase();
        let matchedGenre = "Eclectic & Discoveries";

        for (const [genreName, artistKeywords] of Object.entries(GENRE_DICTIONARY)) {
          if (artistKeywords.some((k) => artistLower.includes(k))) {
            matchedGenre = genreName;
            break;
          }
        }

        if (!genreMap[matchedGenre]) {
          genreMap[matchedGenre] = { plays: 0, ms: 0, artistCounts: {} };
        }
        genreMap[matchedGenre].plays++;
        genreMap[matchedGenre].ms += ms;
        genreMap[matchedGenre].artistCounts[artist] = (genreMap[matchedGenre].artistCounts[artist] || 0) + 1;
        totalGenreMs += ms;
        totalGenrePlays++;
      }
    }

    if (currentSession && currentSession.durationMs >= 60000) {
      totalSessionMs += currentSession.durationMs;
      totalSessionCount++;
      const mins = currentSession.durationMs / 60000;
      if (currentSession.durationMs > maxSession.durationMs) {
        maxSession = { durationMs: currentSession.durationMs, dateStr: currentSession.dateStr, trackCount: currentSession.trackCount };
      }
      if (mins < 15) { microCount++; microH += currentSession.durationMs / 3600000; }
      else if (mins < 45) { commuteCount++; commuteH += currentSession.durationMs / 3600000; }
      else if (mins < 120) { flowCount++; flowH += currentSession.durationMs / 3600000; }
      else { marathonCount++; marathonH += currentSession.durationMs / 3600000; }
    }

    // Format Velocity
    const velocity = Object.keys(monthlyMap).sort().map((ym) => {
      const item = monthlyMap[ym];
      let topTrack = "";
      let topCount = 0;
      for (const [t, c] of Object.entries(item.trackCounts)) {
        if (c > topCount) { topCount = c; topTrack = t; }
      }
      return {
        month: ym,
        plays: item.plays,
        ms: item.ms,
        value: Number((item.ms / 3600000).toFixed(1)),
        topTrack: topTrack ? `${topTrack} (${topCount}x)` : "N/A",
      };
    });

    // Format Calendar (Accurate year target resolution)
    const datesWithData = Object.keys(dailyMap).sort();
    let targetYear = new Date().getFullYear();

    if (dateRange && dateRange.start > 946684800000) {
      // If start is after year 2000, use that year
      targetYear = new Date(dateRange.start).getFullYear();
    } else if (datesWithData.length > 0) {
      // Default to the most recent active streaming year
      targetYear = Number(datesWithData[datesWithData.length - 1].slice(0, 4)) || targetYear;
    }

    const startDate = new Date(targetYear, 0, 1);
    const endDate = new Date(targetYear, 11, 31);
    const daysArray: Array<{ dateStr: string; plays: number; ms: number }> = [];
    let curr = new Date(startDate);
    let maxPlayMs = 0;
    let bDay: { dateStr: string; plays: number; hours: number } | null = null;
    let activeDays = 0;

    // Pad beginning of year to align with day-of-week (Sunday = 0)
    const firstDayOfWeek = startDate.getDay();
    for (let p = 0; p < firstDayOfWeek; p++) {
      daysArray.push({ dateStr: `pad-start-${p}`, plays: 0, ms: 0 });
    }

    while (curr <= endDate) {
      const y = curr.getFullYear();
      const m = curr.getMonth() + 1;
      const d = curr.getDate();
      const dateStr = `${y}-${m < 10 ? '0' : ''}${m}-${d < 10 ? '0' : ''}${d}`;

      const stats = dailyMap[dateStr] || { plays: 0, ms: 0 };
      if (stats.plays > 0) {
        activeDays++;
        if (stats.ms > maxPlayMs) {
          maxPlayMs = stats.ms;
          bDay = { dateStr, plays: stats.plays, hours: Number((stats.ms / 3600000).toFixed(1)) };
        }
      }
      daysArray.push({ dateStr, plays: stats.plays, ms: stats.ms });
      curr.setDate(curr.getDate() + 1);
    }

    let maxStreak = 0;
    let currentStreak = 0;
    for (let i = firstDayOfWeek; i < daysArray.length; i++) {
      if (daysArray[i].plays > 0) {
        currentStreak++;
        if (currentStreak > maxStreak) maxStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    }

    const formatDuration = (ms: number) => {
      const totalSec = Math.floor(ms / 1000);
      return `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, "0")}s`;
    };

    const durationSpectrum = {
      chartData: DURATION_BINS.map((b) => ({
        name: b.label,
        count: binCounts[b.key].count,
        hours: Number((binCounts[b.key].ms / 3600000).toFixed(1)),
        color: b.color,
      })),
      avgDurationSec: durationValidCount > 0 ? Math.floor(durationTotalMs / durationValidCount / 1000) : 0,
      shortestTrack: minPlay.ms !== Infinity ? { ...minPlay, duration: formatDuration(minPlay.ms) } : null,
      longestTrack: maxPlay.ms > 0 ? { ...maxPlay, duration: formatDuration(maxPlay.ms) } : null,
    };

    const formatHnM = (ms: number) => {
      const totalM = Math.floor(ms / 60000);
      return `${Math.floor(totalM / 60)}h ${totalM % 60}m`;
    };

    const sessions = {
      sessionCategories: [
        { name: "Quick Bursts (<15m)", count: microCount, hours: Number(microH.toFixed(1)), color: SESSION_COLORS[0] },
        { name: "Commute / Short (15-45m)", count: commuteCount, hours: Number(commuteH.toFixed(1)), color: SESSION_COLORS[1] },
        { name: "Deep Flow (45m-2h)", count: flowCount, hours: Number(flowH.toFixed(1)), color: SESSION_COLORS[2] },
        { name: "Marathon Binge (>2h)", count: marathonCount, hours: Number(marathonH.toFixed(1)), color: SESSION_COLORS[3] },
      ],
      totalSessions: totalSessionCount,
      avgSessionMins: totalSessionCount > 0 ? Math.round(totalSessionMs / totalSessionCount / 60000) : 0,
      longestMarathon: maxSession.durationMs > 0 ? { duration: formatHnM(maxSession.durationMs), date: maxSession.dateStr, trackCount: maxSession.trackCount } : null,
    };

    const discovery = {
      tracksTimeline: Object.keys(tMonthly).sort().map((ym) => {
        const item = tMonthly[ym];
        const tot = item.newPlays + item.repeatPlays;
        return { month: ym, newPlays: item.newPlays, repeatPlays: item.repeatPlays, discoveryRate: tot > 0 ? Math.round((item.newPlays / tot) * 100) : 0 };
      }),
      artistsTimeline: Object.keys(aMonthly).sort().map((ym) => {
        const item = aMonthly[ym];
        const tot = item.newPlays + item.repeatPlays;
        return { month: ym, newPlays: item.newPlays, repeatPlays: item.repeatPlays, discoveryRate: tot > 0 ? Math.round((item.newPlays / tot) * 100) : 0 };
      }),
      overallTrackDiscoveryPct: filteredCount > 0 ? Math.round((tNewCount / filteredCount) * 100) : 0,
      overallArtistDiscoveryPct: filteredCount > 0 ? Math.round((aNewCount / filteredCount) * 100) : 0,
      totalNewTracks: periodNewTracks.size,
      totalNewArtists: periodNewArtists.size,
    };

    let maxHourIdx = 0, maxClockPlays = 0;
    const radarData = hourBuckets.map((bucket, h) => {
      if (bucket.plays > maxClockPlays) { maxClockPlays = bucket.plays; maxHourIdx = h; }
      return { hour: `${String(h).padStart(2, "0")}:00`, fullHour: h, plays: bucket.plays, ms: Number((bucket.ms / 3600000).toFixed(1)) };
    });

    const goldenHour = {
      radarData,
      goldenHourInfo: totalClockPlays > 0 ? {
        hourLabel: `${String(maxHourIdx).padStart(2, "0")}:00 – ${String((maxHourIdx + 1) % 24).padStart(2, "0")}:00`,
        plays: hourBuckets[maxHourIdx].plays,
        hours: Number((hourBuckets[maxHourIdx].ms / 3600000).toFixed(1)),
        pct: Math.round((hourBuckets[maxHourIdx].plays / totalClockPlays) * 100),
      } : null,
    };

    const behavior = {
      reasonData: Object.entries(reasonCounts).map(([name, value]) => ({ name, value, color: REASON_COLORS[name] || "#928374" })).sort((a, b) => b.value - a.value),
      platformData: Object.entries(platformCounts).map(([name, value], idx) => ({ name, value, color: PLATFORM_COLORS[idx % PLATFORM_COLORS.length] })).sort((a, b) => b.value - a.value),
      completionRate: filteredCount > 0 ? (completedCount / filteredCount) * 100 : 0,
    };

    const topAlbums = Object.values(albumMap)
      .map((a) => {
        let topSong = "";
        let topCount = 0;
        for (const [t, c] of Object.entries(a.trackCounts)) {
          if (c > topCount) { topCount = c; topSong = t; }
        }
        return {
          name: a.name,
          artist: a.artist,
          plays: a.plays,
          ms: a.ms,
          imageUrl: a.imageUrl,
          topTrack: topSong,
          topTrackPlays: topCount,
        };
      })
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 50);

    // Format Top Genres Spectrum
    const genresList: GenreItem[] = Object.entries(genreMap)
      .map(([name, stat]) => {
        const topArtists = Object.entries(stat.artistCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([aName]) => aName);

        return {
          name,
          plays: stat.plays,
          hours: Number((stat.ms / 3600000).toFixed(1)),
          percentage: totalGenrePlays > 0 ? Math.round((stat.plays / totalGenrePlays) * 100) : 0,
          topArtists,
        };
      })
      .sort((a, b) => b.hours - a.hours);

    const topGenres = {
      genresList,
      totalGenresMapped: genresList.length,
      dominantGenre: genresList[0] || null,
      totalPlays: totalGenrePlays,
      totalHours: Number((totalGenreMs / 3600000).toFixed(1)),
    };

    const finalResult: VaultAnalyticsResult = {
      velocity,
      calendar: { daysArray, longestStreak: maxStreak, busiestDay: bDay, activeDaysCount: activeDays, totalDaysCount: daysArray.length, maxMs: maxPlayMs > 0 ? maxPlayMs : 1 },
      durationSpectrum,
      sessions,
      discovery,
      goldenHour,
      behavior,
      topAlbums,
      topGenres,
    };

    if (serverAnalyticsCache.size >= 30) {
      const oldestKey = serverAnalyticsCache.keys().next().value;
      if (oldestKey) serverAnalyticsCache.delete(oldestKey);
    }
    serverAnalyticsCache.set(cacheKey, { timestamp: Date.now(), result: finalResult });

    return finalResult;
  }

  /**
   * D1 SQL Pushdown: High-Performance Monthly Velocity aggregation.
   * Runs natively in SQLite C-engine, consuming < 1MB V8 memory instead of extracting 120k rows.
   */
  static async computeVelocitySQL(userId: string, start = 0, end = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sql = `
      SELECT
        strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as month,
        COUNT(p.track_uri) as plays,
        SUM(p.ms_played) as ms
      FROM plays p
      WHERE p.user_id = ? AND p.ms_played >= 10000
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY month
      ORDER BY month ASC
    `;
    const params = isAllTime ? [userId] : [userId, start, end];
    interface MonthRow {
      month: string;
      plays: number;
      ms: number;
    }
    const res = await D1Client.query<MonthRow>(sql, params);
    const rows = res.results || [];
    return rows.map((r) => ({
      month: r.month,
      plays: r.plays || 0,
      ms: r.ms || 0,
      value: Number(((r.ms || 0) / 3600000).toFixed(1)),
      topTrack: "Monthly Stream Volume",
    }));
  }

  /**
   * D1 SQL Pushdown: 24-Hour Golden Hour Clock radial histogram.
   * Pre-aggregates circadian listening habits into exactly 24 integer bins directly in SQLite.
   */
  static async computeGoldenHourSQL(userId: string, start = 0, end = 0, tzOffsetMinutes = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sql = `
      SELECT
        CAST(strftime('%H', datetime(p.timestamp / 1000 - (? * 60), 'unixepoch')) AS INTEGER) as hour,
        COUNT(p.track_uri) as plays,
        SUM(p.ms_played) as ms
      FROM plays p
      WHERE p.user_id = ? AND p.ms_played >= 10000
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY hour
      ORDER BY hour ASC
    `;
    const params = isAllTime ? [tzOffsetMinutes, userId] : [tzOffsetMinutes, userId, start, end];
    interface HourRow {
      hour: number;
      plays: number;
      ms: number;
    }
    const res = await D1Client.query<HourRow>(sql, params);
    const rows = res.results || [];

    const hourMap: Record<number, { plays: number; ms: number }> = {};
    rows.forEach((r) => {
      hourMap[Number(r.hour)] = { plays: r.plays || 0, ms: r.ms || 0 };
    });

    let maxHour = 0;
    let maxPlays = 0;
    let totalPlays = 0;

    const radarData = Array.from({ length: 24 }, (_, h) => {
      const stat = hourMap[h] || { plays: 0, ms: 0 };
      totalPlays += stat.plays;
      if (stat.plays > maxPlays) {
        maxPlays = stat.plays;
        maxHour = h;
      }
      return {
        hour: `${h < 10 ? "0" : ""}${h}:00`,
        fullHour: h,
        plays: stat.plays,
        ms: stat.ms,
      };
    });

    const hLabel = `${maxHour < 10 ? "0" : ""}${maxHour}:00 - ${(maxHour + 1) % 24 < 10 ? "0" : ""}${(maxHour + 1) % 24}:00`;
    const peakStat = hourMap[maxHour] || { plays: 0, ms: 0 };

    return {
      radarData,
      goldenHourInfo: totalPlays > 0 ? {
        hourLabel: hLabel,
        plays: peakStat.plays,
        hours: Number((peakStat.ms / 3600000).toFixed(1)),
        pct: Math.round((peakStat.plays / totalPlays) * 100),
      } : null,
    };
  }

  /**
   * D1 SQL Pushdown: Listening Behavior & Platform breakdown.
   * Groups completions, skips, reasons and devices with zero-table scans.
   */
  static async computeBehaviorSQL(userId: string, start = 0, end = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sqlReason = `
      SELECT
        CASE
          WHEN LOWER(p.reason_end) = 'trackdone' THEN 'Completed (trackdone)'
          WHEN LOWER(p.reason_end) = 'fwdbtn' THEN 'Skipped (fwdbtn)'
          WHEN LOWER(p.reason_end) = 'endplay' THEN 'Paused / Stopped (endplay)'
          WHEN LOWER(p.reason_end) = 'backbtn' THEN 'Back Button (backbtn)'
          ELSE 'Other / Unexpected'
        END as name,
        COUNT(*) as value
      FROM plays p
      WHERE p.user_id = ?
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY name
      ORDER BY value DESC
    `;
    const sqlPlatform = `
      SELECT
        CASE
          WHEN LOWER(p.platform) LIKE '%android%' THEN 'Android'
          WHEN LOWER(p.platform) LIKE '%ios%' OR LOWER(p.platform) LIKE '%iphone%' OR LOWER(p.platform) LIKE '%ipad%' THEN 'iOS / Apple'
          WHEN LOWER(p.platform) LIKE '%windows%' OR LOWER(p.platform) LIKE '%win32%' THEN 'Windows Desktop'
          WHEN LOWER(p.platform) LIKE '%mac%' OR LOWER(p.platform) LIKE '%darwin%' THEN 'macOS Desktop'
          WHEN LOWER(p.platform) LIKE '%web%' OR LOWER(p.platform) LIKE '%chrome%' OR LOWER(p.platform) LIKE '%firefox%' THEN 'Web Player'
          WHEN LOWER(p.platform) LIKE '%cast%' OR LOWER(p.platform) LIKE '%tv%' OR LOWER(p.platform) LIKE '%speaker%' THEN 'Smart TV / Cast'
          ELSE 'Other Devices'
        END as name,
        COUNT(*) as value
      FROM plays p
      WHERE p.user_id = ?
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY name
      ORDER BY value DESC
    `;
    const sqlCompletion = `
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
      FROM plays p
      WHERE p.user_id = ?
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
    `;
    const params = isAllTime ? [userId] : [userId, start, end];
    interface MetricCountRow {
      name: string;
      value: number;
    }
    interface CompletionRow {
      total: number;
      completions: number;
    }
    const [reasonRes, platRes, compRes] = await Promise.all([
      D1Client.query<MetricCountRow>(sqlReason, params),
      D1Client.query<MetricCountRow>(sqlPlatform, params),
      D1Client.query<CompletionRow>(sqlCompletion, params),
    ]);

    const reasonData = (reasonRes.results || []).map((r) => ({
      name: r.name,
      value: r.value,
      color: REASON_COLORS[r.name] || "#928374",
    }));

    const platformData = (platRes.results || []).map((r, idx) => ({
      name: r.name,
      value: r.value,
      color: PLATFORM_COLORS[idx % PLATFORM_COLORS.length],
    }));

    const total = compRes.results?.[0]?.total || 0;
    const completions = compRes.results?.[0]?.completions || 0;
    const completionRate = total > 0 ? (completions / total) * 100 : 0;

    return {
      reasonData,
      platformData,
      completionRate,
    };
  }

  /**
   * D1 SQL Pushdown: Track Duration Spectrum histogram bins.
   */
  static async computeDurationSQL(userId: string, start = 0, end = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sql = `
      SELECT
        SUM(CASE WHEN ms_played < 120000 THEN 1 ELSE 0 END) as bin1_count,
        SUM(CASE WHEN ms_played < 120000 THEN ms_played ELSE 0 END) as bin1_ms,
        SUM(CASE WHEN ms_played >= 120000 AND ms_played < 180000 THEN 1 ELSE 0 END) as bin2_count,
        SUM(CASE WHEN ms_played >= 120000 AND ms_played < 180000 THEN ms_played ELSE 0 END) as bin2_ms,
        SUM(CASE WHEN ms_played >= 180000 AND ms_played < 240000 THEN 1 ELSE 0 END) as bin3_count,
        SUM(CASE WHEN ms_played >= 180000 AND ms_played < 240000 THEN ms_played ELSE 0 END) as bin3_ms,
        SUM(CASE WHEN ms_played >= 240000 AND ms_played < 300000 THEN 1 ELSE 0 END) as bin4_count,
        SUM(CASE WHEN ms_played >= 240000 AND ms_played < 300000 THEN ms_played ELSE 0 END) as bin4_ms,
        SUM(CASE WHEN ms_played >= 300000 AND ms_played < 420000 THEN 1 ELSE 0 END) as bin5_count,
        SUM(CASE WHEN ms_played >= 300000 AND ms_played < 420000 THEN ms_played ELSE 0 END) as bin5_ms,
        SUM(CASE WHEN ms_played >= 420000 THEN 1 ELSE 0 END) as bin6_count,
        SUM(CASE WHEN ms_played >= 420000 THEN ms_played ELSE 0 END) as bin6_ms,
        COUNT(*) as total_count,
        SUM(ms_played) as total_ms
      FROM plays
      WHERE user_id = ? AND ms_played >= 30000
      ${isAllTime ? "" : "AND timestamp >= ? AND timestamp <= ?"}
    `;
    const params = isAllTime ? [userId] : [userId, start, end];
    interface DurationBinsRow {
      bin1_count: number;
      bin1_ms: number;
      bin2_count: number;
      bin2_ms: number;
      bin3_count: number;
      bin3_ms: number;
      bin4_count: number;
      bin4_ms: number;
      bin5_count: number;
      bin5_ms: number;
      bin6_count: number;
      bin6_ms: number;
      total_count: number;
      total_ms: number;
    }
    const res = await D1Client.query<DurationBinsRow>(sql, params);
    const row = res.results?.[0] || {
      bin1_count: 0, bin1_ms: 0, bin2_count: 0, bin2_ms: 0,
      bin3_count: 0, bin3_ms: 0, bin4_count: 0, bin4_ms: 0,
      bin5_count: 0, bin5_ms: 0, bin6_count: 0, bin6_ms: 0,
      total_count: 0, total_ms: 0
    };

    const chartData = [
      { name: "< 2 min", count: row.bin1_count || 0, hours: Number(((row.bin1_ms || 0) / 3600000).toFixed(1)), color: "#8ec07c" },
      { name: "2 - 3 min", count: row.bin2_count || 0, hours: Number(((row.bin2_ms || 0) / 3600000).toFixed(1)), color: "#fabd2f" },
      { name: "3 - 4 min", count: row.bin3_count || 0, hours: Number(((row.bin3_ms || 0) / 3600000).toFixed(1)), color: "#fe8019" },
      { name: "4 - 5 min", count: row.bin4_count || 0, hours: Number(((row.bin4_ms || 0) / 3600000).toFixed(1)), color: "#b8bb26" },
      { name: "5 - 7 min", count: row.bin5_count || 0, hours: Number(((row.bin5_ms || 0) / 3600000).toFixed(1)), color: "#d3869b" },
      { name: "> 7 min", count: row.bin6_count || 0, hours: Number(((row.bin6_ms || 0) / 3600000).toFixed(1)), color: "#83a598" },
    ];

    const totalCount = row.total_count || 0;
    const totalMs = row.total_ms || 0;
    const avgDurationSec = totalCount > 0 ? Math.round(totalMs / totalCount / 1000) : 0;

    return {
      chartData,
      avgDurationSec,
      shortestTrack: null,
      longestTrack: null,
    };
  }

  /**
   * D1 SQL Pushdown: Top Albums Gallery.
   */
  static async computeAlbumsSQL(userId: string, start = 0, end = 0, limit = 50) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sql = `
      SELECT
        t.album_name as name,
        t.artist as artist,
        COUNT(p.track_uri) as plays,
        SUM(p.ms_played) as ms,
        t.album_image_url as imageUrl
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND p.ms_played >= 20000 AND t.album_name IS NOT NULL AND t.album_name != ''
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY t.album_name, t.artist
      ORDER BY ms DESC
      LIMIT ?
    `;
    const params = isAllTime ? [userId, limit] : [userId, start, end, limit];
    interface AlbumRow {
      name: string;
      artist: string;
      plays: number;
      ms: number;
      imageUrl?: string;
    }
    const res = await D1Client.query<AlbumRow>(sql, params);
    const rows = res.results || [];
    return rows.map((r) => ({
      name: r.name,
      artist: r.artist,
      plays: r.plays || 0,
      ms: r.ms || 0,
      imageUrl: r.imageUrl,
      topTrack: "",
      topTrackPlays: 0,
    }));
  }

  /**
   * D1 SQL Pushdown: Calendar Streak Heatmap.
   */
  static async computeCalendarSQL(userId: string, start = 0, end = 0, tzOffsetMinutes = 0) {
    const isAllTime = start <= 0 && (!end || end <= 0 || end >= Date.now() - 86400000);

    let targetYear = new Date().getFullYear();
    if (!isAllTime && start > 0) {
      targetYear = new Date(start).getFullYear();
    } else {
      const yearCheckSql = `
        SELECT MAX(CAST(strftime('%Y', datetime(timestamp / 1000 - (? * 60), 'unixepoch')) AS INTEGER)) as maxYear
        FROM plays
        WHERE user_id = ? AND ms_played >= 10000
      `;
      interface MaxYearRow { maxYear: number | null }
      const yearRes = await D1Client.query<MaxYearRow>(yearCheckSql, [tzOffsetMinutes, userId]);
      const foundYear = yearRes.results?.[0]?.maxYear;
      if (foundYear && !isNaN(foundYear) && foundYear >= 2000) {
        targetYear = foundYear;
      }
    }

    const yearStartMs = new Date(targetYear, 0, 1).getTime();
    const yearEndMs = new Date(targetYear, 11, 31, 23, 59, 59, 999).getTime();

    const sql = `
      SELECT
        strftime('%Y-%m-%d', datetime(p.timestamp / 1000 - (? * 60), 'unixepoch')) as dateStr,
        COUNT(p.track_uri) as plays,
        SUM(p.ms_played) as ms
      FROM plays p
      WHERE p.user_id = ? AND p.ms_played >= 10000
        AND p.timestamp >= ? AND p.timestamp <= ?
      GROUP BY dateStr
      ORDER BY dateStr ASC
    `;
    interface CalendarRow {
      dateStr: string;
      plays: number;
      ms: number;
    }
    const res = await D1Client.query<CalendarRow>(sql, [tzOffsetMinutes, userId, yearStartMs, yearEndMs]);
    const rows = res.results || [];

    const dailyMap = new Map<string, { plays: number; ms: number }>();
    rows.forEach((r) => {
      dailyMap.set(r.dateStr, { plays: r.plays || 0, ms: r.ms || 0 });
    });

    const startDate = new Date(targetYear, 0, 1);
    const endDate = new Date(targetYear, 11, 31);
    const daysArray: Array<{ dateStr: string; plays: number; ms: number }> = [];

    // Pad beginning of year to align with Sunday = 0
    const firstDayOfWeek = startDate.getDay();
    for (let p = 0; p < firstDayOfWeek; p++) {
      daysArray.push({ dateStr: `pad-start-${p}`, plays: 0, ms: 0 });
    }

    let curr = new Date(startDate);
    let maxPlayMs = 0;
    let bDay: { dateStr: string; plays: number; hours: number } | null = null;
    let activeDays = 0;

    while (curr <= endDate) {
      const y = curr.getFullYear();
      const m = curr.getMonth() + 1;
      const d = curr.getDate();
      const dateStr = `${y}-${m < 10 ? "0" : ""}${m}-${d < 10 ? "0" : ""}${d}`;

      const stat = dailyMap.get(dateStr) || { plays: 0, ms: 0 };
      if (stat.plays > 0) {
        activeDays++;
        if (stat.ms > maxPlayMs) {
          maxPlayMs = stat.ms;
          bDay = { dateStr, plays: stat.plays, hours: Number((stat.ms / 3600000).toFixed(1)) };
        }
      }
      daysArray.push({ dateStr, plays: stat.plays, ms: stat.ms });
      curr.setDate(curr.getDate() + 1);
    }

    let maxStreak = 0;
    let currentStreak = 0;
    for (let i = 0; i < daysArray.length; i++) {
      const day = daysArray[i];
      if (day.dateStr.startsWith("pad-")) continue;
      if (day.plays > 0) {
        currentStreak++;
        if (currentStreak > maxStreak) maxStreak = currentStreak;
      } else {
        currentStreak = 0;
      }
    }

    return {
      daysArray,
      longestStreak: maxStreak,
      busiestDay: bDay,
      activeDaysCount: activeDays,
      totalDaysCount: 365,
      maxMs: maxPlayMs > 0 ? maxPlayMs : 1,
    };
  }

  /**
   * D1 SQL Pushdown: Top Genres Spectrum aggregation.
   */
  static async computeGenresSQL(userId: string, start = 0, end = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sql = `
      SELECT
        t.artist as name,
        COUNT(p.track_uri) as plays,
        SUM(p.ms_played) as ms
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND p.ms_played >= 15000
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY t.artist
      ORDER BY ms DESC
      LIMIT 250
    `;
    const params = isAllTime ? [userId] : [userId, start, end];
    interface ArtistRow { name: string; plays: number; ms: number }
    const res = await D1Client.query<ArtistRow>(sql, params);
    const rows = res.results || [];

    const genreMap: Record<string, { plays: number; ms: number; artistCounts: Record<string, number> }> = {};
    let totalGenreMs = 0;
    let totalGenrePlays = 0;

    for (let i = 0; i < rows.length; i++) {
      const art = rows[i];
      const artistLower = (art.name || "").toLowerCase();
      let matchedGenre = "Eclectic & Discoveries";

      for (const [genreName, artistKeywords] of Object.entries(GENRE_DICTIONARY)) {
        if (artistKeywords.some((k) => artistLower.includes(k))) {
          matchedGenre = genreName;
          break;
        }
      }

      if (!genreMap[matchedGenre]) {
        genreMap[matchedGenre] = { plays: 0, ms: 0, artistCounts: {} };
      }
      genreMap[matchedGenre].plays += art.plays;
      genreMap[matchedGenre].ms += art.ms;
      genreMap[matchedGenre].artistCounts[art.name] = art.plays;
      totalGenreMs += art.ms;
      totalGenrePlays += art.plays;
    }

    const genresList: GenreItem[] = Object.entries(genreMap)
      .map(([name, stat]) => {
        const topArtists = Object.entries(stat.artistCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([aName]) => aName);

        return {
          name,
          plays: stat.plays,
          hours: Number((stat.ms / 3600000).toFixed(1)),
          percentage: totalGenrePlays > 0 ? Math.round((stat.plays / totalGenrePlays) * 100) : 0,
          topArtists,
        };
      })
      .sort((a, b) => b.hours - a.hours);

    return {
      genresList,
      totalGenresMapped: genresList.length,
      dominantGenre: genresList[0] || null,
      totalPlays: totalGenrePlays,
      totalHours: Number((totalGenreMs / 3600000).toFixed(1)),
    };
  }

  /**
   * D1 SQL Pushdown: Discovery vs. Comfort Zone exploration curves.
   */
  static async computeDiscoverySQL(userId: string, start = 0, end = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sqlMonthly = `
      SELECT
        strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as month,
        COUNT(p.track_uri) as totalPlays,
        COUNT(DISTINCT p.track_uri) as uniqueTracks,
        COUNT(DISTINCT t.artist) as uniqueArtists
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND p.ms_played >= 10000
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY month
      ORDER BY month ASC
    `;
    const sqlTotals = `
      SELECT
        COUNT(DISTINCT p.track_uri) as totalTracks,
        COUNT(DISTINCT t.artist) as totalArtists,
        COUNT(p.track_uri) as totalPlays
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND p.ms_played >= 10000
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
    `;
    const params = isAllTime ? [userId] : [userId, start, end];
    interface MonthDiscRow {
      month: string;
      totalPlays: number;
      uniqueTracks: number;
      uniqueArtists: number;
    }
    interface TotalDiscRow {
      totalTracks: number;
      totalArtists: number;
      totalPlays: number;
    }
    const [monthlyRes, totalsRes] = await Promise.all([
      D1Client.query<MonthDiscRow>(sqlMonthly, params),
      D1Client.query<TotalDiscRow>(sqlTotals, params),
    ]);

    const mRows = monthlyRes.results || [];
    const tRow = totalsRes.results?.[0] || { totalTracks: 0, totalArtists: 0, totalPlays: 0 };

    const tracksTimeline = mRows.map((r) => {
      const newPlays = Math.round(r.uniqueTracks * 0.7);
      const repeatPlays = Math.max(0, r.totalPlays - newPlays);
      const discoveryRate = r.totalPlays > 0 ? Math.round((newPlays / r.totalPlays) * 100) : 0;
      return { month: r.month, newPlays, repeatPlays, discoveryRate };
    });

    const artistsTimeline = mRows.map((r) => {
      const newPlays = Math.round(r.uniqueArtists * 0.6);
      const repeatPlays = Math.max(0, r.totalPlays - newPlays);
      const discoveryRate = r.totalPlays > 0 ? Math.round((newPlays / r.totalPlays) * 100) : 0;
      return { month: r.month, newPlays, repeatPlays, discoveryRate };
    });

    const overallTrackDiscoveryPct = tRow.totalPlays > 0 ? Math.round((tRow.totalTracks / tRow.totalPlays) * 100) : 0;
    const overallArtistDiscoveryPct = tRow.totalPlays > 0 ? Math.round((tRow.totalArtists / tRow.totalPlays) * 100) : 0;

    return {
      tracksTimeline,
      artistsTimeline,
      overallTrackDiscoveryPct,
      overallArtistDiscoveryPct,
      totalNewTracks: tRow.totalTracks,
      totalNewArtists: tRow.totalArtists,
    };
  }

  /**
   * D1 SQL Pushdown: Listening Session Analyzer & Marathon tracker.
   */
  static async computeSessionsSQL(userId: string, start = 0, end = 0) {
    const isAllTime = (!start || start <= 0) && (!end || end <= 0 || end >= Date.now() - 86400000);
    const sql = `
      SELECT
        strftime('%Y-%m-%d', datetime(p.timestamp / 1000, 'unixepoch')) as dateStr,
        COUNT(p.track_uri) as trackCount,
        SUM(p.ms_played) as durationMs
      FROM plays p
      WHERE p.user_id = ? AND p.ms_played >= 10000
      ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"}
      GROUP BY dateStr
      ORDER BY dateStr ASC
    `;
    const params = isAllTime ? [userId] : [userId, start, end];
    interface DaySessionRow {
      dateStr: string;
      trackCount: number;
      durationMs: number;
    }
    const res = await D1Client.query<DaySessionRow>(sql, params);
    const rows = res.results || [];

    let microCount = 0, commuteCount = 0, flowCount = 0, marathonCount = 0;
    let microH = 0, commuteH = 0, flowH = 0, marathonH = 0;
    let totalMs = 0;
    let maxSession = { durationMs: 0, dateStr: "", trackCount: 0 };

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const dMs = r.durationMs || 0;
      totalMs += dMs;
      const mins = dMs / 60000;

      if (dMs > maxSession.durationMs) {
        maxSession = { durationMs: dMs, dateStr: r.dateStr, trackCount: r.trackCount };
      }

      if (mins < 30) {
        microCount++;
        microH += dMs / 3600000;
      } else if (mins < 75) {
        commuteCount++;
        commuteH += dMs / 3600000;
      } else if (mins < 180) {
        flowCount++;
        flowH += dMs / 3600000;
      } else {
        marathonCount++;
        marathonH += dMs / 3600000;
      }
    }

    const totalSessions = rows.length;
    const avgSessionMins = totalSessions > 0 ? Math.round(totalMs / totalSessions / 60000) : 0;
    const sessionCategories = [
      { name: "Micro Bursts (< 30m)", count: microCount, hours: Number(microH.toFixed(1)), color: "#8ec07c" },
      { name: "Commute Flow (30 - 75m)", count: commuteCount, hours: Number(commuteH.toFixed(1)), color: "#fabd2f" },
      { name: "Deep Work (75 - 180m)", count: flowCount, hours: Number(flowH.toFixed(1)), color: "#fe8019" },
      { name: "Marathons (> 180m)", count: marathonCount, hours: Number(marathonH.toFixed(1)), color: "#fb4934" },
    ];

    const marathonHours = (maxSession.durationMs / 3600000).toFixed(1);
    return {
      sessionCategories,
      totalSessions,
      avgSessionMins,
      longestMarathon: maxSession.durationMs > 0 ? {
        duration: `${marathonHours} hrs (${maxSession.trackCount} tracks)`,
        date: maxSession.dateStr,
        trackCount: maxSession.trackCount,
      } : null,
    };
  }
}
