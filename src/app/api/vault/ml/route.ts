import { NextRequest } from "next/server";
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
import { PlayLog, DateRangeFilter } from "@/shared/types";
import { D1Client } from "@/lib/d1-client";

export const dynamic = "force-dynamic";

// High-speed scoped play history fetcher for ML models
async function getRawPlaysForUser(
  userId: string,
  start: number = 0,
  end: number = Date.now(),
  maxRows: number = 35000
): Promise<PlayLog[]> {
  try {
    const res = await D1Client.query(`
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
      LIMIT ?
    `, [userId, start, end, maxRows]);

    const rows = res.results || [];
    return rows.map((row: any) => ({
      ts: row.ts ? new Date(row.ts).toISOString() : new Date().toISOString(),
      ms_played: row.ms_played || 0,
      master_metadata_track_name: row.master_metadata_track_name || "Unknown Track",
      master_metadata_album_artist_name: row.master_metadata_album_artist_name || "Unknown Artist",
      master_metadata_album_album_name: row.master_metadata_album_album_name || "Unknown Album",
      album_image_url: row.album_image_url,
      reason_start: row.reason_start || "",
      reason_end: row.reason_end || "",
      platform: row.platform || "",
      spotify_track_uri: row.spotify_track_uri || "",
    }));
  } catch (err) {
    console.error("[ml] D1 query error:", err);
    return [];
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || (session?.user as any)?.id || session?.user?.email || "default-user";
    const model = searchParams.get("model");
    const start = searchParams.get("start") ? Number(searchParams.get("start")) : 0;
    const end = searchParams.get("end") ? Number(searchParams.get("end")) : Date.now();
    const paramsRaw = searchParams.get("params");
    const params = paramsRaw ? JSON.parse(paramsRaw) : undefined;

    if (!model) {
      return RestResponse.badRequest("Missing required 'model' parameter.");
    }

    const rawPlays = await getRawPlaysForUser(userId, start, end);
    if (!rawPlays || rawPlays.length === 0) {
      return RestResponse.success(null);
    }

    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };
    let result: any = null;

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
