<script lang="ts">
  import { Activity, CheckCircle2, FastForward, Laptop } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, M3Card, M3Shape, Skeleton } from '$lib/components/ui';
  import type { BehaviorAnalytics, DateRangeFilter } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { resolveM3EColor } from './m3e-palette';

  interface Props {
    data?: BehaviorAnalytics | null;
    loading?: boolean;
    error?: string | null;
    dateRange?: DateRangeFilter | null;
    userId?: string;
    autoFetch?: boolean;
    onRetry?: () => void;
  }

  let {
    data = undefined,
    loading = undefined,
    error = undefined,
    dateRange = null,
    userId = undefined,
    autoFetch = false,
    onRetry
  }: Props = $props();

  let hoveredReason = $state<number | null>(null);
  let hoveredPlatform = $state<number | null>(null);

  let internalData = $state<BehaviorAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let reasonData = $derived(effectiveData?.reasonData ?? []);
  let platformData = $derived(effectiveData?.platformData ?? []);
  let completionRate = $derived(effectiveData?.completionRate ?? 0);

  interface DonutSegment {
    name: string;
    value: number;
    color: string;
    pct: number;
    dashArray: string;
    dashOffset: number;
  }

  const RADIUS = 44;
  const CIRC = 2 * Math.PI * RADIUS;

  function buildDonutSegments(items: Array<{ name: string; value: number; color: string }>): DonutSegment[] {
    const total = items.reduce((acc, item) => acc + Math.max(0, item.value), 0);
    if (total <= 0) return [];
    let offset = 0;
    return items.map((item, idx) => {
      const val = Math.max(0, item.value);
      const frac = val / total;
      const len = frac * CIRC;
      const seg: DonutSegment = {
        name: item.name,
        value: val,
        color: resolveM3EColor(item.color, idx, item.name),
        pct: Math.round(frac * 100),
        dashArray: `${Math.max(0, len - 1.5)} ${CIRC}`,
        dashOffset: -offset
      };
      offset += len;
      return seg;
    });
  }

  function cleanLegendLabel(raw: string): string {
    return raw.replace(/\s*\([^)]*\)\s*/g, '').trim();
  }

  function shortDonutLabel(raw: string): string {
    const clean = cleanLegendLabel(raw);
    const lower = clean.toLowerCase();
    if (lower.includes('windows')) return 'Windows';
    if (lower.includes('macos')) return 'macOS';
    if (lower.includes('android')) return 'Android';
    if (lower.includes('ios')) return 'iOS';
    if (lower.includes('web')) return 'Web';
    if (lower.includes('smart tv')) return 'Cast / TV';
    if (lower.includes('paused')) return 'Paused';
    if (lower.includes('other')) return 'Other';
    return clean.split(' ')[0] || clean;
  }

  let reasonSegments = $derived(buildDonutSegments(reasonData));
  let platformSegments = $derived(buildDonutSegments(platformData));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<BehaviorAnalytics>('behavior', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load behavior data';
    } finally {
      internalLoading = false;
    }
  }

  $effect(() => {
    if (autoFetch && data === undefined) {
      void userId;
      void dateRange?.start;
      void dateRange?.end;
      loadStandalone();
    }
  });

  function handleRetry() {
    if (onRetry) {
      onRetry();
    } else if (autoFetch) {
      loadStandalone();
    }
  }
