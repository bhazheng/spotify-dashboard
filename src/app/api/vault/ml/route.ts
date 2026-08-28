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
import { DateRangeFilter } from "@/shared/types";
import { VaultServerCache } from "@/server/cache/vault-cache";

export const dynamic = "force-dynamic";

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

    // 1. Pull lifetime plays into Server-Side In-Memory Cache (Warm Cache Strategy)
    const allPlays = await VaultServerCache.getPlaysForUser(userId);
    if (!allPlays || allPlays.length === 0) {
      return RestResponse.success(null);
    }

    // 2. Filter cached plays in-memory (0ms latency, zero database I/O)
    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);

    const dateRange: DateRangeFilter = start > 0 ? { start, end } : { start: 0, end: Date.now() };
    let result: any = null;

    switch (model) {
      case "kmeans":
        result = KMeansService.runContextClustering(filteredPlays, dateRange, params?.k || 4);
        break;
      case "markov":
        result = MarkovService.buildTransitionMatrix(filteredPlays, dateRange, params?.seedTrack);
        break;
      case "skip":
        result = SkipClassifierService.runSkipClassification(filteredPlays, dateRange);
        break;
      case "taste":
        result = TasteEvolutionService.runTasteEvolution(filteredPlays);
        break;
      case "obsession":
        result = ObsessionLifecycleService.runObsessionLifecycle(filteredPlays, dateRange);
        break;
      case "anomaly":
        result = AnomalyRediscoveryService.runRediscovery(filteredPlays, dateRange);
        break;
      case "migration":
        result = GenreMigrationService.runGenreMigration(filteredPlays);
        break;
      case "personality":
        result = PersonalityProfilerService.runProfiling(filteredPlays, dateRange);
        break;
      case "capsule":
        result = SoundCapsuleService.runSoundCapsule(filteredPlays, dateRange, params?.targetPeriod);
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
