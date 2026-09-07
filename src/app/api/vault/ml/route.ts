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
import { EdgeCache } from "@/server/cache/edge-cache";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth().catch(() => null);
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

    // 1. Check Cloudflare Edge CDN Cache (< 2ms response)
    const cacheKeyUrl = `https://edge-cache.local/api/vault/ml?userId=${encodeURIComponent(userId)}&model=${model}&start=${start}&end=${end}&params=${encodeURIComponent(paramsRaw || "")}`;
    try {
      const cachedResult = await EdgeCache.match(cacheKeyUrl);
      if (cachedResult) {
        return RestResponse.success(cachedResult, {
          cacheControl: "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
        });
      }
    } catch {
      // ignore cache error
    }

    // 2. Pull all lifetime plays into Server-Side In-Memory Cache (Warm Cache Strategy)
    const allPlays = await VaultServerCache.getPlaysForUser(userId).catch(() => []);
    if (!allPlays || allPlays.length === 0) {
      return RestResponse.success(null, {
        cacheControl: "no-cache",
      });
    }

    // 3. Filter cached plays in-memory (0ms latency, zero database I/O)
    const filteredPlays = VaultServerCache.filterPlaysByRange(allPlays, start, end);

    // To prevent Cloudflare Worker isolate CPU limit exhaustion (>50ms) on massive histories (250k+ plays),
    // calibrate training sample to the most recent 25,000 plays if necessary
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
        return RestResponse.badRequest(`Unknown ML model: ${model}`);
    }

    // 4. Store computed ML result in Cloudflare Edge CDN Cache (24 Hours TTL)
    try {
      await EdgeCache.put(cacheKeyUrl, result, 86400);
    } catch {
      // ignore cache put error
    }

    return RestResponse.success(result, {
      cacheControl: "public, s-maxage=86400, max-age=86400, stale-while-revalidate=604800",
    });
  } catch (error) {
    console.warn(`[GET /api/vault/ml] Recovered error:`, error);
    return RestResponse.success(null, { status: 200 });
  }
}