</script>

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-wrap items-center justify-between gap-2.5">
    <div class="flex items-start gap-3">
      <M3Shape shape="cookie4" size={42} tone="tertiary">
        <Activity class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Listening Behavior &amp; Devices
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Completion vs. skip habits and device breakdown.
        </p>
      </div>
    </div>

    <Badge variant="primary" class="px-3 py-1 text-[11px] tabular-nums">
      <CheckCircle2 class="h-3 w-3" />
      <span>{completionRate.toFixed(1)}% Completed</span>
    </Badge>
  </div>

  <div class="p-4 sm:p-5 flex-1 flex flex-col justify-center">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Behavior Breakdown Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/behavior"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Skeleton class="h-44 w-full rounded-[20px]" />
        <Skeleton class="h-44 w-full rounded-[20px]" />
      </div>
    {:else if reasonSegments.length > 0 || platformSegments.length > 0}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <!-- Donut 1: End Reasons -->
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex flex-col items-center space-y-3">
          <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
            <FastForward class="h-3.5 w-3.5 text-error" />
            <span>End Reasons (Skip Rate)</span>
          </span>

          <div class="relative w-36 h-36 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Track end reasons distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--md-sys-color-surface-container-highest)" stroke-width="14" />
              {#each reasonSegments as seg, idx (seg.name)}
                <circle
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width={hoveredReason === idx ? 16 : 14}
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                  class="cursor-pointer transition-all duration-150"
                  role="button"
                  tabindex="0"
                  aria-label="{seg.name}: {seg.pct}%"
                  onmouseenter={() => (hoveredReason = idx)}
                  onmouseleave={() => (hoveredReason = null)}
                  onfocus={() => (hoveredReason = idx)}
                  onblur={() => (hoveredReason = null)}
                />
              {/each}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              {#if hoveredReason !== null && reasonSegments[hoveredReason]}
                <span class="text-base font-bold tabular-nums text-on-surface leading-tight">{reasonSegments[hoveredReason].pct}%</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[78px]">
                  {shortDonutLabel(reasonSegments[hoveredReason].name)}
                </span>
              {:else}
                <span class="text-base font-bold tabular-nums text-primary leading-tight">{completionRate.toFixed(0)}%</span>
                <span class="text-[10px] text-on-surface-variant">Completed</span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1.5 text-[11px]">
            {#each reasonSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-full transition-colors {hoveredReason === idx ? 'bg-surface-container-highest text-on-surface' : 'text-on-surface-variant'}">
                <span class="flex items-center gap-1.5 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate" title={seg.name}>{cleanLegendLabel(seg.name)}</span>
                </span>
                <span class="tabular-nums font-bold shrink-0 text-on-surface">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </M3Card>

        <!-- Donut 2: Platform Distribution -->
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex flex-col items-center space-y-3">
          <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
            <Laptop class="h-3.5 w-3.5 text-secondary" />
            <span>Hardware &amp; Platform</span>
          </span>

          <div class="relative w-36 h-36 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Listening platform distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--md-sys-color-surface-container-highest)" stroke-width="14" />
              {#each platformSegments as seg, idx (seg.name)}
                <circle
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width={hoveredPlatform === idx ? 16 : 14}
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                  class="cursor-pointer transition-all duration-150"
                  role="button"
                  tabindex="0"
                  aria-label="{seg.name}: {seg.pct}%"
                  onmouseenter={() => (hoveredPlatform = idx)}
                  onmouseleave={() => (hoveredPlatform = null)}
                  onfocus={() => (hoveredPlatform = idx)}
                  onblur={() => (hoveredPlatform = null)}
                />
              {/each}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              {#if hoveredPlatform !== null && platformSegments[hoveredPlatform]}
                <span class="text-base font-bold tabular-nums text-on-surface leading-tight">{platformSegments[hoveredPlatform].pct}%</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[78px]">
                  {shortDonutLabel(platformSegments[hoveredPlatform].name)}
                </span>
              {:else if platformSegments[0]}
                <span class="text-base font-bold tabular-nums text-secondary leading-tight">{platformSegments[0].pct}%</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[78px]">
                  {shortDonutLabel(platformSegments[0].name)}
                </span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1.5 text-[11px]">
            {#each platformSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-full transition-colors {hoveredPlatform === idx ? 'bg-surface-container-highest text-on-surface' : 'text-on-surface-variant'}">
                <span class="flex items-center gap-1.5 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate" title={seg.name}>{seg.name}</span>
                </span>
                <span class="tabular-nums font-bold shrink-0 text-on-surface">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </M3Card>
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-on-surface-variant">
        No listening behavior data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
