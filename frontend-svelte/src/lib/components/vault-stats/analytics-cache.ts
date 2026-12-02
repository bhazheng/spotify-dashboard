import { vaultApi } from '$lib/api/client';
import type { AnalyticsMetricType, DateRangeFilter } from '$lib/types';

export interface ChartState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

const chartCache = new Map<string, { cachedAt: number; data: unknown }>();
const SESSION_CACHE_PREFIX = 'sv_chart_v1_';
const SESSION_TTL_MS = 10 * 60 * 1000;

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
  if (hit) return hit.data as T;
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
      if (raw) {
        const parsed = JSON.parse(raw) as { cachedAt: number; data: unknown };
        if (parsed && Date.now() - parsed.cachedAt < SESSION_TTL_MS) {
          chartCache.set(key, parsed);
          return parsed.data as T;
        }
        sessionStorage.removeItem(SESSION_CACHE_PREFIX + key);
      }
    } catch {
      // ignore storage read error
    }
  }
  return null;
}

export function setCachedAnalytics<T>(key: string, data: T): void {
  const entry = { cachedAt: Date.now(), data };
  chartCache.set(key, entry);
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(entry));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function clearAnalyticsCache(): void {
  chartCache.clear();
  if (typeof window !== 'undefined') {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SESSION_CACHE_PREFIX)) {
          sessionStorage.removeItem(k);
        }
      }
    } catch {
      // ignore
    }
  }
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
