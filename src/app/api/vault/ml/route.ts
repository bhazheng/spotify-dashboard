import { NextRequest, NextResponse } from "next/server";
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
  RestResponse,
  auth,
} from "@/server";
import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const WORKER_URL = process.env.NEXT_PUBLIC_WORKER_URL || "http://127.0.0.1:8787";

// Server-side Route Cache (LRU TTL 15 minutes) - Stores FULL 100k raw history per user
const routeRawPlaysCache = new Map<string, { timestamp: number; data: PlayLog[] }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const model = searchParams.get("model");
    const start = searchParams.get("start") ? Number(searchParams.get("start")) : 0;
    const end = searchParams.get("end") ? Number(searchParams.get("end")) : Date.now();
    const tzOffset = searchParams.get("tzOffset") ? Number(searchParams.get("tzOffset")) : 0;
    const paramsRaw = searchParams.get("params");
    const params = paramsRaw ? JSON.parse(paramsRaw) : undefined;

    if (!model) {
      return RestResponse.badRequest("Missing required 'model' parameter.");
    }

    const cacheKeyRaw = `raw_plays_${userId}`;
    let rawPlays: PlayLog[] = [];

    // 1. Check Full History Cache First (Instant 0ms RAM retrieval)
    const cachedRaw = routeRawPlaysCache.get(cacheKeyRaw);
    if (cachedRaw && Date.now() - cachedRaw.timestamp < CACHE_TTL_MS) {
      rawPlays = cachedRaw.data;
    } else {
      let d1Succeeded = false;

      // 2. Direct Cloudflare D1 Binding (Production) - Chunked Batching for 100k
      let d1Database: any = null;
      try {
        const { env } = await getCloudflareContext({ async: true });
        if (env && (env as any).DB) d1Database = (env as any).DB;
      } catch {
        const localEnv = (process as any).env?.DB || (globalThis as any).env?.DB;
        if (localEnv && typeof localEnv.prepare === "function") d1Database = localEnv;
      }

      if (d1Database) {
        try {
          const PAGE_SIZE = 10000;
          let offset = 0;
          let hasMore = true;

          while (hasMore) {
            const res = await d1Database.prepare(`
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
              WHERE p.user_id = ?
              ORDER BY p.timestamp ASC
              LIMIT ? OFFSET ?
            `).bind(userId, PAGE_SIZE, offset).all();

            const rows = res.results || [];
            for (let i = 0; i < rows.length; i++) {
              const row = rows[i];
              rawPlays.push({
                ts: new Date(row.ts).toISOString(),
                ms_played: row.ms_played,
                master_metadata_track_name: row.master_metadata_track_name,
                master_metadata_album_artist_name: row.master_metadata_album_artist_name,
                master_metadata_album_album_name: row.master_metadata_album_album_name,
                album_image_url: row.album_image_url,
                reason_start: row.reason_start,
                reason_end: row.reason_end,
                platform: row.platform,
                spotify_track_uri: row.spotify_track_uri,
              });
            }

            if (rows.length < PAGE_SIZE) {
              hasMore = false;
            } else {
              offset += PAGE_SIZE;
            }
          }
          d1Succeeded = true;
        } catch (err: any) {
          console.warn("[ml] Local D1 Binding failed. Falling back to chunked Miniflare proxy...");
          d1Succeeded = false;
        }
      }

      if (!d1Succeeded) {
        // Local Fallback via HTTP to Miniflare - Chunked Paged Batches of 10k
        try {
          const PAGE_SIZE = 10000;
          let offset = 0;
          let hasMore = true;

          while (hasMore) {
            const workerRes = await fetch(
              `${WORKER_URL}/api/vault/plays?userId=${encodeURIComponent(userId)}&start=0&end=9999999999999&limit=${PAGE_SIZE}&offset=${offset}`,
              { headers: { "X-User-Id": userId } }
            );

            if (workerRes.ok) {
              const data = await workerRes.json();
              if (Array.isArray(data) && data.length > 0) {
                for (let i = 0; i < data.length; i++) {
                  const row = data[i];
                  rawPlays.push({
                    ...row,
                    ts: row.ts ? new Date(row.ts).toISOString() : new Date().toISOString(),
                  });
                }

                if (data.length < PAGE_SIZE) {
                  hasMore = false;
                } else {
                  offset += PAGE_SIZE;
                }
              } else {
                hasMore = false;
              }
            } else {
              hasMore = false;
            }
          }
        } catch (fetchErr) {
          console.warn("[ml] Worker proxy batch fetch warning:", fetchErr);
        }
      }

      // Store entire 100k dataset into Route Cache
      if (rawPlays.length > 0) {
        if (routeRawPlaysCache.size >= 5) {
          const oldestKey = routeRawPlaysCache.keys().next().value;
          if (oldestKey) routeRawPlaysCache.delete(oldestKey);
        }
        routeRawPlaysCache.set(cacheKeyRaw, { timestamp: Date.now(), data: rawPlays });
      }
    }

    if (rawPlays.length === 0) {
      return RestResponse.success(null);
    }

    // 3. Execute Selected ML Model over complete 100k plays
    const timezone: ClientTimezoneInfo = { offsetMinutes: tzOffset, timeZone: "UTC" };
    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };

    let result: any;
    switch (model) {
      case "kmeans":
        result = KMeansService.runContextClustering(rawPlays, dateRange, params?.k || 4);
        break;
      case "markov":
        result = MarkovService.buildTransitionMatrix(rawPlays, dateRange, params?.seedTrack);
        break;
      case "skip":
        result = SkipClassifierService.runSkipClassification(rawPlays, dateRange);
        break;
      case "taste":
        result = TasteEvolutionService.runTasteEvolution(rawPlays);
        break;
      case "obsession":
        result = ObsessionLifecycleService.runObsessionLifecycle(rawPlays, dateRange);
        break;
      case "anomaly":
        result = AnomalyRediscoveryService.runRediscovery(rawPlays, dateRange);
        break;
      case "migration":
        result = GenreMigrationService.runGenreMigration(rawPlays);
        break;
      case "personality":
        result = PersonalityProfilerService.runProfiling(rawPlays, dateRange);
        break;
      case "capsule":
        result = SoundCapsuleService.runSoundCapsule(rawPlays, dateRange, params?.targetPeriod);
        break;
      default:
        return RestResponse.badRequest(`Unknown ML model: ${model}`);
    }

    return RestResponse.success(result, {
      cacheControl: "private, max-age=60, stale-while-revalidate=300",
    });
  } catch (error) {
    console.error(`[GET /api/vault/ml] Error:`, error);
    return RestResponse.serverError(error);
  }
}
