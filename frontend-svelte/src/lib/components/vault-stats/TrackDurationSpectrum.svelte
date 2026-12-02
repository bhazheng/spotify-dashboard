<script lang="ts">
  import { Clock, Disc3, Timer } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    M3ButtonGroup,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3Shape,
    Skeleton,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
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

  let totalPlays = $derived(chartData.reduce((acc, d) => acc + d.count, 0));
  let totalHours = $derived(
    Number(chartData.reduce((acc, d) => acc + d.hours, 0).toFixed(1))
  );
  let dominantBucket = $derived.by(() => {
    if (chartData.length === 0) return null;
    let best = chartData[0];
    for (const d of chartData) {
      if (d.count > best.count) best = d;
    }
    const pct = totalPlays > 0 ? Math.round((best.count / totalPlays) * 100) : 0;
    return { ...best, pct };
  });

  const metricOptions: M3ButtonGroupOption[] = [
    { value: 'plays', label: 'Plays', icon: Disc3 as unknown as M3ButtonGroupOption['icon'] },
    { value: 'hours', label: 'Hours', icon: Clock as unknown as M3ButtonGroupOption['icon'] }
  ];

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

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="cookie6" size={42} tone="secondary">
        <Timer class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Track Duration Spectrum
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Distribution of song lengths from short interludes to extended tracks.
        </p>
      </div>
    </div>

    <M3ButtonGroup
      options={metricOptions}
      value={metricMode}
      onchange={(val) => (metricMode = val as 'plays' | 'hours')}
      size="sm"
      ariaLabel="Duration metric"
      class="self-start sm:self-auto"
    />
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
      <div class="space-y-3.5">
        <div class="relative w-full min-w-0 p-3 rounded-[24px] bg-surface-container-low">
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
                stroke="var(--md-sys-color-outline-variant)"
                stroke-opacity="0.45"
                stroke-dasharray="3 3"
              />
              <text
                x={36}
                y={yPos}
                text-anchor="end"
                dominant-baseline="middle"
                fill="var(--md-sys-color-outline)"
                font-size="8.5"
                font-family="var(--font-mono)"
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
                  fill="var(--md-sys-color-on-surface)"
                  font-size="8.5"
                  font-family="var(--font-mono)"
                  font-weight="bold"
                >
                  {metricMode === 'plays' ? formatNumber(entry.count) : `${entry.hours}h`}
                </text>
                <text
                  x={x + barW / 2}
                  y={170}
                  text-anchor="middle"
                  fill="var(--md-sys-color-on-surface-variant)"
                  font-size="9"
                  font-family="var(--font-sans)"
                >
                  {entry.name}
                </text>
              </g>
            {/each}
          </svg>

          {#if hoveredIdx !== null && chartData[hoveredIdx]}
            {@const active = chartData[hoveredIdx]}
            <div class="mt-2 px-4 py-2 rounded-full bg-surface-container-high text-xs flex items-center justify-between">
              <span class="font-bold text-secondary">{active.name}</span>
              <span class="tabular-nums text-on-surface text-[11px]">{formatNumber(active.count)} plays • {active.hours} hrs</span>
            </div>
          {/if}
        </div>

        <!-- Compact Bucket Share Breakdown (balances adjacent Sessions list) -->
        <M3ListGroup gap="tight">
          {#each chartData.slice(0, 4) as entry, idx (entry.name)}
            {@const dotColor = resolveM3EColor(entry.color, idx, entry.name)}
            {@const sharePct = totalPlays > 0 ? Math.round((entry.count / totalPlays) * 100) : 0}
            <M3ListItem
              active={hoveredIdx === idx}
              class="py-2 bg-surface-container-high"
            >
              {#snippet leading()}
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={dotColor}></span>
              {/snippet}
              <span class="text-xs font-medium truncate block">{entry.name}</span>
              {#snippet trailing()}
                <div class="flex items-center gap-3 tabular-nums text-xs">
                  <span class="text-[11px] opacity-75">{entry.hours}h</span>
                  <span class="font-bold">{sharePct}%</span>
                </div>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <M3Card variant="tonal-primary" radius="lg" padding="sm">
          <span class="type-label-medium text-on-primary-container/80 block">Average Length</span>
          <strong class="type-title-large text-on-primary-container tabular-nums mt-0.5 block">{formatAvg(avgDurationSec)}</strong>
        </M3Card>
        {#if shortestTrack}
          <M3Card variant="elevated" radius="lg" padding="sm" class="truncate">
            <span class="type-label-medium text-on-surface-variant tabular-nums block">Shortest ({shortestTrack.duration})</span>
            <strong class="text-on-surface text-xs font-semibold truncate block mt-0.5" title="{shortestTrack.name} — {shortestTrack.artist}">
              {shortestTrack.name}
            </strong>
          </M3Card>
        {:else if dominantBucket}
          <M3Card variant="elevated" radius="lg" padding="sm">
            <span class="type-label-medium text-on-surface-variant block">Sweet Spot</span>
            <strong class="type-title-large text-on-surface tabular-nums mt-0.5 block">{dominantBucket.name}</strong>
          </M3Card>
        {/if}
        {#if longestTrack}
          <M3Card variant="elevated" radius="lg" padding="sm" class="truncate">
            <span class="type-label-medium text-on-surface-variant tabular-nums block">Longest ({longestTrack.duration})</span>
            <strong class="text-on-surface text-xs font-semibold truncate block mt-0.5" title="{longestTrack.name} — {longestTrack.artist}">
              {longestTrack.name}
            </strong>
          </M3Card>
        {:else}
          <M3Card variant="elevated" radius="lg" padding="sm">
            <span class="type-label-medium text-on-surface-variant block">Evaluated Time</span>
            <strong class="type-title-large text-on-surface tabular-nums mt-0.5 block">{formatNumber(Math.round(totalHours))}h</strong>
          </M3Card>
        {/if}
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-on-surface-variant">
        No track duration spectrum data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
