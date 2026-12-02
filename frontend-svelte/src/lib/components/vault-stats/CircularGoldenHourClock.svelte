<script lang="ts">
  import { Clock, Sparkles } from 'lucide-svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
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

<GlassCard padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <div class="p-4 sm:p-5 pb-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold text-accent flex items-center gap-2">
        <Clock class="h-4 w-4" />
        <span>24-Hour Polar Clock &amp; Golden Hour</span>
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        Radial distribution showing your peak musical golden hour.
      </p>
    </div>

    {#if goldenHour}
      <Badge variant="primary" class="px-2.5 py-1 text-[10px]">
        <Sparkles class="h-3 w-3" />
        <span>Golden Hour: {goldenHour.hourLabel} ({goldenHour.pct}%)</span>
      </Badge>
    {/if}
  </div>

  <div class="p-4 sm:p-6 flex-1 flex flex-col justify-center items-center">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Golden Hour Clock Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/golden-hour"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <Skeleton class="h-56 w-56 rounded-full" />
    {:else if radarData.length > 0}
      <div class="w-full max-w-[300px] relative">
        <svg viewBox="0 0 300 300" class="w-full h-auto max-h-[250px] select-none" role="img" aria-label="24-hour polar listening clock">
          <!-- Concentric Polar Rings -->
          {#each RINGS as ratio (ratio)}
            <circle
              cx={CX}
              cy={CY}
              r={MAX_R * ratio}
              fill="none"
              stroke="rgba(235, 219, 178, 0.09)"
              stroke-width="1"
            />
          {/each}

          <!-- 24-Hour Spokes & Clock Labels -->
          {#each radarData as datum, idx (datum.fullHour)}
            {@const outer = radialPoint(idx, radarData.length, MAX_R)}
            {@const labelPt = radialPoint(idx, radarData.length, MAX_R + 18)}
            {@const isPeak = goldenHour?.hourLabel === datum.hour}
            <line
              x1={CX}
              y1={CY}
              x2={outer.x}
              y2={outer.y}
              stroke={isPeak ? 'rgba(254, 128, 25, 0.45)' : 'rgba(235, 219, 178, 0.06)'}
              stroke-width={isPeak ? 1.5 : 1}
            />
            {#if idx % 3 === 0 || isPeak}
              <text
                x={labelPt.x}
                y={labelPt.y}
                text-anchor="middle"
                dominant-baseline="middle"
                fill={isPeak ? '#fe8019' : 'rgba(235, 219, 178, 0.55)'}
                font-size={isPeak ? '9.5' : '8.5'}
                font-family="ui-monospace, monospace"
                font-weight={isPeak ? 'bold' : 'normal'}
              >
                {datum.hour}
              </text>
            {/if}
          {/each}

          <!-- Radial Listening Polygon -->
          <polygon
            points={polygonPoints}
            fill="#fabd2f"
            fill-opacity="0.32"
            stroke="#fabd2f"
            stroke-width="2"
            stroke-linejoin="round"
          />

          <!-- Interactive Hour Nodes -->
          {#each radarData as datum, idx (datum.fullHour)}
            {@const r = Math.max(6, (datum.plays / maxPlays) * MAX_R)}
            {@const pt = radialPoint(idx, radarData.length, r)}
            {@const isPeak = goldenHour?.hourLabel === datum.hour}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 5.5 : isPeak ? 4.5 : 3}
              fill={isPeak ? '#fe8019' : '#fabd2f'}
              stroke="#1d2021"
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
          <div class="mt-2 px-3 py-1.5 rounded-lg bg-black/85 border border-primary/30 text-[11px] font-mono text-center text-foreground">
            <span class="text-primary font-bold">{item.hour}</span> • {formatNumber(item.plays)} plays • {formatHours(item.ms)} hrs
          </div>
        {:else if goldenHour}
          <div class="mt-2 px-3 py-1.5 rounded-lg bg-black/30 border border-white/5 text-[10px] font-mono text-center text-muted-foreground">
            Peak listening at <strong class="text-primary">{goldenHour.hourLabel}</strong> ({formatNumber(goldenHour.plays)} plays • {goldenHour.hours}h)
          </div>
        {/if}
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No hourly listening data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
