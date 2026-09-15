import { Hono } from "hono";
import { HonoEnv } from "../types";
import { spotifyFetch } from "@/server/spotify/client";
import { AnalyticsService } from "@/server/services/analytics-service";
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
} from "@/server/ml";
import { D1Client } from "@/lib/d1-client";
import { EdgeCache } from "@/server/cache/edge-cache";
import { VaultServerCache } from "@/server/cache/vault-cache";
import { DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { VaultAnalyticsResult } from "@/server/services/analytics-service";
import { edgeCacheMatch, putEdgeCache } from "../middleware/cache";

export const vaultRouter = new Hono<HonoEnv>();

function extractChartMetric(analytics: VaultAnalyticsResult, chart?: string) {
  if (!chart) return analytics;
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
function parseTimestampParam(val: unknown): number {
  if (!val || val === "undefined" || val === "null" || val === "0") return 0;
  const num = typeof val === "number" ? val : Number(val);
  return isNaN(num) || num <= 0 ? 0 : num;
}

async function resolveEffectiveUserId(requestedUserId?: string): Promise<string> {
  const reqUser = requestedUserId || "default-user";
  try {
    const directCheck = await D1Client.query<{ c: number }>(
      "SELECT COUNT(*) as c FROM plays WHERE user_id = ? LIMIT 1",
      [reqUser]
    );
    if ((directCheck.results?.[0]?.c || 0) > 0) {
      return reqUser;
    }

    const userCheck = await D1Client.query<{ user_id: string }>(
      "SELECT DISTINCT user_id FROM plays LIMIT 2"
    );
    const existing = userCheck.results || [];
    if (existing.length === 1 && existing[0].user_id) {
      const foundId = existing[0].user_id;
      if (reqUser && reqUser !== "default-user" && reqUser !== "anon" && reqUser !== foundId) {
        await D1Client.query("UPDATE plays SET user_id = ? WHERE user_id = ?", [reqUser, foundId]);
        VaultServerCache.invalidate(foundId);
        VaultServerCache.invalidate(reqUser);
        return reqUser;
      }
      return foundId;
    }
  } catch {}
  return reqUser;
}

// 1. GET /stats (mounted at /api/vault/stats & /vault/stats)
vaultRouter.get("/stats", edgeCacheMatch(1800), async (c) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const rawStart = parseTimestampParam(c.req.query("start"));
    const rawEnd = parseTimestampParam(c.req.query("end"));
    const isAllTime = rawStart === 0 && (rawEnd === 0 || rawEnd >= Date.now() - 86400000);

    try {
      const sql = isAllTime
        ? `SELECT COUNT(*) as totalPlays, SUM(ms_played) as totalMsPlayed, MIN(timestamp) as minDate, MAX(timestamp) as maxDate FROM plays WHERE user_id = ? AND ms_played >= 10000`
        : `SELECT COUNT(*) as totalPlays, SUM(ms_played) as totalMsPlayed, MIN(timestamp) as minDate, MAX(timestamp) as maxDate FROM plays WHERE user_id = ? AND timestamp >= ? AND timestamp <= ? AND ms_played >= 10000`;
      const params = isAllTime ? [userId] : [userId, rawStart, rawEnd];
      const res = await D1Client.query(sql, params);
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

      await putEdgeCache(c, payload, 1800);

      return c.json(payload, 200, {
        "Cache-Control": "public, s-maxage=1800, max-age=1800, stale-while-revalidate=86400",
      });
    } catch (d1Err) {
      console.warn("[/api/vault/stats] D1 uninitialized or empty table:", d1Err);
      const emptyPayload = {
        totalPlays: 0,
        totalMsPlayed: 0,
        firstPlayDate: "Unknown",
        lastPlayDate: "Unknown",
        userId,
        isDataInDatabase: false,
        storageTarget: "cloudflare-d1-r2",
        source: "d1-secret-rest",
      };
      return c.json(emptyPayload, 200);
    }
  } catch (error) {
    console.error("[GET /api/vault/stats] Error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
});

// 2. GET /top-artists (mounted at /api/vault/top-artists & /vault/top-artists)
vaultRouter.get("/top-artists", edgeCacheMatch(1800), async (c) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const rawStart = parseTimestampParam(c.req.query("start"));
    const rawEnd = parseTimestampParam(c.req.query("end"));
    const isAllTime = rawStart === 0 && (rawEnd === 0 || rawEnd >= Date.now() - 86400000);
    const sortBy = (c.req.query("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";
    const limit = Math.min(500, parseInt(c.req.query("limit") || "100", 10));
    const orderCol = sortBy === "plays" ? "plays" : "ms";

    try {
      const sql = `
        SELECT
          t.artist as name,
          COUNT(p.track_uri) as plays,
          SUM(p.ms_played) as ms,
          a.image_url as imageUrl
        FROM plays p
        JOIN tracks t ON p.track_uri = t.id
        LEFT JOIN artists a ON t.artist = a.name
        WHERE p.user_id = ? ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"} AND p.ms_played >= 10000
        GROUP BY t.artist
        ORDER BY ${orderCol} DESC
        LIMIT ?
      `;
      const params = isAllTime ? [userId, limit] : [userId, rawStart, rawEnd, limit];
      const res = await D1Client.query(sql, params);

      const topArtists = res.results || [];
      await putEdgeCache(c, topArtists, 1800);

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

// 3. GET /top-tracks (mounted at /api/vault/top-tracks & /vault/top-tracks)
vaultRouter.get("/top-tracks", edgeCacheMatch(1800), async (c) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const rawStart = parseTimestampParam(c.req.query("start"));
    const rawEnd = parseTimestampParam(c.req.query("end"));
    const isAllTime = rawStart === 0 && (rawEnd === 0 || rawEnd >= Date.now() - 86400000);
    const sortBy = (c.req.query("sortBy") === "plays" ? "plays" : "ms") as "plays" | "ms";
    const limit = Math.min(500, parseInt(c.req.query("limit") || "100", 10));
    const orderCol = sortBy === "plays" ? "plays" : "ms";
    try {
      const sql = `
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
        WHERE p.user_id = ? ${isAllTime ? "" : "AND p.timestamp >= ? AND p.timestamp <= ?"} AND p.ms_played >= 10000
        GROUP BY t.id
        ORDER BY ${orderCol} DESC
        LIMIT ?
      `;
      const params = isAllTime ? [userId, limit] : [userId, rawStart, rawEnd, limit];
      const res = await D1Client.query(sql, params);

      const topTracks = res.results || [];
      await putEdgeCache(c, topTracks, 1800);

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

// 4. GET & DELETE /plays
vaultRouter.get("/plays", async (c) => {
  try {
    const userId = c.get("userId");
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

vaultRouter.delete("/plays", async (c) => {
  try {
    const userId = c.get("userId");
    await D1Client.query(`DELETE FROM plays WHERE user_id = ?`, [userId]);
    VaultServerCache.invalidate(userId);
    return c.json({ success: true, message: "Plays successfully cleared." });
  } catch (error: any) {
    return c.json({ error: error.message || "Internal server error" }, 500);
  }
});

// 5. GET /analytics & /analytics/:chart
const handleAnalytics = async (c: any) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const chart = c.req.param("chart") || c.req.query("chart") || c.req.query("metric") || "";
    const rawStart = parseTimestampParam(c.req.query("start"));
    const rawEnd = parseTimestampParam(c.req.query("end"));
    const isAllTime = rawStart === 0 && (rawEnd === 0 || rawEnd >= Date.now() - 86400000);
    const tzOffset = c.req.query("tzOffset") ? Number(c.req.query("tzOffset")) : 0;

    // Fast-path: D1 SQL Pushdown for dedicated visual metrics (Avoids pulling 120,000 rows into RAM)
    if (chart === "velocity") {
      const data = await AnalyticsService.computeVelocitySQL(userId, rawStart, rawEnd);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "golden-hour" || chart === "goldenHour") {
      const data = await AnalyticsService.computeGoldenHourSQL(userId, rawStart, rawEnd, tzOffset);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "behavior") {
      const data = await AnalyticsService.computeBehaviorSQL(userId, rawStart, rawEnd);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "duration") {
      const data = await AnalyticsService.computeDurationSQL(userId, rawStart, rawEnd);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "albums") {
      const data = await AnalyticsService.computeAlbumsSQL(userId, rawStart, rawEnd, 50);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "calendar") {
      const data = await AnalyticsService.computeCalendarSQL(userId, rawStart, rawEnd, tzOffset);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "genres" || chart === "top-genres") {
      const data = await AnalyticsService.computeGenresSQL(userId, rawStart, rawEnd);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "discovery") {
      const data = await AnalyticsService.computeDiscoverySQL(userId, rawStart, rawEnd);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }
    if (chart === "sessions") {
      const data = await AnalyticsService.computeSessionsSQL(userId, rawStart, rawEnd);
      await putEdgeCache(c, data, 86400);
      return c.json(data, 200, { "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800" });
    }

    // Fallback path: In-Memory engine for complex sequence metrics (sessions, discovery, genres, all)
    const allPlays = await VaultServerCache.getPlaysForUser(userId).catch(() => []);
    if (!allPlays || allPlays.length === 0) {
      return c.json(null, 200, { "Cache-Control": "no-cache" });
    }

    const filteredPlays = isAllTime ? allPlays : VaultServerCache.filterPlaysByRange(allPlays, rawStart, rawEnd);
    const timezone: ClientTimezoneInfo = { offsetMinutes: tzOffset, timeZone: "UTC" };
    const dateRange: DateRangeFilter | null = isAllTime ? null : { start: rawStart, end: rawEnd };

    const fullAnalytics = AnalyticsService.computeVaultAnalytics(filteredPlays, dateRange, timezone);
    const chartData = extractChartMetric(fullAnalytics, chart);

    await putEdgeCache(c, chartData, 86400);

    return c.json(chartData, 200, {
      "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error) {
    console.warn("[GET /api/vault/analytics] Error:", error);
    return c.json(null, 200);
  }
};

vaultRouter.get("/analytics", edgeCacheMatch(86400), handleAnalytics);
vaultRouter.get("/analytics/:chart", edgeCacheMatch(86400), handleAnalytics);

// 6. GET /ml
vaultRouter.get("/ml", async (c) => {
  let model = "";
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    model = c.req.query("model") || "";
    const rawStart = parseTimestampParam(c.req.query("start"));
    const rawEnd = parseTimestampParam(c.req.query("end"));
    const isAllTime = rawStart === 0 && (rawEnd === 0 || rawEnd >= Date.now() - 86400000);
    const paramsRaw = c.req.query("params");
    const params = paramsRaw ? JSON.parse(paramsRaw) : undefined;

    if (!model) {
      return c.json({ error: "Missing required 'model' parameter." }, 400);
    }

    // 1. Read-Through Cache from Cloudflare R2 Object Storage (< 15ms)
    const isStandardAllTime = isAllTime && !params;
    const r2Key = `models/${userId}/${model}.json`;
    if (c.env?.BUCKET && isStandardAllTime) {
      try {
        const cachedObject = await c.env.BUCKET.get(r2Key);
        if (cachedObject) {
          const cachedJson = await cachedObject.json();
          if (cachedJson) {
            await putEdgeCache(c, cachedJson, 86400);
            return c.json(cachedJson, 200, {
              "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
              "X-Model-Cache": "HIT-R2",
            });
          }
        }
      } catch {
        // Fall back to server computing on R2 miss or read error
      }
    }
    const allPlays = await VaultServerCache.getPlaysForUser(userId).catch(() => []);
    if (!allPlays || allPlays.length === 0) {
      return c.json(null, 200, { "Cache-Control": "no-cache" });
    }

    const filteredPlays = isAllTime ? allPlays : VaultServerCache.filterPlaysByRange(allPlays, rawStart, rawEnd);
    const mlPlays = filteredPlays.length > 25000 ? filteredPlays.slice(filteredPlays.length - 25000) : filteredPlays;

    const dateRange: DateRangeFilter | null = isAllTime ? null : { start: rawStart, end: rawEnd };
    let result: unknown = null;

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

    // 2. Write-Through Persistence to Cloudflare R2 Object Storage
    if (c.env?.BUCKET && isStandardAllTime && result) {
      try {
        await c.env.BUCKET.put(r2Key, JSON.stringify(result), {
          httpMetadata: { contentType: "application/json" },
          customMetadata: { userId, model, trainedAt: new Date().toISOString() },
        });
      } catch (r2Err) {
        console.warn(`[GET /api/vault/ml] R2 model write warning for ${model}:`, r2Err);
      }
    }

    await putEdgeCache(c, result, 86400);

    return c.json(result, 200, {
      "Cache-Control": "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error: any) {
    console.error(`[GET /api/vault/ml:${model}] Error:`, error?.message || error);
    return c.json({ error: error?.message || String(error), model }, 500);
  }
});

// 7. GET /track & /track-dive
const handleTrackDive = async (c: any) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const id = c.req.query("id") || c.req.query("uri");
    const trackName = c.req.query("trackName");
    const artistName = c.req.query("artistName");

    if (!id && (!trackName || !artistName)) {
      return c.json({ error: "Missing required query parameters: Provide 'id' or 'trackName' + 'artistName'." }, 400);
    }

    const canonicalTrackId = id || `local:${(artistName || "").toLowerCase()}:${(trackName || "").toLowerCase()}`;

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

    await putEdgeCache(c, payload, 3600);

    return c.json(payload, 200, {
      "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/track-dive] Error:", error);
    return c.json(null, 200);
  }
};

vaultRouter.get("/track", edgeCacheMatch(3600), handleTrackDive);
vaultRouter.get("/track-dive", edgeCacheMatch(3600), handleTrackDive);

// 8. GET /album & /album-dive
const handleAlbumDive = async (c: any) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const id = c.req.query("id");
    const albumName = c.req.query("albumName");
    const artistName = c.req.query("artistName");

    if (!id && (!albumName || !artistName)) {
      return c.json({ error: "Missing required query parameters: Provide 'id' or 'albumName' + 'artistName'." }, 400);
    }

    const canonicalAlbumId = id || `${albumName}:::${artistName}`;
    const targetAlbumName = albumName || canonicalAlbumId.split(":::")[0];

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

    await putEdgeCache(c, payload, 3600);

    return c.json(payload, 200, {
      "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/album-dive] Error:", error);
    return c.json(null, 200);
  }
};

vaultRouter.get("/album", edgeCacheMatch(3600), handleAlbumDive);
vaultRouter.get("/album-dive", edgeCacheMatch(3600), handleAlbumDive);

// 9. GET /artist & /artist-dive
const handleArtistDive = async (c: any) => {
  try {
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);
    const artistName = c.req.param("name") || c.req.query("artistName") || c.req.query("name");

    if (!artistName) {
      return c.json({ error: "Missing required query parameter: 'artistName'." }, 400);
    }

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

    await putEdgeCache(c, payload, 3600);

    return c.json(payload, 200, {
      "Cache-Control": "public, s-maxage=3600, max-age=3600, stale-while-revalidate=86400",
    });
  } catch (error) {
    console.warn("[GET /api/vault/artist-dive] Error:", error);
    return c.json(null, 200);
  }
};

vaultRouter.get("/artist", edgeCacheMatch(3600), handleArtistDive);
vaultRouter.get("/artist-dive", edgeCacheMatch(3600), handleArtistDive);
vaultRouter.get("/artist/:name", edgeCacheMatch(3600), handleArtistDive);
vaultRouter.get("/artist-dive/:name", edgeCacheMatch(3600), handleArtistDive);

// 10. GET & PUT /tracks
vaultRouter.get("/tracks", async (c) => {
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

vaultRouter.get("/tracks/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const track = await D1Client.table("tracks").get(id);
    if (!track) return c.json({ error: `Track not found: ${id}` }, 404);
    return c.json(track, 200, { "Cache-Control": "public, max-age=86400" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.put("/tracks/:id", async (c) => {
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

// 11. GET, POST, PUT /albums
vaultRouter.get("/albums", async (c) => {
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

vaultRouter.post("/albums", async (c) => {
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

vaultRouter.get("/albums/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const album = await D1Client.table("albums").get(id);
    if (!album) return c.json({ error: `Album not found: ${id}` }, 404);
    return c.json(album, 200, { "Cache-Control": "public, max-age=86400" });
  } catch (error: any) {
    return c.json({ error: error.message }, 500);
  }
});

vaultRouter.put("/albums/:id", async (c) => {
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

// 12. GET /artists
vaultRouter.get("/artists", async (c) => {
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

// 13. POST /enrich
vaultRouter.post("/enrich", async (c) => {
  try {
    const accessToken = c.get("accessToken");
    if (!accessToken) {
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

    const data = await spotifyFetch<any>(`/tracks?ids=${cleanIds}`, accessToken);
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
function buildMultiRowInsert(
  table: string,
  columns: string[],
  rows: unknown[][],
  onConflictClause = "OR IGNORE"
): Array<{ sql: string; params: unknown[] }> {
  if (rows.length === 0) return [];
  const colCount = columns.length;
  // Strictly enforce Cloudflare D1 limit of 100 variables per prepared statement
  const maxRowsPerStmt = Math.max(1, Math.floor(90 / colCount));
  const statements: Array<{ sql: string; params: unknown[] }> = [];

  for (let i = 0; i < rows.length; i += maxRowsPerStmt) {
    const chunk = rows.slice(i, i + maxRowsPerStmt);
    const rowPlaceholders = Array(chunk.length)
      .fill(`(${Array(colCount).fill("?").join(", ")})`)
      .join(", ");

    const params: unknown[] = [];
    for (let r = 0; r < chunk.length; r++) {
      for (let c = 0; c < colCount; c++) {
        params.push(chunk[r][c]);
      }
    }

    const insertPrefix = onConflictClause.startsWith("OR ")
      ? `INSERT ${onConflictClause} INTO ${table}`
      : `INSERT INTO ${table}`;

    const conflictSuffix = onConflictClause.startsWith("ON CONFLICT")
      ? ` ${onConflictClause}`
      : "";

    const sql = `${insertPrefix} (${columns.join(", ")}) VALUES ${rowPlaceholders}${conflictSuffix}`;
    statements.push({ sql, params });
  }

  return statements;
}

// 13.5 POST /sync-recent (Living Vault: Live Sync Recent Streams)
vaultRouter.post("/sync-recent", async (c) => {
  try {
    const accessToken = c.get("accessToken");
    const rawUser = c.req.query("userId") || c.get("userId");
    const userId = await resolveEffectiveUserId(rawUser);

    if (!accessToken) {
      return c.json({ error: "Spotify authentication required for stream sync." }, 401);
    }

    interface SpotifyRecentlyPlayedItem {
      track: {
        id: string;
        uri: string;
        name: string;
        duration_ms: number;
        artists?: Array<{ name: string }>;
        album?: {
          id?: string;
          name?: string;
          images?: Array<{ url: string }>;
        };
      };
      played_at: string;
    }

    interface SpotifyRecentlyPlayedResponse {
      items?: SpotifyRecentlyPlayedItem[];
    }

    const recentData = await spotifyFetch<SpotifyRecentlyPlayedResponse>(
      "/me/player/recently-played?limit=50",
      accessToken
    );

    const items = recentData?.items || [];
    if (items.length === 0) {
      return c.json({ success: true, synced: 0, message: "No recent plays found on Spotify." });
    }

    const artistRows: unknown[][] = [];
    const albumRows: unknown[][] = [];
    const trackRows: unknown[][] = [];
    const playRows: unknown[][] = [];

    const artistSet = new Set<string>();
    const albumMap = new Map<string, { name: string; artist: string; imageUrl?: string }>();
    let validCount = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const track = item.track;
      if (!track || !track.name) continue;

      const trackName = track.name.trim();
      const artistName = track.artists?.[0]?.name?.trim() || "Unknown Artist";
      const albumName = track.album?.name?.trim() || "Unknown Album";
      const albumImageUrl = track.album?.images?.[0]?.url;
      const trackUri = track.uri || (track.id ? `spotify:track:${track.id}` : `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`);
      const spotifyId = track.id || (track.uri?.startsWith("spotify:track:") ? track.uri.replace("spotify:track:", "") : null);
      const playedAt = new Date(item.played_at).getTime();
      const durationMs = track.duration_ms || 180000;

      if (isNaN(playedAt)) continue;
      validCount++;

      if (!artistSet.has(artistName)) {
        artistSet.add(artistName);
        artistRows.push([artistName]);
      }

      const albumKey = `${albumName}:::${artistName}`;
      if (!albumMap.has(albumKey)) {
        albumMap.set(albumKey, { name: albumName, artist: artistName, imageUrl: albumImageUrl });
        albumRows.push([albumKey, albumName, artistName, albumImageUrl || null]);
      }

      trackRows.push([
        trackUri,
        spotifyId,
        trackUri,
        trackName,
        artistName,
        albumName,
        albumImageUrl || null,
        durationMs,
      ]);

      playRows.push([
        userId,
        trackUri,
        playedAt,
        durationMs,
        "recent_sync",
        "trackdone",
        "Spotify Live",
      ]);
    }

    // Strict Relational Insertion Order (PRAGMA foreign_keys = ON):
    // 1. Artists (Root Parent Entity)
    const artistStatements = buildMultiRowInsert("artists", ["name"], artistRows, "OR IGNORE");
    // 2. Albums (Child of Artists)
    const albumStatements = buildMultiRowInsert("albums", ["id", "name", "artist", "image_url"], albumRows, "OR IGNORE");
    // 3. Tracks (Child of Artists & Albums)
    const trackStatements = buildMultiRowInsert("tracks", ["id", "spotify_id", "spotify_uri", "name", "artist", "album_name", "album_image_url", "duration_ms"], trackRows, "OR IGNORE");
    // 4. Plays (Child of Tracks)
    const playStatements = buildMultiRowInsert("plays", ["user_id", "track_uri", "timestamp", "ms_played", "reason_start", "reason_end", "platform"], playRows, "OR IGNORE");

    const allStatements = [
      ...artistStatements,
      ...albumStatements,
      ...trackStatements,
      ...playStatements,
    ];

    for (let i = 0; i < allStatements.length; i += 25) {
      const chunk = allStatements.slice(i, i + 25);
      if (chunk.length > 0) {
        await D1Client.batch(chunk);
      }
    }

    VaultServerCache.invalidate(userId);
    EdgeCache.purgeUser(userId);

    return c.json({
      success: true,
      synced: validCount,
      timestamp: Date.now(),
      message: `Successfully synchronized ${validCount} recent plays into your Vault.`,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Sync failed";
    console.error("[POST /api/vault/sync-recent] Error:", msg);
    return c.json({ error: msg }, 500);
  }
});

// 14. GET /health
vaultRouter.get("/health", async (c) => {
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

// 15. ALL /backup-zip
vaultRouter.all("/backup-zip", async (c) => {
  const method = c.req.method;
  if (method !== "PUT" && method !== "POST") return c.text("Method Not Allowed", 405);
  const userId = c.get("userId");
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

// 16. ALL /model/:modelName
vaultRouter.all("/model/:modelName", async (c) => {
  const method = c.req.method;
  const userId = c.get("userId");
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


// 16.5 POST /catalog-sync (Phase 1: Dedicated Bulk Catalog Pre-Initialization)
vaultRouter.post("/catalog-sync", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    artists?: Array<{ name: string }>;
    albums?: Array<{ id: string; name: string; artist: string }>;
  };

  const artistRows = (body.artists || []).map((a) => [a.name]);
  const albumRows = (body.albums || []).map((alb) => [alb.id, alb.name, alb.artist]);

  const artistStmts = buildMultiRowInsert("artists", ["name"], artistRows, "OR IGNORE");
  const albumStmts = buildMultiRowInsert("albums", ["id", "name", "artist"], albumRows, "OR IGNORE");

  const allStmts = [...artistStmts, ...albumStmts];
  if (allStmts.length > 0) {
    await D1Client.batch(allStmts);
  }

  return c.json({
    success: true,
    syncedArtists: artistRows.length,
    syncedAlbums: albumRows.length,
  });
});

// 17. POST /batch-ingest (Phase 2: High-Velocity Multi-Row Play Streaming)
vaultRouter.post("/batch-ingest", async (c) => {
  const userId = c.get("userId");
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const rawRecords = Array.isArray(body) ? body : (Array.isArray(body.records) ? body.records : []);
  const requestUserId = typeof body.userId === "string" ? body.userId : userId;

  if (rawRecords.length === 0) {
    return c.json({ success: true, processed: 0 });
  }

  const trackRows: unknown[][] = [];
  const playRows: unknown[][] = [];
  const artistRows: unknown[][] = [];
  const albumRows: unknown[][] = [];

  const artistSet = new Set<string>();
  const albumMap = new Map<string, { name: string; artist: string }>();
  let cleanedCount = 0;

  for (let i = 0; i < rawRecords.length; i++) {
    const item = rawRecords[i] as Record<string, unknown>;
    if (!item) continue;

    const rawTs = item.ts || item.endTime;
    const directTimestamp = typeof item.timestamp === "number" ? item.timestamp : null;
    let timestamp = directTimestamp;
    if (!timestamp && rawTs) {
      const dateObj = new Date(String(rawTs));
      const parsed = dateObj.getTime();
      if (!isNaN(parsed)) timestamp = parsed;
    }
    if (!timestamp) continue;

    const trackName = String(item.master_metadata_track_name || item.trackName || item.name || "").trim();
    const artistName = String(item.master_metadata_album_artist_name || item.artistName || item.artist || "").trim();
    const albumName = String(item.master_metadata_album_album_name || item.albumName || item.album || "").trim() || "Unknown Album";
    const msPlayed = typeof item.ms_played === "number"
      ? Math.max(0, item.ms_played)
      : (typeof item.msPlayed === "number" ? Math.max(0, item.msPlayed) : 0);

    if (!trackName || !artistName) continue;

    let trackId = String(item.spotify_track_uri || item.spotifyTrackUri || item.uri || item.trackId || item.id || "");
    let spotifyId: string | null = null;
    if (trackId.startsWith("spotify:track:")) {
      spotifyId = trackId.replace("spotify:track:", "");
    } else if (trackId.length === 22 && !trackId.includes(":")) {
      spotifyId = trackId;
      trackId = `spotify:track:${trackId}`;
    } else if (!trackId || trackId.startsWith("local:")) {
      trackId = `local:${artistName.toLowerCase()}:${trackName.toLowerCase()}`;
    }

    cleanedCount++;

    if (!artistSet.has(artistName)) {
      artistSet.add(artistName);
      artistRows.push([artistName]);
    }

    const albumKey = `${albumName}:::${artistName}`;
    if (!albumMap.has(albumKey)) {
      albumMap.set(albumKey, { name: albumName, artist: artistName });
      albumRows.push([albumKey, albumName, artistName]);
    }

    trackRows.push([
      trackId,
      spotifyId,
      spotifyId ? `spotify:track:${spotifyId}` : null,
      trackName,
      artistName,
      albumName,
    ]);

    playRows.push([
      requestUserId,
      trackId,
      timestamp,
      msPlayed,
      String(item.reason_start || ""),
      String(item.reason_end || ""),
      String(item.platform || ""),
    ]);
  }

  const artistStmts = buildMultiRowInsert("artists", ["name"], artistRows, "OR IGNORE");
  const albumStmts = buildMultiRowInsert("albums", ["id", "name", "artist"], albumRows, "OR IGNORE");
  const trackStmts = buildMultiRowInsert("tracks", ["id", "spotify_id", "spotify_uri", "name", "artist", "album_name"], trackRows, "OR IGNORE");
  const playStmts = buildMultiRowInsert(
    "plays",
    ["user_id", "track_uri", "timestamp", "ms_played", "reason_start", "reason_end", "platform"],
    playRows,
    "OR IGNORE"
  );

  const allStatements = [
    ...artistStmts,
    ...albumStmts,
    ...trackStmts,
    ...playStmts,
  ];

  if (allStatements.length > 0) {
    await D1Client.batch(allStatements);
  }

  VaultServerCache.invalidate(requestUserId);
  EdgeCache.purgeUser(requestUserId);

  return c.json({
    success: true,
    processed: cleanedCount,
    rawReceived: rawRecords.length,
    userId: requestUserId,
  });
});
