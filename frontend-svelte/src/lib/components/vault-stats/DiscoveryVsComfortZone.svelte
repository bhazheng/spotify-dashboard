<script lang="ts">
  import { Compass, Disc3, Heart, Sparkles, User } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    Badge,
    M3ButtonGroup,
    M3Card,
    M3Shape,
    Skeleton,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
  import type { DateRangeFilter, DiscoveryAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface Props {
    data?: DiscoveryAnalytics | null;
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

  let targetType = $state<'tracks' | 'artists'>('tracks');
  let hoveredIdx = $state<number | null>(null);

  let internalData = $state<DiscoveryAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let timelineData = $derived(
    !effectiveData
      ? []
      : targetType === 'tracks'
        ? (effectiveData.tracksTimeline ?? [])
        : (effectiveData.artistsTimeline ?? [])
  );

  let totalNewItems = $derived(
    !effectiveData
      ? 0
      : targetType === 'tracks'
        ? (effectiveData.totalNewTracks ?? 0)
        : (effectiveData.totalNewArtists ?? 0)
  );

  let discoveryPct = $derived(
    !effectiveData
      ? 0
      : targetType === 'tracks'
        ? (effectiveData.overallTrackDiscoveryPct ?? 0)
        : (effectiveData.overallArtistDiscoveryPct ?? 0)
  );

  let comfortPct = $derived(Math.max(0, 100 - discoveryPct));

  const targetOptions: M3ButtonGroupOption[] = [
    { value: 'tracks', label: 'By Tracks', icon: Disc3 as unknown as M3ButtonGroupOption['icon'] },
    { value: 'artists', label: 'By Artists', icon: User as unknown as M3ButtonGroupOption['icon'] }
  ];

  const SVG_W = 1040;
  const SVG_H = 250;
  const PAD_L = 48;
  const PAD_R = 18;
  const PAD_T = 18;
  const PAD_B = 34;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  let maxVal = $derived(
    Math.max(
      1,
      ...timelineData.map((d) => Math.max(d.newPlays, d.repeatPlays))
    )
  );

  let points = $derived.by(() => {
    const n = timelineData.length;
    if (n === 0) return [];
    return timelineData.map((d, idx) => {
      const x = n === 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (n - 1)) * PLOT_W;
      const yRepeat = PAD_T + PLOT_H - (d.repeatPlays / maxVal) * PLOT_H;
      const yNew = PAD_T + PLOT_H - (d.newPlays / maxVal) * PLOT_H;
      return { ...d, idx, x, yRepeat, yNew };
    });
  });

  function buildLinePath(pts: Array<{ x: number; y: number }>): string {
    if (pts.length === 0) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }

  function buildAreaPath(pts: Array<{ x: number; y: number }>): string {
    if (pts.length === 0) return '';
    const line = buildLinePath(pts);
    const last = pts[pts.length - 1];
    const first = pts[0];
    const baseY = (PAD_T + PLOT_H).toFixed(1);
    return `${line} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
  }

  let repeatLinePath = $derived(buildLinePath(points.map((p) => ({ x: p.x, y: p.yRepeat }))));
  let repeatAreaPath = $derived(buildAreaPath(points.map((p) => ({ x: p.x, y: p.yRepeat }))));
  let newLinePath = $derived(buildLinePath(points.map((p) => ({ x: p.x, y: p.yNew }))));
  let newAreaPath = $derived(buildAreaPath(points.map((p) => ({ x: p.x, y: p.yNew }))));
  let labelStep = $derived(Math.max(1, Math.ceil(points.length / 9)));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<DiscoveryAnalytics>('discovery', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load discovery data';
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

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="squircle" size={42} tone="secondary">
        <Compass class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Discovery vs. Comfort Zone
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Balance between new {targetType === 'tracks' ? 'songs' : 'artists'} and familiar favorites.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      <M3ButtonGroup
        options={targetOptions}
        value={targetType}
        onchange={(val) => (targetType = val as 'tracks' | 'artists')}
        size="sm"
        ariaLabel="Discovery mode"
      />

      <div class="hidden md:flex items-center gap-2">
        <Badge variant="primary" class="px-3 py-1 text-[11px] tabular-nums">
          <Sparkles class="h-3 w-3" />
          <span>{formatNumber(totalNewItems)} New {targetType === 'tracks' ? 'Tracks' : 'Artists'}</span>
        </Badge>
        <Badge variant="secondary" class="px-3 py-1 text-[11px] tabular-nums">
          <Heart class="h-3 w-3" />
          <span>{comfortPct}% Comfort</span>
        </Badge>
      </div>
    </div>
  </div>

  <div class="p-4 sm:p-6 space-y-5">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Discovery Timeline Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/discovery"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="space-y-3">
        <Skeleton class="h-14 w-full rounded-[20px]" />
        <Skeleton class="h-[240px] w-full rounded-[20px]" />
      </div>
    {:else if points.length > 0}
      <!-- Discovery Ratio Expressive Pill Progress Bar -->
      <M3Card variant="elevated" radius="lg" padding="sm" class="space-y-2.5">
        <div class="flex items-center justify-between text-xs font-semibold">
          <span class="flex items-center gap-1.5" style:color="var(--chart-1)">
            <Sparkles class="h-3.5 w-3.5" />
            <span>Discovery:</span>
            <span class="tabular-nums">{discoveryPct}%</span>
          </span>
          <span class="flex items-center gap-1.5" style:color="var(--chart-2)">
            <Heart class="h-3.5 w-3.5" />
            <span>Comfort Zone:</span>
            <span class="tabular-nums">{comfortPct}%</span>
          </span>
        </div>
        <div class="h-3.5 w-full bg-surface-container-highest rounded-full overflow-hidden flex gap-1 p-0.5">
          <div
            class="h-full rounded-full transition-all duration-500"
            style:background-color="var(--chart-1)"
            style:width="{Math.min(100, Math.max(0, discoveryPct))}%"
          ></div>
          <div
            class="h-full rounded-full transition-all duration-500"
            style:background-color="var(--chart-2)"
            style:width="{Math.min(100, Math.max(0, comfortPct))}%"
          ></div>
        </div>
      </M3Card>

      <!-- Monthly New vs Repeat SVG Area Chart -->
      <div class="relative w-full min-w-0 p-3.5 sm:p-5 rounded-[24px] bg-surface-container-low">
        <svg
          viewBox="0 0 {SVG_W} {SVG_H}"
          class="w-full h-auto select-none"
          role="img"
          aria-label="Monthly discovery versus comfort zone timeline"
        >
          <defs>
            <linearGradient id="vaultGradComfort" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stop-color="var(--chart-2)" stop-opacity="0.4" />
              <stop offset="95%" stop-color="var(--chart-2)" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="vaultGradDiscovery" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stop-color="var(--chart-1)" stop-opacity="0.45" />
              <stop offset="95%" stop-color="var(--chart-1)" stop-opacity="0" />
            </linearGradient>
          </defs>

          {#each [0, 0.25, 0.5, 0.75, 1] as ratio (ratio)}
            {@const yPos = PAD_T + PLOT_H - ratio * PLOT_H}
            <line
              x1={PAD_L}
              y1={yPos}
              x2={SVG_W - PAD_R}
              y2={yPos}
              stroke="var(--md-sys-color-outline-variant)"
              stroke-opacity="0.45"
              stroke-dasharray="3 3"
              stroke-width="1"
            />
            <text
              x={PAD_L - 8}
              y={yPos}
              text-anchor="end"
              dominant-baseline="middle"
              fill="var(--md-sys-color-outline)"
              font-size="9"
              font-family="var(--font-mono)"
            >
              {formatNumber(Math.round(maxVal * ratio))}
            </text>
          {/each}

          {#if repeatAreaPath}
            <path d={repeatAreaPath} fill="url(#vaultGradComfort)" />
            <path d={repeatLinePath} fill="none" stroke="var(--chart-2)" stroke-width="2" stroke-linejoin="round" />
          {/if}

          {#if newAreaPath}
            <path d={newAreaPath} fill="url(#vaultGradDiscovery)" />
            <path d={newLinePath} fill="none" stroke="var(--chart-1)" stroke-width="2" stroke-linejoin="round" />
          {/if}

          {#each points as pt (pt.month)}
            {@const isHovered = hoveredIdx === pt.idx}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label="{pt.month}: {pt.newPlays} new, {pt.repeatPlays} repeat"
              onmouseenter={() => (hoveredIdx = pt.idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = pt.idx)}
              onblur={() => (hoveredIdx = null)}
            >
              {#if isHovered}
                <line
                  x1={pt.x}
                  y1={PAD_T}
                  x2={pt.x}
                  y2={PAD_T + PLOT_H}
                  stroke="var(--md-sys-color-outline)"
                  stroke-opacity="0.45"
                  stroke-dasharray="2 2"
                />
              {/if}
              <circle
                cx={pt.x}
                cy={pt.yRepeat}
                r={isHovered ? 4.5 : 2.5}
                fill="var(--chart-2)"
                stroke="var(--md-sys-color-surface-container)"
                stroke-width="1.2"
              />
              <circle
                cx={pt.x}
                cy={pt.yNew}
                r={isHovered ? 4.5 : 2.5}
                fill="var(--chart-1)"
                stroke="var(--md-sys-color-surface-container)"
                stroke-width="1.2"
              />
              <rect
                x={pt.x - 8}
                y={PAD_T}
                width={16}
                height={PLOT_H}
                fill="transparent"
              />
              {#if pt.idx % labelStep === 0}
                <text
                  x={pt.x}
                  y={SVG_H - 10}
                  text-anchor="middle"
                  fill="var(--md-sys-color-outline)"
                  font-size="9"
                  font-family="var(--font-mono)"
                >
                  {pt.month}
                </text>
              {/if}
            </g>
          {/each}
        </svg>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant/25 text-xs">
          <div class="flex items-center gap-4">
            <span class="flex items-center gap-1.5 font-medium" style:color="var(--chart-2)">
              <span class="w-2.5 h-2.5 rounded-full" style:background-color="var(--chart-2)"></span>
              <span>Comfort Zone (Repeat {targetType === 'tracks' ? 'Tracks' : 'Artists'})</span>
            </span>
            <span class="flex items-center gap-1.5 font-medium" style:color="var(--chart-1)">
              <span class="w-2.5 h-2.5 rounded-full" style:background-color="var(--chart-1)"></span>
              <span>Discovery (New {targetType === 'tracks' ? 'Tracks' : 'Artists'})</span>
            </span>
          </div>

          {#if hoveredIdx !== null && points[hoveredIdx]}
            {@const p = points[hoveredIdx]}
            <span class="px-3 py-1 rounded-full bg-surface-container-high tabular-nums text-[11px] text-on-surface font-semibold">
              {p.month}: {formatNumber(p.newPlays)} new • {formatNumber(p.repeatPlays)} repeat ({p.discoveryRate}% discovery)
            </span>
          {/if}
        </div>
      </div>
    {:else}
      <div class="h-[220px] flex items-center justify-center text-xs text-on-surface-variant">
        No discovery data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
