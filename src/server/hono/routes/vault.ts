import { Hono } from "hono";
import { HonoEnv } from "../types";
import { auth, spotifyFetch, RestResponse, AnalyticsService } from "@/server";
import {
  KMeansService,
  MarkovService,
  SkipClassifierService,
  TasteEvolutionService,
  ObsessionLifecycleService,
  AnomalyRediscoveryService,
  GenreMigrationService,
  PersonalityProfilerService,
  SoundCapsuleService,
} from "@/server";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";
import { VaultServerCache } from "@/server/cache/vault-cache";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultAnalyticsResult } from "@/server/services/analytics-service";

export const vaultRouter = new Hono<HonoEnv>();

// Helper to resolve session and user ID
async function resolveUser(c: any): Promise<string> {
  const session = await auth().catch(() => null);
  return (
    c.req.query("userId") ||
    c.req.header("X-User-Id") ||
    (session?.user as any)?.id ||
    session?.user?.email ||
    "default-user"
  );
}

function extractChartMetric(analytics: VaultAnalyticsResult, chart: string) {
  switch (chart.toLowerCase()) {
    case "velocity":
      return analytics.velocity;
    case "calendar":
      return analytics.calendar;
    case "duration":
    case "duration-spectrum":
      return analytics.durationSpectrum;
    case "sessions":
      return analytics.sessions;
    case "discovery":
      return analytics.discovery;
    case "golden-hour":
    case "goldenhour":
      return analytics.goldenHour;
    case "behavior":
      return analytics.behavior;
    case "albums":
    case "top-albums":
      return analytics.topAlbums;
    case "genres":
    case "top-genres":
      return analytics.topGenres;
    default:
      return analytics;
  }
}

