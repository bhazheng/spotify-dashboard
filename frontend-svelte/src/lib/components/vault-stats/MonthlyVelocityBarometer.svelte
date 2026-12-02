<script lang="ts">
  import { BarChart3, Clock, Disc3, Flame, Trophy } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, VelocityPoint } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { roundedTopBarPath } from './m3e-palette';

  interface Props {
    data?: VelocityPoint[] | null;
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

  let metricMode = $state<'ms' | 'plays'>('ms');
  let hoveredIdx = $state<number | null>(null);

  let internalData = $state<VelocityPoint[] | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let series = $derived(
    (Array.isArray(effectiveData) ? effectiveData : []).map((item) => ({
      ...item,
      metricVal: metricMode === 'ms' ? Number((item.ms / 3600000).toFixed(1)) : item.plays
    }))
  );

  let peakItem = $derived.by(() => {
    if (series.length === 0) return null;
    let peak = series[0];
    for (const item of series) {
      if (item.metricVal > peak.metricVal) peak = item;
    }
    return peak;
  });

  let avgValue = $derived.by(() => {
    if (series.length === 0) return 0;
    const sum = series.reduce((acc, item) => acc + item.metricVal, 0);
    return Number((sum / series.length).toFixed(1));
  });

  const SVG_W = 760;
  const SVG_H = 260;
  const PAD_L = 44;
  const PAD_R = 16;
  const PAD_T = 20;
  const PAD_B = 34;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  let maxVal = $derived(Math.max(1, ...series.map((d) => d.metricVal)));

  let bars = $derived.by(() => {
    const count = Math.max(1, series.length);
    const slotW = PLOT_W / count;
    const barW = Math.max(3, Math.min(28, slotW * 0.7));
    return series.map((d, idx) => {
      const h = (d.metricVal / maxVal) * PLOT_H;
      const x = PAD_L + idx * slotW + (slotW - barW) / 2;
      const y = PAD_T + PLOT_H - h;
      const cx = x + barW / 2;
      return { ...d, idx, x, y, w: barW, h, cx };
    });
  });

  let trendlinePath = $derived.by(() => {
    if (bars.length < 2) return '';
    return bars
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${b.cx.toFixed(1)} ${b.y.toFixed(1)}`)
      .join(' ');
  });

  let avgY = $derived(PAD_T + PLOT_H - (avgValue / maxVal) * PLOT_H);

  let labelStep = $derived(Math.max(1, Math.ceil(bars.length / 10)));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<VelocityPoint[]>('velocity', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load velocity';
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
  class="overflow-hidden h-full rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#00522f] text-[#8afdb9] shrink-0">
        <BarChart3 class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Listening Velocity &amp; Peak Barometer
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Monthly volume progression, trendline velocity, and all-time peak periods.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if peakItem}
        <Badge
          variant="primary"
          class="hidden md:inline-flex rounded-full bg-[#7d2d0a] text-[#ffdbce] border-[#ffb599]/30 px-3 py-1 text-[11px] font-semibold"
        >
          <Flame class="h-3 w-3" />
          <span>Peak: {peakItem.month} ({formatNumber(peakItem.metricVal)} {metricMode === 'ms' ? 'hrs' : 'plays'})</span>
        </Badge>
      {/if}

      <div class="flex items-center gap-1 bg-[#0c0f0d] border border-[#404942]/40 rounded-full p-1 shrink-0">
        <Pill
          active={metricMode === 'ms'}
          class="rounded-full {metricMode === 'ms'
            ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
            : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
          onclick={() => (metricMode = 'ms')}
        >
          <Clock class="h-3 w-3" />
          <span>Hours</span>
        </Pill>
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
      </div>
    </div>
  </div>

  <div class="p-4 sm:p-6">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Velocity Barometer Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/velocity"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <Skeleton class="h-[260px] w-full rounded-[20px]" />
    {:else if bars.length > 0}
      <div class="relative w-full min-w-0 p-3 sm:p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/35">
        <svg
          viewBox="0 0 {SVG_W} {SVG_H}"
          class="w-full h-[260px] select-none"
          role="img"
          aria-label="Monthly listening velocity barometer chart"
        >
          <defs>
            <linearGradient id="vaultBarRegular" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#6de09f" stop-opacity="0.95" />
              <stop offset="100%" stop-color="#00522f" stop-opacity="0.65" />
            </linearGradient>
            <linearGradient id="vaultBarPeak" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ffb599" stop-opacity="1" />
              <stop offset="100%" stop-color="#7d2d0a" stop-opacity="0.7" />
            </linearGradient>
          </defs>

          <!-- Horizontal Grid Lines & Y-Axis Ticks -->
          {#each [0, 0.25, 0.5, 0.75, 1] as ratio (ratio)}
            {@const yPos = PAD_T + PLOT_H - ratio * PLOT_H}
            <line
              x1={PAD_L}
              y1={yPos}
              x2={SVG_W - PAD_R}
              y2={yPos}
              stroke="#404942"
              stroke-opacity="0.45"
              stroke-dasharray="3 3"
              stroke-width="1"
            />
            <text
              x={PAD_L - 8}
              y={yPos}
              text-anchor="end"
              dominant-baseline="middle"
              fill="#8a938b"
              font-size="9"
              font-family="ui-monospace, monospace"
            >
              {metricMode === 'ms'
                ? Math.round(maxVal * ratio)
                : formatNumber(Math.round(maxVal * ratio))}
            </text>
          {/each}

          <!-- Rounded-Top Bars -->
          {#each bars as bar (bar.month)}
            {@const isPeak = peakItem && bar.month === peakItem.month}
            {@const isHovered = hoveredIdx === bar.idx}
            {@const barHeight = Math.max(3, bar.h)}
            {@const barTop = PAD_T + PLOT_H - barHeight}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label="{bar.month}: {bar.metricVal} {metricMode === 'ms' ? 'hours' : 'plays'}"
              onmouseenter={() => (hoveredIdx = bar.idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = bar.idx)}
              onblur={() => (hoveredIdx = null)}
            >
              <path
                d={roundedTopBarPath(bar.x, barTop, bar.w, barHeight, Math.min(6, bar.w / 2))}
                fill={isPeak ? 'url(#vaultBarPeak)' : 'url(#vaultBarRegular)'}
                opacity={hoveredIdx === null || isHovered ? 1 : 0.4}
              />
              <!-- Invisible wider hit target for narrow bars -->
              <rect
                x={bar.cx - Math.max(bar.w / 2, 6)}
                y={PAD_T}
                width={Math.max(bar.w, 12)}
                height={PLOT_H}
                fill="transparent"
              />
              {#if bar.idx % labelStep === 0}
                <text
                  x={bar.cx}
                  y={SVG_H - 12}
                  text-anchor="middle"
                  fill="#8a938b"
                  font-size="9"
                  font-family="ui-monospace, monospace"
                >
                  {bar.month}
                </text>
              {/if}
            </g>
          {/each}

          <!-- Periwinkle Trendline Overlay -->
          {#if trendlinePath}
            <path
              d={trendlinePath}
              fill="none"
              stroke="#b7c4ff"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              pointer-events="none"
            />
          {/if}

          <!-- Average Benchmark Line -->
          <line
            x1={PAD_L}
            y1={avgY}
            x2={SVG_W - PAD_R}
            y2={avgY}
            stroke="#ffd97d"
            stroke-width="1.5"
            stroke-dasharray="4 4"
            pointer-events="none"
          />
          <text
            x={SVG_W - PAD_R - 4}
            y={Math.max(PAD_T + 10, avgY - 6)}
            text-anchor="end"
            fill="#ffd97d"
            font-size="9.5"
            font-family="ui-monospace, monospace"
            font-weight="bold"
            pointer-events="none"
          >
            Avg: {avgValue}{metricMode === 'ms' ? 'h' : 'p'}
          </text>
        </svg>

        {#if hoveredIdx !== null && bars[hoveredIdx]}
          {@const active = bars[hoveredIdx]}
          {@const isPeak = peakItem && active.month === peakItem.month}
          <div class="mt-3 p-3 rounded-[20px] bg-[#272c28] border border-[#404942]/50 text-xs flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="font-mono tabular-nums font-bold text-[#e2e3df]">{active.month}</span>
              {#if isPeak}
                <Badge
                  variant="accent"
                  class="rounded-full bg-[#7d2d0a] text-[#ffdbce] border-[#ffb599]/30 px-2.5 py-0.5 text-[10px]"
                >
                  <Trophy class="h-2.5 w-2.5" />
                  <span>PEAK</span>
                </Badge>
              {/if}
              <span class="font-mono tabular-nums text-[#6de09f] font-bold">
                {metricMode === 'ms' ? `${active.metricVal} Hours` : `${formatNumber(active.metricVal)} Plays`}
              </span>
            </div>
            <span class="text-xs text-[#c0c9c0] truncate">
              Top Anthem: <strong class="text-[#e2e3df]">{active.topTrack}</strong>
            </span>
          </div>
        {/if}
      </div>
    {:else}
      <div class="h-[240px] flex items-center justify-center text-xs text-[#8a938b]">
        No listening data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
