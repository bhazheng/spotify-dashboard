<script lang="ts">
  import { BarChart3, Clock, Disc3, Flame, Trophy } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, VelocityPoint } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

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

<GlassCard padding="none" class="overflow-hidden h-full">
  <div class="p-4 sm:p-5 pb-3 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold text-primary flex items-center gap-2">
        <BarChart3 class="h-4 w-4" />
        <span>Listening Velocity &amp; Peak Barometer</span>
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        Monthly volume progression, trendline velocity, and all-time peak periods.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if peakItem}
        <Badge variant="primary" class="hidden md:inline-flex px-2.5 py-1 text-[10px]">
          <Flame class="h-3 w-3" />
          <span>Peak: {peakItem.month} ({formatNumber(peakItem.metricVal)} {metricMode === 'ms' ? 'hrs' : 'plays'})</span>
        </Badge>
      {/if}

      <div class="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1 shrink-0">
        <Pill active={metricMode === 'ms'} onclick={() => (metricMode = 'ms')}>
          <Clock class="h-3 w-3" />
          <span>Hours</span>
        </Pill>
        <Pill active={metricMode === 'plays'} onclick={() => (metricMode = 'plays')}>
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
      <Skeleton class="h-[260px] w-full rounded-xl" />
    {:else if bars.length > 0}
      <div class="relative w-full min-w-0">
        <svg
          viewBox="0 0 {SVG_W} {SVG_H}"
          class="w-full h-[260px] select-none"
          role="img"
          aria-label="Monthly listening velocity barometer chart"
        >
          <defs>
            <linearGradient id="vaultBarRegular" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fabd2f" stop-opacity="0.92" />
              <stop offset="100%" stop-color="#d79921" stop-opacity="0.35" />
            </linearGradient>
            <linearGradient id="vaultBarPeak" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fe8019" stop-opacity="1" />
              <stop offset="100%" stop-color="#fb4934" stop-opacity="0.55" />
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
              stroke="rgba(235, 219, 178, 0.06)"
              stroke-dasharray="3 3"
              stroke-width="1"
            />
            <text
              x={PAD_L - 8}
              y={yPos}
              text-anchor="end"
              dominant-baseline="middle"
              fill="rgba(235, 219, 178, 0.45)"
              font-size="9"
              font-family="ui-monospace, monospace"
            >
              {metricMode === 'ms'
                ? Math.round(maxVal * ratio)
                : formatNumber(Math.round(maxVal * ratio))}
            </text>
          {/each}

          <!-- Bars -->
          {#each bars as bar (bar.month)}
            {@const isPeak = peakItem && bar.month === peakItem.month}
            {@const isHovered = hoveredIdx === bar.idx}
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
              <rect
                x={bar.x}
                y={bar.y}
                width={bar.w}
                height={Math.max(2, bar.h)}
                rx={3}
                fill={isPeak ? 'url(#vaultBarPeak)' : 'url(#vaultBarRegular)'}
                opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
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
                  fill="rgba(235, 219, 178, 0.5)"
                  font-size="9"
                  font-family="ui-monospace, monospace"
                >
                  {bar.month}
                </text>
              {/if}
            </g>
          {/each}

          <!-- Trendline Overlay -->
          {#if trendlinePath}
            <path
              d={trendlinePath}
              fill="none"
              stroke="rgba(235, 219, 178, 0.45)"
              stroke-width="1.5"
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
            stroke="#8ec07c"
            stroke-width="1.5"
            stroke-dasharray="4 4"
            pointer-events="none"
          />
          <text
            x={SVG_W - PAD_R - 4}
            y={Math.max(PAD_T + 10, avgY - 6)}
            text-anchor="end"
            fill="#8ec07c"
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
          <div class="mt-2 p-2.5 rounded-lg bg-black/85 border border-white/10 text-xs font-mono flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <span class="font-bold text-foreground">{active.month}</span>
              {#if isPeak}
                <Badge variant="accent">
                  <Trophy class="h-2.5 w-2.5" />
                  <span>PEAK</span>
                </Badge>
              {/if}
              <span class="text-primary font-bold">
                {metricMode === 'ms' ? `${active.metricVal} Hours` : `${formatNumber(active.metricVal)} Plays`}
              </span>
            </div>
            <span class="text-[10px] text-muted-foreground truncate">
              Top Anthem: <strong class="text-foreground/90">{active.topTrack}</strong>
            </span>
          </div>
        {/if}
      </div>
    {:else}
      <div class="h-[240px] flex items-center justify-center text-xs font-mono text-muted-foreground">
        No listening data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
