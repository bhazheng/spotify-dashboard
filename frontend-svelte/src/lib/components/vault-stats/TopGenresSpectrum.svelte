<script lang="ts">
  import { Clock, Disc3, Layers, PieChart, Sparkles, Tags } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, TopGenresAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface Props {
    data?: TopGenresAnalytics | null;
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

  const GENRE_PALETTE = [
    '#fabd2f',
    '#8ec07c',
    '#fe8019',
    '#b8bb26',
    '#d3869b',
    '#83a598',
    '#fb4934',
    '#928374'
  ];

  let metricMode = $state<'hours' | 'plays'>('hours');
  let hoveredIdx = $state<number | null>(null);

  let internalData = $state<TopGenresAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let genresList = $derived(effectiveData?.genresList ?? []);
  let dominantGenre = $derived(effectiveData?.dominantGenre ?? null);
  let totalGenresMapped = $derived(effectiveData?.totalGenresMapped ?? 0);
  let topFive = $derived(genresList.slice(0, 5));
  let topEight = $derived(genresList.slice(0, 8));

  let maxBarVal = $derived(
    Math.max(
      1,
      ...topEight.map((g) => (metricMode === 'hours' ? g.hours : g.plays))
    )
  );

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<TopGenresAnalytics>('genres', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load genres';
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
        <Tags class="h-4 w-4 text-accent" />
        <span>Top Genres &amp; Sound Spectrum</span>
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        Categorical frequency breakdown, dominant sound anchors, and volume distribution.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if dominantGenre}
        <Badge variant="primary" class="hidden md:inline-flex px-2.5 py-1 text-[10px] capitalize">
          <Sparkles class="h-3 w-3" />
          <span>Anchor: {dominantGenre.name} ({dominantGenre.percentage}%)</span>
        </Badge>
      {/if}

      <div class="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1 shrink-0">
        <Pill active={metricMode === 'hours'} onclick={() => (metricMode = 'hours')}>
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

  <div class="p-4 sm:p-6 space-y-5">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Genre Spectrum Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/genres"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Skeleton class="h-20 w-full rounded-xl" />
          <Skeleton class="h-20 w-full rounded-xl" />
          <Skeleton class="h-20 w-full rounded-xl" />
        </div>
        <Skeleton class="h-48 w-full rounded-xl" />
      </div>
    {:else if genresList.length > 0}
      {#if dominantGenre}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
            <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
              <Sparkles class="h-3.5 w-3.5 text-primary" />
              Dominant Sound Anchor
            </span>
            <p class="text-sm sm:text-base font-mono font-bold capitalize text-primary truncate">
              {dominantGenre.name}
            </p>
            <span class="text-[10px] font-mono text-muted-foreground">
              {dominantGenre.hours}h • {dominantGenre.percentage}% share
            </span>
          </div>

          <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
            <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
              <Layers class="h-3.5 w-3.5 text-secondary" />
              Genre Breadth
            </span>
            <p class="text-sm sm:text-base font-mono font-bold text-secondary">
              {totalGenresMapped} Distinct Styles
            </p>
            <span class="text-[10px] font-mono text-muted-foreground">
              Catalog sound diversity
            </span>
          </div>

          <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-2 flex flex-col justify-between">
            <div class="flex items-center justify-between text-[10px] font-mono">
              <span class="text-muted-foreground uppercase flex items-center gap-1">
                <PieChart class="h-3 w-3 text-accent" />
                Top 5 Share
              </span>
              <span class="text-accent font-bold">
                {topFive.reduce((acc, g) => acc + g.percentage, 0)}%
              </span>
            </div>

            <!-- Proportional Gruvbox Heat Bar -->
            <div class="h-2.5 w-full bg-white/10 rounded-full overflow-hidden flex shadow-inner">
              {#each topFive as g, idx (g.name)}
                <div
                  style:width="{Math.max(4, g.percentage)}%"
                  style:background-color={GENRE_PALETTE[idx % GENRE_PALETTE.length]}
                  class="h-full transition-all duration-500"
                  title="{g.name}: {g.percentage}%"
                ></div>
              {/each}
            </div>

            <div class="flex items-center gap-2 overflow-x-auto text-[9px] font-mono text-muted-foreground pt-0.5 custom-scrollbar">
              {#each topFive as g, idx (g.name)}
                <span class="flex items-center gap-1 shrink-0">
                  <span
                    class="h-1.5 w-1.5 rounded-full"
                    style:background-color={GENRE_PALETTE[idx % GENRE_PALETTE.length]}
                  ></span>
                  <span class="capitalize">{g.name}</span>
                </span>
              {/each}
            </div>
          </div>
        </div>
      {/if}

      <!-- SVG Horizontal Distribution Bar Chart -->
      <div class="relative w-full min-w-0">
        <svg
          viewBox="0 0 600 {Math.max(160, topEight.length * 28 + 24)}"
          class="w-full h-auto max-h-[240px] select-none"
          role="img"
          aria-label="Top genres volume distribution"
        >
          {#each [0, 0.25, 0.5, 0.75, 1] as ratio (ratio)}
            {@const xPos = 155 + ratio * 370}
            <line
              x1={xPos}
              y1={4}
              x2={xPos}
              y2={topEight.length * 28}
              stroke="rgba(235, 219, 178, 0.06)"
              stroke-width="1"
            />
            <text
              x={xPos}
              y={topEight.length * 28 + 16}
              text-anchor="middle"
              fill="rgba(235, 219, 178, 0.45)"
              font-size="9"
              font-family="ui-monospace, monospace"
            >
              {metricMode === 'hours'
                ? `${(maxBarVal * ratio).toFixed(0)}h`
                : formatNumber(Math.round(maxBarVal * ratio))}
            </text>
          {/each}

          {#each topEight as genre, idx (genre.name)}
            {@const val = metricMode === 'hours' ? genre.hours : genre.plays}
            {@const barW = Math.max(4, (val / maxBarVal) * 370)}
            {@const y = idx * 28 + 4}
            {@const color = GENRE_PALETTE[idx % GENRE_PALETTE.length]}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label="{genre.name}: {metricMode === 'hours' ? `${genre.hours}h` : `${genre.plays} plays`}"
              onmouseenter={() => (hoveredIdx = idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = idx)}
              onblur={() => (hoveredIdx = null)}
            >
              <text
                x={145}
                y={y + 11}
                text-anchor="end"
                dominant-baseline="middle"
                fill="rgba(235, 219, 178, 0.85)"
                font-size="10"
                font-family="ui-monospace, monospace"
              >
                {genre.name.length > 18 ? `${genre.name.slice(0, 17)}...` : genre.name}
              </text>

              <rect
                x={155}
                y={y + 3}
                width={370}
                height={15}
                rx={4}
                fill="rgba(255, 255, 255, 0.04)"
              />
              <rect
                x={155}
                y={y + 3}
                width={barW}
                height={15}
                rx={4}
                fill={color}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.45}
              />
              <text
                x={155 + barW + 6}
                y={y + 11}
                dominant-baseline="middle"
                fill="rgba(235, 219, 178, 0.78)"
                font-size="9"
                font-family="ui-monospace, monospace"
              >
                {metricMode === 'hours' ? `${genre.hours}h` : formatNumber(genre.plays)}
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && topEight[hoveredIdx]}
          {@const activeGenre = topEight[hoveredIdx]}
          <div class="mt-2 px-3 py-2 rounded-lg bg-black/85 border border-white/10 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span
                class="w-2.5 h-2.5 rounded-full"
                style:background-color={GENRE_PALETTE[hoveredIdx % GENRE_PALETTE.length]}
              ></span>
              <span class="font-bold text-primary capitalize">{activeGenre.name}</span>
              <span class="text-muted-foreground">({activeGenre.percentage}%)</span>
            </div>
            <span class="text-foreground">
              {activeGenre.hours} hrs • {formatNumber(activeGenre.plays)} plays
              {#if activeGenre.topArtists.length > 0}
                • Top: {activeGenre.topArtists.slice(0, 3).join(', ')}
              {/if}
            </span>
          </div>
        {/if}
      </div>

      <!-- Genre Pills Cloud -->
      <div class="flex flex-wrap gap-2 pt-2 border-t border-white/5">
        {#each genresList as item, idx (item.name)}
          {@const color = GENRE_PALETTE[idx % GENRE_PALETTE.length]}
          {@const isTopThree = idx < 3}
          {@const darkText = idx !== 2 && idx !== 6}
          <span
            class="font-mono transition-all cursor-default text-xs py-1 px-2.5 rounded-xl inline-flex items-center gap-2 border font-bold {isTopThree
              ? 'shadow-sm'
              : 'opacity-90'}"
            style:background-color={color}
            style:border-color={color}
            style:color={darkText ? '#1d2021' : '#ffffff'}
          >
            {#if isTopThree}
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-black/35 text-white">
                #{idx + 1}
              </span>
            {/if}
            <span class="capitalize">{item.name}</span>
            <span class="text-[9px] font-mono font-bold bg-black/20 px-1.5 py-0.5 rounded-md">
              {metricMode === 'hours' ? `${item.hours}h` : `${formatNumber(item.plays)}x`} • {item.percentage}%
            </span>
          </span>
        {/each}
      </div>
    {:else}
      <div class="h-36 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No genre sound spectrum data available for this time range.
      </div>
    {/if}
  </div>
</GlassCard>
