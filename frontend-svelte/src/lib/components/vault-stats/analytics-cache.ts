import { vaultApi } from '$lib/api/client';
import type { AnalyticsMetricType, DateRangeFilter } from '$lib/types';

export interface ChartState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

const chartCache = new Map<string, { cachedAt: number; data: unknown }>();

export function getClientTzOffset(): number {
  return typeof window !== 'undefined' ? new Date().getTimezoneOffset() : 0;
}

export function buildAnalyticsCacheKey(
  chart: AnalyticsMetricType,
  userId?: string,
  dateRange?: DateRangeFilter | null,
  tzOffset = getClientTzOffset()
): string {
  const start = dateRange?.start ?? 0;
  const end = dateRange?.end ?? 0;
  return `${userId || 'anon'}_${chart}_${start}-${end}_tz${tzOffset}`;
}

export function getCachedAnalytics<T>(key: string): T | null {
  const hit = chartCache.get(key);
  return hit ? (hit.data as T) : null;
}

export function setCachedAnalytics<T>(key: string, data: T): void {
  chartCache.set(key, { cachedAt: Date.now(), data });
}

export function clearAnalyticsCache(): void {
  chartCache.clear();
}

export async function fetchChartMetric<T>(
  chart: AnalyticsMetricType,
  options: {
    userId?: string;
    dateRange?: DateRangeFilter | null;
    tzOffset?: number;
  } = {}
): Promise<T> {
  const tzOffset = options.tzOffset ?? getClientTzOffset();
  const key = buildAnalyticsCacheKey(chart, options.userId, options.dateRange, tzOffset);
  const cached = getCachedAnalytics<T>(key);
  if (cached !== null) {
    return cached;
  }

  const start = options.dateRange?.start ?? 0;
  const end = options.dateRange?.end ?? 0;
  const result = await vaultApi.getAnalytics<T>(chart, {
    userId: options.userId,
    start: start > 0 ? start : undefined,
    end: end > 0 ? end : undefined,
    tzOffset
  });

  if (result !== null && result !== undefined) {
    setCachedAnalytics(key, result);
  }
  return result;
}
