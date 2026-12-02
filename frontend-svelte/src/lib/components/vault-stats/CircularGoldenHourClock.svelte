<script lang="ts">
  import { Clock, Sparkles } from 'lucide-svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, M3Card, M3Shape, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, GoldenHourAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface Props {
    data?: GoldenHourAnalytics | null;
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

  let hoveredIdx = $state<number | null>(null);

  let internalData = $state<GoldenHourAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let radarData = $derived(effectiveData?.radarData ?? []);
  let goldenHour = $derived(effectiveData?.goldenHourInfo ?? null);

  const CX = 150;
  const CY = 150;
  const MAX_R = 104;
  const RINGS = [0.25, 0.5, 0.75, 1];

  let maxPlays = $derived(Math.max(1, ...radarData.map((d) => d.plays)));

  function radialPoint(index: number, total: number, radius: number): { x: number; y: number } {
    const angle = (Math.PI * 2 * index) / Math.max(1, total) - Math.PI / 2;
    return {
      x: CX + Math.cos(angle) * radius,
      y: CY + Math.sin(angle) * radius
    };
  }

  let polygonPoints = $derived(
    radarData
      .map((d, idx) => {
        const r = Math.max(6, (d.plays / maxPlays) * MAX_R);
        const pt = radialPoint(idx, radarData.length, r);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ')
  );

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<GoldenHourAnalytics>('golden-hour', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load golden hour clock';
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
      <M3Shape shape="sunny" size={42} tone="tertiary">
        <Clock class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          24-Hour Polar Clock &amp; Golden Hour
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Radial distribution showing your peak listening hour.
        </p>
      </div>
    </div>

    {#if goldenHour}
      <Badge variant="tertiary" class="px-3 py-1 text-[11px] tabular-nums">
        <Sparkles class="h-3 w-3" />
        <span>Golden Hour: {goldenHour.hourLabel} ({goldenHour.pct}%)</span>
      </Badge>
    {/if}
  </div>

  <div class="p-4 sm:p-6 flex-1 flex flex-col justify-between gap-4">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Golden Hour Clock Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/golden-hour"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="flex-1 flex items-center justify-center">
        <Skeleton class="h-60 w-60 rounded-full" />
      </div>
    {:else if radarData.length > 0}
      <div class="w-full flex-1 flex flex-col items-center justify-center p-4 rounded-[24px] bg-surface-container-low">
        <svg viewBox="0 0 300 300" class="w-full max-w-[300px] h-auto select-none" role="img" aria-label="24-hour polar listening clock">
          <!-- Concentric Polar Rings -->
          {#each RINGS as ratio (ratio)}
            <circle
              cx={CX}
              cy={CY}
              r={MAX_R * ratio}
              fill="none"
              stroke="var(--md-sys-color-outline-variant)"
              stroke-opacity="0.45"
              stroke-width="1"
            />
          {/each}

          <!-- 24-Hour Spokes & Clock Labels -->
          {#each radarData as datum, idx (datum.fullHour)}
            {@const outer = radialPoint(idx, radarData.length, MAX_R)}
            {@const labelPt = radialPoint(idx, radarData.length, MAX_R + 18)}
            {@const petalPt = radialPoint(idx, radarData.length, Math.max(6, (datum.plays / maxPlays) * MAX_R))}
            {@const isPeak = Boolean(goldenHour?.hourLabel?.startsWith(datum.hour))}
            <line
              x1={CX}
              y1={CY}
              x2={outer.x}
              y2={outer.y}
              stroke="var(--md-sys-color-outline-variant)"
              stroke-opacity="0.3"
              stroke-width="1"
            />
            <!-- Expressive radial petal ray -->
            <line
              x1={CX}
              y1={CY}
              x2={petalPt.x}
              y2={petalPt.y}
              stroke={isPeak ? 'var(--chart-3)' : 'var(--chart-1)'}
              stroke-opacity={isPeak ? 0.95 : 0.35}
              stroke-width={isPeak ? 4 : 2.5}
              stroke-linecap="round"
            />
            {#if idx % 3 === 0 || isPeak}
              <text
                x={labelPt.x}
                y={labelPt.y}
                text-anchor="middle"
                dominant-baseline="middle"
                fill={isPeak ? 'var(--chart-3)' : 'var(--md-sys-color-outline)'}
                font-size={isPeak ? '9.5' : '8.5'}
                font-family="var(--font-mono)"
                font-weight={isPeak ? 'bold' : 'normal'}
              >
                {datum.hour}
              </text>
            {/if}
          {/each}

          <!-- Radial Listening Polygon -->
          <polygon
            points={polygonPoints}
            fill="var(--chart-1)"
            fill-opacity="0.22"
            stroke="var(--chart-1)"
            stroke-width="2"
            stroke-linejoin="round"
          />

          <!-- Interactive Hour Nodes -->
          {#each radarData as datum, idx (datum.fullHour)}
            {@const r = Math.max(6, (datum.plays / maxPlays) * MAX_R)}
            {@const pt = radialPoint(idx, radarData.length, r)}
            {@const isPeak = Boolean(goldenHour?.hourLabel?.startsWith(datum.hour))}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 5.5 : isPeak ? 5.2 : 3}
              fill={isPeak ? 'var(--chart-3)' : 'var(--chart-1)'}
              stroke="var(--md-sys-color-surface-container)"
              stroke-width="1.5"
              class="cursor-pointer transition-all"
              role="button"
              tabindex="0"
              aria-label="{datum.hour}: {datum.plays} plays"
              onmouseenter={() => (hoveredIdx = idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = idx)}
              onblur={() => (hoveredIdx = null)}
            />
          {/each}
        </svg>

        {#if hoveredIdx !== null && radarData[hoveredIdx]}
          {@const item = radarData[hoveredIdx]}
          <div class="mt-2 px-4 py-1.5 rounded-full bg-surface-container-high text-xs tabular-nums text-center text-on-surface">
            <span class="text-primary font-bold">{item.hour}</span> • {formatNumber(item.plays)} plays • {formatHours(item.ms)} hrs
          </div>
        {/if}
      </div>

      {#if goldenHour}
        <div class="grid grid-cols-3 gap-2.5 text-xs">
          <M3Card variant="tonal-tertiary" radius="lg" padding="sm">
            <span class="type-label-medium text-on-tertiary-container/80 block">Peak Window</span>
            <strong class="type-title-medium text-on-tertiary-container tabular-nums mt-0.5 block">{goldenHour.hourLabel}</strong>
          </M3Card>
          <M3Card variant="elevated" radius="lg" padding="sm">
            <span class="type-label-medium text-on-surface-variant block">Peak Volume</span>
            <strong class="type-title-medium text-on-surface tabular-nums mt-0.5 block">{formatNumber(goldenHour.plays)}</strong>
          </M3Card>
          <M3Card variant="elevated" radius="lg" padding="sm">
            <span class="type-label-medium text-on-surface-variant block">Peak Hours</span>
            <strong class="type-title-medium text-on-surface tabular-nums mt-0.5 block">{goldenHour.hours}h ({goldenHour.pct}%)</strong>
          </M3Card>
        </div>
      {/if}
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-on-surface-variant">
        No hourly listening data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