// 1. GET /api/vault/stats
vaultRouter.get("/api/vault/stats", async (c) => {
  try {
    const userId = await resolveUser(c);
    const start = parseInt(c.req.query("start") || "0", 10);
    const end = parseInt(c.req.query("end") || String(Date.now()), 10);

    const cacheKeyUrl = `https://edge-cache.local/api/vault/stats?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}`;
    const cachedResult = await EdgeCache.match(cacheKeyUrl);
    if (cachedResult) {
      return c.json(cachedResult, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    }

    try {
      const res = await D1Client.query(
        `
        SELECT
          COUNT(*) as totalPlays,
          SUM(ms_played) as totalMsPlayed,
          MIN(timestamp) as minDate,
          MAX(timestamp) as maxDate
        FROM plays
        WHERE user_id = ? AND timestamp >= ? AND timestamp <= ? AND ms_played >= 10000
      `,
        [userId, start, end]
      );

      const totals: any = res.results?.[0] || {};
      const payload = {
        totalPlays: totals.totalPlays || 0,
        totalMsPlayed: totals.totalMsPlayed || 0,
        firstPlayDate: totals.minDate ? new Date(totals.minDate).toISOString() : "Unknown",
        lastPlayDate: totals.maxDate ? new Date(totals.maxDate).toISOString() : "Unknown",
        userId,
        isDataInDatabase: (totals.totalPlays || 0) > 0,
        storageTarget: "cloudflare-d1-r2",
        source: "d1-secret-rest",
      };

      await EdgeCache.put(cacheKeyUrl, payload, 1800);

      return c.json(payload, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    } catch (d1Err) {
      console.error("[/api/vault/stats] D1 Client error:", d1Err);
      return c.json({ error: "Local D1 not initialized" }, 404);
    }
  } catch (error) {
    console.error("[GET /api/vault/stats] Error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// 2. GET /api/vault/top-artists
vaultRouter.get("/api/vault/top-artists", async (c) => {
  try {
    const userId = await resolveUser(c);
    const start = parseInt(c.req.query("start") || "0", 10);
    const end = parseInt(c.req.query("end") || String(Date.now()), 10);
    const sortBy = (c.req.query("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";
    const limit = Math.min(100, parseInt(c.req.query("limit") || "50", 10));
    const orderCol = sortBy === "plays" ? "plays" : "ms";

    const cacheKeyUrl = `https://edge-cache.local/api/vault/top-artists?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}&sortBy=${sortBy}&limit=${limit}`;
    const cachedResult = await EdgeCache.match(cacheKeyUrl);
    if (cachedResult) {
      return c.json(cachedResult, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    }

    try {
      const res = await D1Client.query(
        `
        SELECT
          t.artist as name,
          COUNT(p.track_uri) as plays,
          SUM(p.ms_played) as ms,
          a.image_url as imageUrl
        FROM plays p
        JOIN tracks t ON p.track_uri = t.id
        LEFT JOIN artists a ON t.artist = a.name
        WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
        GROUP BY t.artist
        ORDER BY ${orderCol} DESC
        LIMIT ?
      `,
        [userId, start, end, limit]
      );

      const topArtists = res.results || [];
      await EdgeCache.put(cacheKeyUrl, topArtists, 1800);

      return c.json(topArtists, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    } catch (d1Err) {
      console.error("[/api/vault/top-artists] D1 Client error:", d1Err);
      return c.json([], 200);
    }
  } catch (error) {
    console.error("[GET /api/vault/top-artists] Error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// 3. GET /api/vault/top-tracks
vaultRouter.get("/api/vault/top-tracks", async (c) => {
  try {
    const userId = await resolveUser(c);
    const start = parseInt(c.req.query("start") || "0", 10);
    const end = parseInt(c.req.query("end") || String(Date.now()), 10);
    const sortBy = (c.req.query("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";
    const limit = Math.min(100, parseInt(c.req.query("limit") || "50", 10));
    const orderCol = sortBy === "plays" ? "plays" : "ms";

    const cacheKeyUrl = `https://edge-cache.local/api/vault/top-tracks?userId=${encodeURIComponent(userId)}&start=${start}&end=${end}&sortBy=${sortBy}&limit=${limit}`;
    const cachedResult = await EdgeCache.match(cacheKeyUrl);
    if (cachedResult) {
      return c.json(cachedResult, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    }

    try {
      const res = await D1Client.query(
        `
        SELECT
          t.name as name,
          t.artist as artist,
          t.id as uri,
          t.album_image_url as albumImageUrl,
          t.audio_preview_url as audioPreviewUrl,
          COUNT(p.track_uri) as plays,
          SUM(p.ms_played) as ms
        FROM plays p
        JOIN tracks t ON p.track_uri = t.id
        WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ? AND p.ms_played >= 10000
        GROUP BY t.id
        ORDER BY ${orderCol} DESC
        LIMIT ?
      `,
        [userId, start, end, limit]
      );

      const topTracks = res.results || [];
      await EdgeCache.put(cacheKeyUrl, topTracks, 1800);

      return c.json(topTracks, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    } catch (d1Err) {
      console.error("[/api/vault/top-tracks] D1 Client error:", d1Err);
      return c.json([], 200);
    }
  } catch (error) {
    console.error("[GET /api/vault/top-tracks] Error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// 4. GET & DELETE /api/vault/plays
vaultRouter.get("/api/vault/plays", async (c) => {
  try {
    const userId = await resolveUser(c);
    const start = parseInt(c.req.query("start") || "0", 10);
    const end = parseInt(c.req.query("end") || String(Date.now()), 10);
    const limit = Math.min(50000, parseInt(c.req.query("limit") || "20000", 10));
    const offset = parseInt(c.req.query("offset") || "0", 10);

    const queryStart = start > 0 ? start : 0;
    const queryEnd = end > 0 ? end : Date.now();

    const res = await D1Client.query(
      `
      SELECT 
        p.timestamp as ts,
        p.ms_played,
        t.name as master_metadata_track_name,
        t.artist as master_metadata_album_artist_name,
        t.album_name as master_metadata_album_album_name,
        t.album_image_url,
        p.reason_start,
        p.reason_end,
        p.platform,
        t.id as spotify_track_uri
      FROM plays p
      JOIN tracks t ON p.track_uri = t.id
      WHERE p.user_id = ? AND p.timestamp >= ? AND p.timestamp <= ?
      ORDER BY p.timestamp ASC
      LIMIT ? OFFSET ?
    `,
      [userId, queryStart, queryEnd, limit, offset]
    );

    return c.json(res.results || [], 200, { "Cache-Control": "private, max-age=30" });
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

vaultRouter.delete("/api/vault/plays", async (c) => {
  try {
    const userId = await resolveUser(c);
    await D1Client.query(`DELETE FROM plays WHERE user_id = ?`, [userId]);
    VaultServerCache.invalidate(userId);
    return c.json({ success: true, message: "Plays successfully cleared." });
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 5. GET /api/vault/analytics & /api/vault/analytics/:chart
const handleAnalytics = async (c: any) => {
  try {
    const userId = await resolveUser(c);
    const chart = c.req.param("chart") || c.req.query("chart") || c.req.query("metric") || "";
    const start = c.req.query("start") ? Number(c.req.query("start")) : 0;
    const end = c.req.query("end") ? Number(c.req.query("end")) : Date.now();
    const tzOffset = c.req.query("tzOffset") ? Number(c.req.query("tzOffset")) : 0;

    const cacheKeyUrl = `https://edge-cache.local/api/vault/analytics?userId=${encodeURIComponent(userId)}&chart=${chart}&start=${start}&end=${end}&tzOffset=${tzOffset}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult !== null && cachedResult !== undefined) {
        return c.json(cachedResult, 200, {
          "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
        });
      }
    } catch {}

    const allPlays = await VaultServerCache.getPlaysForUser(userId).catch(() => []);
    if (!allPlays || allPlays.length === 0) {
      return c.json(null, 200, { "Cache-Control": "no-cache" });
    }

    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);
    const timezone: ClientTimezoneInfo = { offsetMinutes: tzOffset, timeZone: "UTC" };
    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };

    const fullAnalytics = AnalyticsService.computeVaultAnalytics(filteredPlays, dateRange, timezone);
    const chartData = chart ? extractChartMetric(fullAnalytics, chart) : fullAnalytics;

    try {
      await EdgeCache.put(cacheKeyUrl, chartData, 86400);
    } catch {}

    return c.json(chartData, 200, {
      "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error) {
    console.warn("[GET /api/vault/analytics] Error:", error);
    return c.json(null, 200);
  }
};

vaultRouter.get("/api/vault/analytics", handleAnalytics);
vaultRouter.get("/api/vault/analytics/:chart", handleAnalytics);

// 6. GET /api/vault/ml
vaultRouter.get("/api/vault/ml", async (c) => {
  try {
    const userId = await resolveUser(c);
    const model = c.req.query("model");
    const start = c.req.query("start") ? Number(c.req.query("start")) : 0;
    const end = c.req.query("end") ? Number(c.req.query("end")) : Date.now();
    const paramsRaw = c.req.query("params");
    const params = paramsRaw ? JSON.parse(paramsRaw) : undefined;

    if (!model) {
      return c.json({ error: "Missing required 'model' parameter." }, 400);
    }

    const cacheKeyUrl = `https://edge-cache.local/api/vault/ml?userId=${encodeURIComponent(userId)}&model=${model}&start=${start}&end=${end}&params=${encodeURIComponent(paramsRaw || "")}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return c.json(cachedResult, 200, {
          "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
        });
      }
    } catch {}

    const allPlays = await VaultServerCache.getPlaysForUser(userId).catch(() => []);
    if (!allPlays || allPlays.length === 0) {
      return c.json(null, 200, { "Cache-Control": "no-cache" });
    }

    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);
    const mlPlays = filteredPlays.length > 25000 ? filteredPlays.slice(filteredPlays.length - 25000) : filteredPlays;

    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };
    let result: any = null;

    switch (model) {
      case "kmeans":
        result = KMeansService.runContextClustering(mlPlays, dateRange, params?.k || 4);
        break;
      case "markov":
        result = MarkovService.buildTransitionMatrix(mlPlays, dateRange, params?.seedTrack);
        break;
      case "skip":
        result = SkipClassifierService.runSkipClassification(mlPlays, dateRange);
        break;
      case "taste":
        result = TasteEvolutionService.runTasteEvolution(mlPlays);
        break;
      case "obsession":
        result = ObsessionLifecycleService.runObsessionLifecycle(mlPlays, dateRange);
        break;
      case "anomaly":
        result = AnomalyRediscoveryService.runRediscovery(mlPlays, dateRange);
        break;
      case "migration":
        result = GenreMigrationService.runGenreMigration(mlPlays);
        break;
      case "personality":
        result = PersonalityProfilerService.runProfiling(mlPlays, dateRange);
        break;
      case "capsule":
        result = SoundCapsuleService.runSoundCapsule(mlPlays, dateRange, params?.targetPeriod);
        break;
      default:
        return c.json({ error: `Unknown ML model: ${model}` }, 400);
    }

    try {
      await EdgeCache.put(cacheKeyUrl, result, 86400);
    } catch {}

    return c.json(result, 200, {
      "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error) {
    console.warn("[GET /api/vault/ml] Error:", error);
    return c.json(null, 200);
  }
});

// 7. GET /api/vault/track-dive
vaultRouter.get("/api/vault/track-dive", async (c) => {
  try {
    const userId = await resolveUser(c);
    const id = c.req.query("id") || c.req.query("uri");
    const trackName = c.req.query("trackName");
    const artistName = c.req.query("artistName");

    if (!id && (!trackName || !artistName)) {
      return c.json({ error: "Missing required query parameters: Provide 'id' or 'trackName' + 'artistName'." }, 400);
    }

    const canonicalTrackId = id || `local:${(artistName || "").toLowerCase()}:${(trackName || "").toLowerCase()}`;
    const cacheKeyUrl = `https://edge-cache.local/api/vault/track-dive?userId=${encodeURIComponent(userId)}&id=${encodeURIComponent(canonicalTrackId)}`;

    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return c.json(cachedResult, 200, {
          "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
        });
      }
    } catch {}

    const batchRes = await D1Client.batch([
      {
        sql: `
          SELECT id as spotifyUri, name, artist, album_name as albumName, album_image_url as albumImageUrl, audio_preview_url as audioPreviewUrl
          FROM tracks
          WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
          LIMIT 1
        `,
        params: [canonicalTrackId, trackName || "", artistName || ""],
      },
      {
        sql: `
          SELECT
            strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
            COUNT(p.track_uri) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND (p.track_uri = ? OR (LOWER(t.name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          GROUP BY ym
          ORDER BY ym ASC
        `,
        params: [userId, canonicalTrackId, trackName || "", artistName || ""],
      },
      {
        sql: `
          SELECT
            COUNT(p.track_uri) as totalPlays,
            SUM(p.ms_played) as totalMs,
            MIN(p.timestamp) as firstPlayed,
            MAX(p.timestamp) as lastPlayed,
            SUM(CASE WHEN LOWER(p.reason_end) = 'fwdbtn' OR (p.ms_played < 30000 AND LOWER(p.reason_end) != 'trackdone') THEN 1 ELSE 0 END) as skips,
            SUM(CASE WHEN LOWER(p.reason_end) = 'trackdone' OR p.ms_played >= 30000 THEN 1 ELSE 0 END) as completions
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND (p.track_uri = ? OR (LOWER(t.name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
        `,
        params: [userId, canonicalTrackId, trackName || "", artistName || ""],
      },
    ]);

    const trackInfo = batchRes[0]?.results?.[0] || { name: trackName, artist: artistName };
    const timeline = batchRes[1]?.results || [];
    const totals = batchRes[2]?.results?.[0] || {};

    const totalPlays = totals.totalPlays || 0;
    const skips = totals.skips || 0;
    const completions = totals.completions || 0;

    const payload = {
      name: trackInfo.name || trackName,
      artist: trackInfo.artist || artistName,
      albumName: trackInfo.albumName || "Unknown Album",
      albumImageUrl: trackInfo.albumImageUrl || null,
      audioPreviewUrl: trackInfo.audioPreviewUrl || null,
      spotifyUri: trackInfo.spotifyUri || canonicalTrackId,
      totalPlays,
      totalMs: totals.totalMs || 0,
      firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
      lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
      skips,
      completions,
      skipRate: totalPlays > 0 ? Math.round((skips / totalPlays) * 100) : 0,
      completionRate: totalPlays > 0 ? Math.round((completions / totalPlays) * 100) : 0,
      progressionTimeline: timeline.map((row: any) => ({
        month: row.ym,
        plays: row.plays,
        hours: Number((row.ms / 3600000).toFixed(1)),
      })),
    };

    try {
      await EdgeCache.put(cacheKeyUrl, payload, 3600);
    } catch {}

    return c.json(payload, 200, {
      "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/track-dive] Error:", error);
    return c.json(null, 200);
  }
});

// 8. GET /api/vault/album-dive
vaultRouter.get("/api/vault/album-dive", async (c) => {
  try {
    const userId = await resolveUser(c);
    const id = c.req.query("id");
    const albumName = c.req.query("albumName");
    const artistName = c.req.query("artistName");

    if (!id && (!albumName || !artistName)) {
      return c.json({ error: "Missing required query parameters: Provide 'id' or 'albumName' + 'artistName'." }, 400);
    }

    const canonicalAlbumId = id || `${albumName}:::${artistName}`;
    const targetAlbumName = albumName || canonicalAlbumId.split(":::")[0];
    const cacheKeyUrl = `https://edge-cache.local/api/vault/album-dive?userId=${encodeURIComponent(userId)}&id=${encodeURIComponent(canonicalAlbumId)}`;

    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return c.json(cachedResult, 200, {
          "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
        });
      }
    } catch {}

    const batchRes = await D1Client.batch([
      {
        sql: `
          SELECT id, name, artist, image_url as imageUrl, release_date as releaseDate
          FROM albums
          WHERE id = ? OR (LOWER(name) = LOWER(?) AND LOWER(artist) = LOWER(?))
          LIMIT 1
        `,
        params: [canonicalAlbumId, albumName || "", artistName || ""],
      },
      {
        sql: `
          SELECT
            t.name,
            t.id as spotifyUri,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          GROUP BY t.id
          ORDER BY plays DESC
        `,
        params: [userId, targetAlbumName, albumName || "", artistName || ""],
      },
      {
        sql: `
          SELECT
            strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
          GROUP BY ym
          ORDER BY ym ASC
        `,
        params: [userId, targetAlbumName, albumName || "", artistName || ""],
      },
      {
        sql: `
          SELECT
            COUNT(p.id) as totalPlays,
            SUM(p.ms_played) as totalMs,
            MIN(p.timestamp) as firstPlayed,
            MAX(p.timestamp) as lastPlayed
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND (t.album_name = ? OR (LOWER(t.album_name) = LOWER(?) AND LOWER(t.artist) = LOWER(?)))
        `,
        params: [userId, targetAlbumName, albumName || "", artistName || ""],
      },
    ]);

    const albumInfo = batchRes[0]?.results?.[0] || { name: albumName, artist: artistName };
    const tracklist = batchRes[1]?.results || [];
    const timeline = batchRes[2]?.results || [];
    const totals = batchRes[3]?.results?.[0] || {};

    const payload = {
      id: canonicalAlbumId,
      name: albumInfo.name || albumName,
      artist: albumInfo.artist || artistName,
      imageUrl: albumInfo.imageUrl || null,
      releaseDate: albumInfo.releaseDate || "Unknown",
      totalPlays: totals.totalPlays || 0,
      totalMs: totals.totalMs || 0,
      firstPlayed: totals.firstPlayed ? new Date(totals.firstPlayed).toISOString().slice(0, 10) : "Unknown",
      lastPlayed: totals.lastPlayed ? new Date(totals.lastPlayed).toISOString().slice(0, 10) : "Unknown",
      tracklist: tracklist.map((t: any) => ({
        name: t.name,
        spotifyUri: t.spotifyUri,
        plays: t.plays,
        hours: Number((t.ms / 3600000).toFixed(1)),
      })),
      monthlyProgression: timeline.map((row: any) => ({
        month: row.ym,
        plays: row.plays,
        hours: Number((row.ms / 3600000).toFixed(1)),
      })),
    };

    try {
      await EdgeCache.put(cacheKeyUrl, payload, 3600);
    } catch {}

    return c.json(payload, 200, {
      "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/album-dive] Error:", error);
    return c.json(null, 200);
  }
});

// 9. GET /api/vault/artist-dive
vaultRouter.get("/api/vault/artist-dive", async (c) => {
  try {
    const userId = await resolveUser(c);
    const artistName = c.req.query("artistName");

    if (!artistName) {
      return c.json({ error: "Missing required query parameter: 'artistName'." }, 400);
    }

    const cacheKeyUrl = `https://edge-cache.local/api/vault/artist-dive?userId=${encodeURIComponent(userId)}&artistName=${encodeURIComponent(artistName.toLowerCase())}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return c.json(cachedResult, 200, {
          "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
        });
      }
    } catch {}

    const batchRes = await D1Client.batch([
      {
        sql: `
          SELECT name, genres, image_url as imageUrl, spotify_uri as spotifyUri
          FROM artists
          WHERE LOWER(name) = LOWER(?)
          LIMIT 1
        `,
        params: [artistName],
      },
      {
        sql: `
          SELECT
            t.name,
            t.id as uri,
            t.album_image_url as albumImageUrl,
            t.audio_preview_url as audioPreviewUrl,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          GROUP BY t.id
          ORDER BY plays DESC
          LIMIT 20
        `,
        params: [userId, artistName],
      },
      {
        sql: `
          SELECT
            t.album_name as name,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?) AND t.album_name IS NOT NULL
          GROUP BY t.album_name
          ORDER BY plays DESC
          LIMIT 15
        `,
        params: [userId, artistName],
      },
      {
        sql: `
          SELECT
            strftime('%Y-%m', datetime(p.timestamp / 1000, 'unixepoch')) as ym,
            COUNT(p.id) as plays,
            SUM(p.ms_played) as ms
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
          GROUP BY ym
          ORDER BY ym ASC
        `,
        params: [userId, artistName],
      },
      {
        sql: `
          SELECT
            COUNT(p.id) as totalPlays,
            SUM(p.ms_played) as totalMs
          FROM plays p
          JOIN tracks t ON p.track_uri = t.id
          WHERE p.user_id = ? AND LOWER(t.artist) = LOWER(?)
        `,
        params: [userId, artistName],
      },
    ]);

    const artistInfo = batchRes[0]?.results?.[0] || { name: artistName };
    const topTracks = batchRes[1]?.results || [];
    const topAlbums = batchRes[2]?.results || [];
    const timeline = batchRes[3]?.results || [];
    const totals = batchRes[4]?.results?.[0] || {};

    const payload = {
      name: artistInfo.name || artistName,
      imageUrl: artistInfo.imageUrl || null,
      genres: artistInfo.genres
        ? typeof artistInfo.genres === "string"
          ? artistInfo.genres.split(",")
          : artistInfo.genres
        : [],
      spotifyUri: artistInfo.spotifyUri || null,
      totalPlays: totals.totalPlays || 0,
      totalMs: totals.totalMs || 0,
      topTracks: topTracks.map((t: any) => ({
        name: t.name,
        uri: t.uri,
        albumImageUrl: t.albumImageUrl,
        audioPreviewUrl: t.audioPreviewUrl,
        plays: t.plays,
        hours: Number((t.ms / 3600000).toFixed(1)),
      })),
      topAlbums: topAlbums.map((a: any) => ({
        name: a.name,
        plays: a.plays,
        hours: Number((a.ms / 3600000).toFixed(1)),
      })),
      timeline: timeline.map((row: any) => ({
        month: row.ym,
        plays: row.plays,
        hours: Number((row.ms / 3600000).toFixed(1)),
      })),
    };

    try {
      await EdgeCache.put(cacheKeyUrl, payload, 3600);
    } catch {}

    return c.json(payload, 200, {
      "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/artist-dive] Error:", error);
    return c.json(null, 200);
  }
});

// 10. GET & PUT /api/vault/tracks
vaultRouter.get("/api/vault/tracks", async (c) => {
  try {
    const query = c.req.query("q") || "";
    const limit = parseInt(c.req.query("limit") || "50", 10);

    if (query) {
      const results = await D1Client.query(
        "SELECT * FROM tracks WHERE name LIKE ? OR artist LIKE ? LIMIT ?",
        [`%${query}%`, `%${query}%`, limit]
      );
      return c.json(results.results || [], 200, { "Cache-Control": "public, max-age=300" });
    }

    const tracks = await D1Client.table("tracks").list({ limit });
    return c.json(tracks, 200, { "Cache-Control": "public, max-age=300" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.get("/api/vault/tracks/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const track = await D1Client.table("tracks").get(id);
    if (!track) return c.json({ error: `Track not found: ${id}` }, 404);
    return c.json(track, 200, { "Cache-Control": "public, max-age=86400" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.put("/api/vault/tracks/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => ({}));
    await D1Client.query(
      `
      UPDATE tracks SET 
        album_image_url = COALESCE(?, album_image_url),
        audio_preview_url = COALESCE(?, audio_preview_url),
        genres = COALESCE(?, genres),
        needs_enrichment = COALESCE(?, needs_enrichment),
        last_enriched_at = ?
      WHERE id = ?
    `,
      [
        body.album_image_url || body.albumImageUrl || null,
        body.audio_preview_url || body.audioPreviewUrl || null,
        body.genres || null,
        body.needs_enrichment !== undefined ? (body.needs_enrichment ? 1 : 0) : null,
        Date.now(),
        id,
      ]
    );
    return c.json({ success: true, id });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

// 11. GET, POST, PUT /api/vault/albums
vaultRouter.get("/api/vault/albums", async (c) => {
  try {
    const query = c.req.query("q") || "";
    const limit = parseInt(c.req.query("limit") || "50", 10);

    if (query) {
      const results = await D1Client.query(
        "SELECT * FROM albums WHERE name LIKE ? OR artist LIKE ? ORDER BY total_plays DESC LIMIT ?",
        [`%${query}%`, `%${query}%`, limit]
      );
      return c.json(results.results || [], 200, { "Cache-Control": "public, max-age=300" });
    }

    const albums = await D1Client.table("albums").list({
      limit,
      sort_by: "total_plays",
      order: "desc",
    });
    return c.json(albums, 200, { "Cache-Control": "public, max-age=300" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.post("/api/vault/albums", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const { name, artist, imageUrl, releaseDate } = body;
    if (!name || !artist) {
      return c.json({ error: "Missing required 'name' and 'artist' properties." }, 400);
    }
    const albumId = `${name}:::${artist}`;
    await D1Client.query(
      `
      INSERT INTO albums (id, name, artist, image_url, release_date)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        image_url = COALESCE(excluded.image_url, albums.image_url),
        release_date = COALESCE(excluded.release_date, albums.release_date)
    `,
      [albumId, name, artist, imageUrl || null, releaseDate || null]
    );
    return c.json({ success: true, id: albumId }, 201);
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.get("/api/vault/albums/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const album = await D1Client.table("albums").get(id);
    if (!album) return c.json({ error: `Album not found: ${id}` }, 404);
    return c.json(album, 200, { "Cache-Control": "public, max-age=86400" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.put("/api/vault/albums/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => ({}));
    await D1Client.query(
      `
      UPDATE albums SET
        image_url = COALESCE(?, image_url),
        release_date = COALESCE(?, release_date)
      WHERE id = ?
    `,
      [body.imageUrl || body.image_url || null, body.releaseDate || body.release_date || null, id]
    );
    return c.json({ success: true, id });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

// 12. GET /api/vault/artists
vaultRouter.get("/api/vault/artists", async (c) => {
  try {
    const limit = parseInt(c.req.query("limit") || "50", 10);
    const sortBy = c.req.query("sort_by") || "total_plays";
    const order = (c.req.query("order") || "desc") as "asc" | "desc";

    const artists = await D1Client.table("artists").list({
      limit,
      sort_by: sortBy,
      order,
    });
    return c.json(artists, 200, { "Cache-Control": "public, max-age=300" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

// 13. POST /api/vault/enrich
vaultRouter.post("/api/vault/enrich", async (c) => {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return c.json({ error: "Unauthorized: Missing access token" }, 401);
    }

    const body = await c.req.json().catch(() => ({}));
    const { trackIds }: { trackIds: string[] } = body;

    if (!trackIds || !Array.isArray(trackIds) || trackIds.length === 0) {
      return c.json({ error: "Missing or invalid trackIds array." }, 400);
    }

    const cleanIds = trackIds
      .slice(0, 50)
      .map((id) => id.replace("spotify:track:", ""))
      .filter((id) => id.length > 0 && !id.startsWith("local:"))
      .join(",");

    if (!cleanIds) {
      return c.json({ tracks: [] });
    }

    const data = await spotifyFetch<any>(`/tracks?ids=${cleanIds}`, session.accessToken);
    return c.json(
      { tracks: data?.tracks || [] },
      200,
      { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" }
    );
  } catch (error: any) {
    console.error("[POST /api/vault/enrich] Error:", error);
    if (error?.status === 401 || error?.message?.includes("token")) {
      return c.json({ error: "Spotify access token expired. Please refresh session." }, 401);
    }
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 14. GET /api/vault/health
vaultRouter.get("/api/vault/health", async (c) => {
  let isD1Healthy = false;
  try {
    const res = await D1Client.query("SELECT 1 as alive;");
    isD1Healthy = res.success;
  } catch {
    isD1Healthy = false;
  }

  return c.json({
    status: "ok",
    cloudAvailable: isD1Healthy,
    d1Database: isD1Healthy ? "connected" : "offline",
    standard: "brayden/d1-secret-rest (hono)",
    timestamp: new Date().toISOString(),
  });
});

// 15. ALL /api/vault/backup-zip
vaultRouter.all("/api/vault/backup-zip", async (c) => {
  const method = c.req.method;
  if (method !== "PUT" && method !== "POST") return c.text("Method Not Allowed", 405);
  const userId = await resolveUser(c);
  const latestKey = `backups/${userId}/latest_spotify_vault.zip`;
  const archiveKey = `backups/${userId}/${Date.now()}_my_spotify_data.zip`;
  const body = await c.req.arrayBuffer();

  if (c.env?.BUCKET) {
    await c.env.BUCKET.put(latestKey, body, {
      httpMetadata: { contentType: "application/zip" },
      customMetadata: { userId, sizeBytes: String(body.byteLength), uploadedAt: new Date().toISOString() },
    });
  }

  return c.json({ success: true, key: latestKey, archiveKey, sizeBytes: body.byteLength, userId });
});

// 16. ALL /api/vault/model/:modelName
vaultRouter.all("/api/vault/model/:modelName", async (c) => {
  const method = c.req.method;
  const userId = await resolveUser(c);
  const modelName = decodeURIComponent(c.req.param("modelName") || "unknown-model");
  const key = `models/${userId}/${modelName}.json`;

  if (method === "PUT" || method === "POST") {
    const body = await c.req.arrayBuffer();
    if (c.env?.BUCKET) {
      await c.env.BUCKET.put(key, body, {
        httpMetadata: { contentType: "application/octet-stream" },
        customMetadata: { userId, modelName, updatedAt: new Date().toISOString() },
      });
    }
    return c.json({ success: true, key, sizeBytes: body.byteLength });
  }

  if (method === "GET") {
    if (!c.env?.BUCKET) {
      return c.text("Model Storage Offline", 503);
    }
    const object = await c.env.BUCKET.get(key);
    if (!object) {
      return c.text("Model Not Found", 404);
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    return new Response(object.body, { headers });
  }

  return c.text("Method Not Allowed", 405);
});

// 17. POST /api/vault/batch-ingest
vaultRouter.post("/api/vault/batch-ingest", async (c) => {
  const userId = await resolveUser(c);
  const body = (await c.req.json().catch(() => ({}))) as any;
  const rawRecords = Array.isArray(body) ? body : body.records;
  const requestUserId = body.userId || userId;

  if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
    return c.json({ success: true, processed: 0 });
  }

  const trackStatements: any[] = [];
  const playStatements: any[] = [];
  const artistStatements: any[] = [];
  const albumStatements: any[] = [];

  const artistMap = new Map<string, { plays: number; ms: number }>();
  const albumMap = new Map<string, { name: string; artist: string; plays: number; ms: number }>();
  let cleanedCount = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const item = rawRecords[i];
    if (!item || !item.ts) continue;

    const trackName = (item.master_metadata_track_name || item.trackName || "").trim();
    const artistName = (item.master_metadata_album_artist_name || item.artistName || "").trim();
    const albumName = (item.master_metadata_album_album_name || "").trim() || "Unknown Album";
    const msPlayed = typeof item.ms_played === "number" ? Math.max(0, item.ms_played) : (typeof item.msPlayed === "number" ? Math.max(0, item.msPlayed) : 0);

    if (!trackName || !artistName) continue;

    const dateObj = new Date(item.ts);
    const timestamp = dateObj.getTime();
    if (isNaN(timestamp)) continue;

    let trackId = item.spotify_track_uri || item.spotifyTrackUri || "";
    let spotifyId: string | null = null;
    if (trackId && typeof trackId === "string" && trackId.startsWith("spotify:track:")) {
      spotifyId = trackId.replace("spotify:track:", "");
    } else {
      trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
    }

    cleanedCount++;

    let a = artistMap.get(artistName);
    if (!a) { a = { plays: 0, ms: 0 }; artistMap.set(artistName, a); }
    a.plays++; a.ms += msPlayed;

    const albumKey = `${albumName}:::${artistName}`;
    let al = albumMap.get(albumKey);
    if (!al) { al = { name: albumName, artist: artistName, plays: 0, ms: 0 }; albumMap.set(albumKey, al); }
    al.plays++; al.ms += msPlayed;

    trackStatements.push({
      sql: `INSERT OR IGNORE INTO tracks (id, spotify_id, spotify_uri, name, artist, album_name) VALUES (?, ?, ?, ?, ?, ?)`,
      params: [trackId, spotifyId, spotifyId ? `spotify:track:${spotifyId}` : null, trackName, artistName, albumName],
    });

    playStatements.push({
      sql: `INSERT OR IGNORE INTO plays (user_id, track_uri, timestamp, ms_played, reason_start, reason_end, platform) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [requestUserId, trackId, timestamp, msPlayed, String(item.reason_start || ""), String(item.reason_end || ""), String(item.platform || "")],
    });
  }

  artistMap.forEach((val, name) => {
    artistStatements.push({
      sql: `INSERT INTO artists (name, total_ms_played, total_plays) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET total_ms_played = total_ms_played + excluded.total_ms_played, total_plays = total_plays + excluded.total_plays`,
      params: [name, val.ms, val.plays],
    });
  });

  albumMap.forEach((val, key) => {
    albumStatements.push({
      sql: `INSERT INTO albums (id, name, artist, total_ms_played, total_plays) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET total_ms_played = total_ms_played + excluded.total_ms_played, total_plays = total_plays + excluded.total_plays`,
      params: [key, val.name, val.artist, val.ms, val.plays],
    });
  });

  const batchLimit = 50;
  const yieldTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  const queueBatches = async (statements: any[]) => {
    for (let i = 0; i < statements.length; i += batchLimit) {
      const sub = statements.slice(i, i + batchLimit);
      if (sub.length > 0) {
        await D1Client.batch(sub);
        await yieldTurn();
      }
    }
  };

  await queueBatches(artistStatements);
  await queueBatches(albumStatements);
  await queueBatches(trackStatements);
  await queueBatches(playStatements);

  try {
    await D1Client.query("PRAGMA optimize;");
  } catch {}

  return c.json({
    success: true,
    processed: cleanedCount,
    rawReceived: rawRecords.length,
    userId: requestUserId,
  });
});
