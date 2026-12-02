<script lang="ts">
  import { Clock, Disc3, Timer } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, DurationSpectrumAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface Props {
    data?: DurationSpectrumAnalytics | null;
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

  let metricMode = $state<'plays' | 'hours'>('plays');
  let hoveredIdx = $state<number | null>(null);

  let internalData = $state<DurationSpectrumAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let chartData = $derived(effectiveData?.chartData ?? []);
  let avgDurationSec = $derived(effectiveData?.avgDurationSec ?? 0);
  let shortestTrack = $derived(effectiveData?.shortestTrack ?? null);
  let longestTrack = $derived(effectiveData?.longestTrack ?? null);

  let maxBucketVal = $derived(
    Math.max(
      1,
      ...chartData.map((d) => (metricMode === 'plays' ? d.count : d.hours))
    )
  );

  function formatAvg(sec: number): string {
    const m = Math.floor((sec || 0) / 60);
    const s = Math.floor((sec || 0) % 60);
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<DurationSpectrumAnalytics>('duration', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load duration spectrum';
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
  <div class="p-4 sm:p-5 pb-3 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold text-secondary flex items-center gap-2">
        <Timer class="h-4 w-4" />
        <span>Track Duration Spectrum</span>
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        Distribution of song lengths from bite-sized tracks to epic marathons.
      </p>
    </div>

    <div class="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1 shrink-0 self-start sm:self-auto">
      <Pill active={metricMode === 'plays'} onclick={() => (metricMode = 'plays')}>
        <Disc3 class="h-3 w-3" />
        <span>Plays</span>
      </Pill>
      <Pill active={metricMode === 'hours'} onclick={() => (metricMode = 'hours')}>
        <Clock class="h-3 w-3" />
        <span>Hours</span>
      </Pill>
    </div>
  </div>

  <div class="p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Duration Spectrum Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/duration"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <Skeleton class="h-52 w-full rounded-xl" />
    {:else if chartData.length > 0}
      <div class="relative w-full min-w-0">
        <svg
          viewBox="0 0 460 190"
          class="w-full h-[195px] select-none"
          role="img"
          aria-label="Track duration buckets bar chart"
        >
          {#each [0, 0.25, 0.5, 0.75, 1] as ratio (ratio)}
            {@const yPos = 18 + (1 - ratio) * 132}
            <line
              x1={42}
              y1={yPos}
              x2={446}
              y2={yPos}
              stroke="rgba(235, 219, 178, 0.06)"
              stroke-dasharray="3 3"
            />
            <text
              x={36}
              y={yPos}
              text-anchor="end"
              dominant-baseline="middle"
              fill="rgba(235, 219, 178, 0.45)"
              font-size="8.5"
              font-family="ui-monospace, monospace"
            >
              {metricMode === 'plays'
                ? formatNumber(Math.round(maxBucketVal * ratio))
                : `${Math.round(maxBucketVal * ratio)}h`}
            </text>
          {/each}

          {#each chartData as entry, idx (entry.name)}
            {@const val = metricMode === 'plays' ? entry.count : entry.hours}
            {@const slotW = 400 / Math.max(1, chartData.length)}
            {@const barW = Math.min(48, slotW * 0.62)}
            {@const barH = Math.max(3, (val / maxBucketVal) * 132)}
            {@const x = 44 + idx * slotW + (slotW - barW) / 2}
            {@const y = 18 + 132 - barH}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label="{entry.name}: {val}"
              onmouseenter={() => (hoveredIdx = idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = idx)}
              onblur={() => (hoveredIdx = null)}
            >
              <rect
                {x}
                {y}
                width={barW}
                height={barH}
                rx={4}
                fill={entry.color || '#8ec07c'}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.45}
              />
              <text
                x={x + barW / 2}
                y={y - 5}
                text-anchor="middle"
                fill="rgba(235, 219, 178, 0.85)"
                font-size="8.5"
                font-family="ui-monospace, monospace"
                font-weight="bold"
              >
                {metricMode === 'plays' ? formatNumber(entry.count) : `${entry.hours}h`}
              </text>
              <text
                x={x + barW / 2}
                y={170}
                text-anchor="middle"
                fill="rgba(235, 219, 178, 0.65)"
                font-size="9"
                font-family="ui-monospace, monospace"
              >
                {entry.name}
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && chartData[hoveredIdx]}
          {@const active = chartData[hoveredIdx]}
          <div class="mt-1 px-2.5 py-1.5 rounded-lg bg-black/85 border border-white/10 text-[10px] font-mono flex items-center justify-between">
            <span class="font-bold text-secondary">{active.name}</span>
            <span>{formatNumber(active.count)} plays • {active.hours} hrs</span>
          </div>
        {/if}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-white/5 text-[10px] font-mono">
        <div class="p-2.5 rounded-lg bg-black/25 border border-white/5">
          <span class="text-muted-foreground text-[9px] block">Average Song Length</span>
          <strong class="text-foreground text-xs">{formatAvg(avgDurationSec)}</strong>
        </div>
        {#if shortestTrack}
          <div class="p-2.5 rounded-lg bg-black/25 border border-white/5 truncate">
            <span class="text-muted-foreground text-[9px] block">Shortest ({shortestTrack.duration})</span>
            <strong class="text-foreground truncate block" title="{shortestTrack.name} — {shortestTrack.artist}">
              {shortestTrack.name}
            </strong>
          </div>
        {/if}
        {#if longestTrack}
          <div class="p-2.5 rounded-lg bg-black/25 border border-white/5 truncate">
            <span class="text-muted-foreground text-[9px] block">Longest ({longestTrack.duration})</span>
            <strong class="text-foreground truncate block" title="{longestTrack.name} — {longestTrack.artist}">
              {longestTrack.name}
            </strong>
          </div>
        {/if}
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No track duration spectrum data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
