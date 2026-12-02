<script lang="ts">
  import { Clock, Disc3, Timer } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, DurationSpectrumAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { resolveM3EColor, roundedTopBarPath } from './m3e-palette';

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

<GlassCard
  padding="none"
  class="overflow-hidden h-full flex flex-col justify-between rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#364379] text-[#dde1ff] shrink-0">
        <Timer class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Track Duration Spectrum
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Distribution of song lengths from bite-sized tracks to epic marathons.
        </p>
      </div>
    </div>

    <div class="flex items-center gap-1 bg-[#0c0f0d] border border-[#404942]/40 rounded-full p-1 shrink-0 self-start sm:self-auto">
      <Pill
        active={metricMode === 'plays'}
        class="rounded-full {metricMode === 'plays'
          ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
          : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
        onclick={() => (metricMode = 'plays')}
      >
        <Disc3 class="h-3 w-3" />
        <span>Plays</span>
      </Pill>
      <Pill
        active={metricMode === 'hours'}
        class="rounded-full {metricMode === 'hours'
          ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
          : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
        onclick={() => (metricMode = 'hours')}
      >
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
      <Skeleton class="h-52 w-full rounded-[20px]" />
    {:else if chartData.length > 0}
      <div class="relative w-full min-w-0 p-3 rounded-[20px] bg-[#1d211e] border border-[#404942]/35">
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
              stroke="#404942"
              stroke-opacity="0.45"
              stroke-dasharray="3 3"
            />
            <text
              x={36}
              y={yPos}
              text-anchor="end"
              dominant-baseline="middle"
              fill="#8a938b"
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
            {@const barH = Math.max(6, (val / maxBucketVal) * 132)}
            {@const x = 44 + idx * slotW + (slotW - barW) / 2}
            {@const y = 18 + 132 - barH}
            {@const barColor = resolveM3EColor(entry.color, idx, entry.name)}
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
              <path
                d={roundedTopBarPath(x, y, barW, barH, 8)}
                fill={barColor}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.4}
              />
              <text
                x={x + barW / 2}
                y={y - 6}
                text-anchor="middle"
                fill="#e2e3df"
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
                fill="#c0c9c0"
                font-size="9"
              >
                {entry.name}
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && chartData[hoveredIdx]}
          {@const active = chartData[hoveredIdx]}
          <div class="mt-2 px-3.5 py-2 rounded-full bg-[#272c28] border border-[#404942]/50 text-xs flex items-center justify-between">
            <span class="font-bold text-[#b7c4ff]">{active.name}</span>
            <span class="font-mono tabular-nums text-[#e2e3df] text-[11px]">{formatNumber(active.count)} plays • {active.hours} hrs</span>
          </div>
        {/if}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[#404942]/35 text-xs">
        <div class="p-3 rounded-[20px] bg-[#272c28] border border-[#404942]/35">
          <span class="text-[#c0c9c0] text-[10px] block">Average Song Length</span>
          <strong class="text-[#6de09f] text-sm font-bold tracking-tight tabular-nums">{formatAvg(avgDurationSec)}</strong>
        </div>
        {#if shortestTrack}
          <div class="p-3 rounded-[20px] bg-[#272c28] border border-[#404942]/35 truncate">
            <span class="text-[#c0c9c0] text-[10px] font-mono tabular-nums block">Shortest ({shortestTrack.duration})</span>
            <strong class="text-[#e2e3df] text-xs font-semibold truncate block mt-0.5" title="{shortestTrack.name} — {shortestTrack.artist}">
              {shortestTrack.name}
            </strong>
          </div>
        {/if}
        {#if longestTrack}
          <div class="p-3 rounded-[20px] bg-[#272c28] border border-[#404942]/35 truncate">
            <span class="text-[#c0c9c0] text-[10px] font-mono tabular-nums block">Longest ({longestTrack.duration})</span>
            <strong class="text-[#e2e3df] text-xs font-semibold truncate block mt-0.5" title="{longestTrack.name} — {longestTrack.artist}">
              {longestTrack.name}
            </strong>
          </div>
        {/if}
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-[#8a938b]">
        No track duration spectrum data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
