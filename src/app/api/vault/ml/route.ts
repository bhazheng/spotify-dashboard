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
} from "@/server";
import { PlayLog, DateRangeFilter, ClientTimezoneInfo } from "@/shared/types";

export const dynamic = "force-dynamic";

// Server-side In-Memory ML Cache (LRU TTL 10 minutes)
const serverMLCache = new Map<string, { timestamp: number; data: any }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      model,
      plays,
      dateRange,
      timezone,
      params,
    }: {
      model:
        | "kmeans"
        | "markov"
        | "skip"
        | "taste"
        | "obsession"
        | "anomaly"
        | "migration"
        | "personality"
        | "capsule";
      plays: PlayLog[];
      dateRange?: DateRangeFilter | null;
      timezone?: ClientTimezoneInfo | null;
      params?: any;
    } = body;

    if (!plays || !Array.isArray(plays) || !model) {
      return RestResponse.badRequest("Missing required 'model' parameter or invalid 'plays' array.");
    }

    const tzKey = timezone?.offsetMinutes ?? 0;
    const rangeKey = dateRange ? `${dateRange.start}_${dateRange.end}` : "all";
    const cacheKey = `${model}_${plays.length}_${rangeKey}_tz${tzKey}_${JSON.stringify(params || {})}`;

    const cached = serverMLCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return RestResponse.success(cached.data, {
        cacheControl: "private, max-age=60, stale-while-revalidate=300",
      });
    }

    let result: any;

    switch (model) {
      case "personality":
        result = PersonalityProfilerService.runProfiling(plays, dateRange);
        break;
      case "capsule":
        result = SoundCapsuleService.runSoundCapsule(plays, dateRange, params?.targetPeriod);
        break;
      case "kmeans":
        result = KMeansService.runContextClustering(plays, dateRange, params?.k || 4);
        break;
      case "markov":
        result = MarkovService.buildTransitionMatrix(plays, dateRange, params?.seedTrack);
        break;
      case "skip":
        result = SkipClassifierService.runSkipClassification(plays, dateRange);
        break;
      case "taste":
        result = TasteEvolutionService.runTasteEvolution(plays);
        break;
      case "obsession":
        result = ObsessionLifecycleService.runObsessionLifecycle(plays, dateRange);
        break;
      case "anomaly":
        result = AnomalyRediscoveryService.runRediscovery(plays, dateRange);
        break;
      case "migration":
        result = GenreMigrationService.runGenreMigration(plays);
        break;
      default:
        return RestResponse.badRequest(`Unknown ML model type: ${model}`);
    }

    if (serverMLCache.size >= 50) {
      const oldestKey = serverMLCache.keys().next().value;
      if (oldestKey) serverMLCache.delete(oldestKey);
    }
    serverMLCache.set(cacheKey, { timestamp: Date.now(), data: result });

    return RestResponse.success(result, {
      cacheControl: "private, max-age=60, stale-while-revalidate=300",
    });
  } catch (error) {
    console.error("[POST /api/vault/ml] Error:", error);
    return RestResponse.serverError(error);
  }
}
