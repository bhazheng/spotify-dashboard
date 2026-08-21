import { NextRequest, NextResponse } from "next/server";
import {
  KMeansService,
  MarkovService,
  SkipClassifierService,
  TasteEvolutionService,
  ObsessionLifecycleService,
  AnomalyRediscoveryService,
  GenreMigrationService,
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
      model: "kmeans" | "markov" | "skip" | "taste" | "obsession" | "anomaly" | "migration";
      plays: PlayLog[];
      dateRange?: DateRangeFilter | null;
      timezone?: ClientTimezoneInfo | null;
      params?: any;
    } = body;

    if (!plays || !Array.isArray(plays) || !model) {
      return NextResponse.json({ error: "Invalid ML payload or model type" }, { status: 400 });
    }

    const tzKey = timezone?.offsetMinutes ?? 0;
    const rangeKey = dateRange ? `${dateRange.start}_${dateRange.end}` : "all";
    const cacheKey = `${model}_${plays.length}_${rangeKey}_tz${tzKey}_${JSON.stringify(params || {})}`;

    const cached = serverMLCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return new NextResponse(JSON.stringify(cached.data), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
        },
      });
    }

    let result: any;

    switch (model) {
      case "kmeans":
        result = KMeansService.runContextClustering(plays, dateRange, params?.k || 4);
        break;
      case "markov":
        result = MarkovService.buildTransitionMatrix(plays, dateRange, params?.seed);
        break;
      case "skip":
        result = SkipClassifierService.runSkipClassification(plays, dateRange);
        break;
      case "taste":
        result = TasteEvolutionService.runTasteEvolution(plays, dateRange);
        break;
      case "obsession":
        result = ObsessionLifecycleService.runObsessionLifecycle(plays, dateRange);
        break;
      case "anomaly":
        result = AnomalyRediscoveryService.runRediscovery(plays, dateRange);
        break;
      case "migration":
        result = GenreMigrationService.runGenreMigration(plays, dateRange);
        break;
      default:
        return NextResponse.json({ error: `Unknown model: ${model}` }, { status: 400 });
    }

    // Cache result
    if (serverMLCache.size >= 50) {
      const oldestKey = serverMLCache.keys().next().value;
      if (oldestKey) serverMLCache.delete(oldestKey);
    }
    serverMLCache.set(cacheKey, { timestamp: Date.now(), data: result });

    return new NextResponse(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[POST /api/vault/ml] Error:", error);
    return NextResponse.json({ error: "Internal ML server error" }, { status: 500 });
  }
}
