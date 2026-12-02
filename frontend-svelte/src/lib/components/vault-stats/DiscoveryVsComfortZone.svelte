<script lang="ts">
  import { Compass, Disc3, Heart, Sparkles, User } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Pill, Skeleton } from '$lib/components/ui';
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

  const SVG_W = 760;
  const SVG_H = 240;
  const PAD_L = 42;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 32;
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

<GlassCard
  padding="none"
  class="overflow-hidden h-full rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#364379] text-[#dde1ff] shrink-0">
        <Compass class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Discovery vs. Comfort Zone
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Explore your ratio of brand new {targetType === 'tracks' ? 'songs' : 'artists'} vs familiar comfort rotations.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <div class="flex items-center gap-1 bg-[#0c0f0d] border border-[#404942]/40 rounded-full p-1 shrink-0">
        <Pill
          active={targetType === 'tracks'}
          class="rounded-full {targetType === 'tracks'
            ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
            : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
          onclick={() => (targetType = 'tracks')}
        >
          <Disc3 class="h-3 w-3" />
          <span>By Tracks</span>
        </Pill>
        <Pill
          active={targetType === 'artists'}
          class="rounded-full {targetType === 'artists'
            ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
            : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
          onclick={() => (targetType = 'artists')}
        >
          <User class="h-3 w-3" />
          <span>By Artists</span>
        </Pill>
      </div>

      <div class="hidden md:flex items-center gap-2">
        <Badge
          variant="primary"
          class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30 px-3 py-1 text-[11px] font-semibold"
        >
          <Sparkles class="h-3 w-3" />
          <span>{formatNumber(totalNewItems)} New {targetType === 'tracks' ? 'Tracks' : 'Artists'}</span>
        </Badge>
        <Badge
          variant="secondary"
          class="rounded-full bg-[#364379] text-[#dde1ff] border-[#b7c4ff]/30 px-3 py-1 text-[11px] font-semibold"
        >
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
      <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-2.5">
        <div class="flex items-center justify-between text-xs font-semibold">
          <span class="text-[#6de09f] flex items-center gap-1.5">
            <Sparkles class="h-3.5 w-3.5" />
            <span>Discovery:</span>
            <span class="font-mono tabular-nums">{discoveryPct}%</span>
          </span>
          <span class="text-[#b7c4ff] flex items-center gap-1.5">
            <Heart class="h-3.5 w-3.5" />
            <span>Comfort Zone:</span>
            <span class="font-mono tabular-nums">{comfortPct}%</span>
          </span>
        </div>
        <div class="h-3.5 w-full bg-[#0c0f0d] rounded-full overflow-hidden flex gap-1 p-0.5">
          <div
            class="h-full bg-[#6de09f] rounded-full transition-all duration-500"
            style:width="{Math.min(100, Math.max(0, discoveryPct))}%"
          ></div>
          <div
            class="h-full bg-[#b7c4ff] rounded-full transition-all duration-500"
            style:width="{Math.min(100, Math.max(0, comfortPct))}%"
          ></div>
        </div>
      </div>

      <!-- Monthly New vs Repeat SVG Area Chart -->
      <div class="relative w-full min-w-0 p-3 sm:p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/35">
        <svg
          viewBox="0 0 {SVG_W} {SVG_H}"
          class="w-full h-[240px] select-none"
          role="img"
          aria-label="Monthly discovery versus comfort zone timeline"
        >
          <defs>
            <linearGradient id="vaultGradComfort" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stop-color="#b7c4ff" stop-opacity="0.4" />
              <stop offset="95%" stop-color="#b7c4ff" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="vaultGradDiscovery" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stop-color="#6de09f" stop-opacity="0.45" />
              <stop offset="95%" stop-color="#6de09f" stop-opacity="0" />
            </linearGradient>
          </defs>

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
              {formatNumber(Math.round(maxVal * ratio))}
            </text>
          {/each}

          {#if repeatAreaPath}
            <path d={repeatAreaPath} fill="url(#vaultGradComfort)" />
            <path d={repeatLinePath} fill="none" stroke="#b7c4ff" stroke-width="2" stroke-linejoin="round" />
          {/if}

          {#if newAreaPath}
            <path d={newAreaPath} fill="url(#vaultGradDiscovery)" />
            <path d={newLinePath} fill="none" stroke="#6de09f" stroke-width="2" stroke-linejoin="round" />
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
                  stroke="#8a938b"
                  stroke-opacity="0.4"
                  stroke-dasharray="2 2"
                />
              {/if}
              <circle
                cx={pt.x}
                cy={pt.yRepeat}
                r={isHovered ? 4.5 : 2.5}
                fill="#b7c4ff"
                stroke="#191d1a"
                stroke-width="1.2"
              />
              <circle
                cx={pt.x}
                cy={pt.yNew}
                r={isHovered ? 4.5 : 2.5}
                fill="#6de09f"
                stroke="#191d1a"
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
                  fill="#8a938b"
                  font-size="9"
                  font-family="ui-monospace, monospace"
                >
                  {pt.month}
                </text>
              {/if}
            </g>
          {/each}
        </svg>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#404942]/35 text-xs">
          <div class="flex items-center gap-4">
            <span class="flex items-center gap-1.5 text-[#b7c4ff] font-medium">
              <span class="w-2.5 h-2.5 rounded-full bg-[#b7c4ff]"></span>
              Comfort Zone (Repeat {targetType === 'tracks' ? 'Tracks' : 'Artists'})
            </span>
            <span class="flex items-center gap-1.5 text-[#6de09f] font-medium">
              <span class="w-2.5 h-2.5 rounded-full bg-[#6de09f]"></span>
              Discovery (New {targetType === 'tracks' ? 'Tracks' : 'Artists'})
            </span>
          </div>

          {#if hoveredIdx !== null && points[hoveredIdx]}
            {@const p = points[hoveredIdx]}
            <span class="px-3 py-1 rounded-full bg-[#272c28] border border-[#404942]/50 font-mono tabular-nums text-[11px] text-[#e2e3df] font-semibold">
              {p.month}: {formatNumber(p.newPlays)} new • {formatNumber(p.repeatPlays)} repeat ({p.discoveryRate}% discovery)
            </span>
          {/if}
        </div>
      </div>
    {:else}
      <div class="h-[220px] flex items-center justify-center text-xs text-[#8a938b]">
        No discovery data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
