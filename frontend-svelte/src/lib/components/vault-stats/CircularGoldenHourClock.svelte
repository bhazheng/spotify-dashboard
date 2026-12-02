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

<GlassCard
  padding="none"
  class="overflow-hidden h-full flex flex-col justify-between rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-wrap items-center justify-between gap-2.5">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#7d2d0a] text-[#ffdbce] shrink-0">
        <Clock class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          24-Hour Polar Clock &amp; Golden Hour
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Radial distribution showing your peak musical golden hour.
        </p>
      </div>
    </div>

    {#if goldenHour}
      <Badge
        variant="primary"
        class="rounded-full bg-[#7d2d0a] text-[#ffdbce] border-[#ffb599]/30 px-3 py-1 text-[11px] font-semibold"
      >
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
      <div class="w-full max-w-[320px] relative p-3 rounded-[24px] bg-[#1d211e] border border-[#404942]/35">
        <svg viewBox="0 0 300 300" class="w-full h-auto max-h-[250px] select-none" role="img" aria-label="24-hour polar listening clock">
          <!-- Concentric Polar Rings -->
          {#each RINGS as ratio (ratio)}
            <circle
              cx={CX}
              cy={CY}
              r={MAX_R * ratio}
              fill="none"
              stroke="#404942"
              stroke-opacity="0.45"
              stroke-width="1"
            />
          {/each}

          <!-- 24-Hour Spokes & Clock Labels -->
          {#each radarData as datum, idx (datum.fullHour)}
            {@const outer = radialPoint(idx, radarData.length, MAX_R)}
            {@const labelPt = radialPoint(idx, radarData.length, MAX_R + 18)}
            {@const petalPt = radialPoint(idx, radarData.length, Math.max(6, (datum.plays / maxPlays) * MAX_R))}
            {@const isPeak = goldenHour?.hourLabel === datum.hour}
            <line
              x1={CX}
              y1={CY}
              x2={outer.x}
              y2={outer.y}
              stroke="#404942"
              stroke-opacity="0.3"
              stroke-width="1"
            />
            <!-- Expressive radial petal ray -->
            <line
              x1={CX}
              y1={CY}
              x2={petalPt.x}
              y2={petalPt.y}
              stroke={isPeak ? '#ffb599' : '#6de09f'}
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
                fill={isPeak ? '#ffb599' : '#8a938b'}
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
            fill="#6de09f"
            fill-opacity="0.22"
            stroke="#6de09f"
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
              r={hoveredIdx === idx ? 5.5 : isPeak ? 5 : 3}
              fill={isPeak ? '#ffb599' : '#6de09f'}
              stroke="#191d1a"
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
          <div class="mt-2.5 px-3 py-2 rounded-full bg-[#272c28] border border-[#6de09f]/40 text-[11px] font-mono tabular-nums text-center text-[#e2e3df]">
            <span class="text-[#6de09f] font-bold">{item.hour}</span> • {formatNumber(item.plays)} plays • {formatHours(item.ms)} hrs
          </div>
        {:else if goldenHour}
          <div class="mt-2.5 px-3 py-2 rounded-full bg-[#272c28] border border-[#404942]/40 text-[11px] text-center text-[#c0c9c0]">
            Peak listening at <strong class="text-[#ffb599] font-mono">{goldenHour.hourLabel}</strong>
            <span class="font-mono tabular-nums text-[#8a938b]">({formatNumber(goldenHour.plays)} plays • {goldenHour.hours}h)</span>
          </div>
        {/if}
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-[#8a938b]">
        No hourly listening data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
