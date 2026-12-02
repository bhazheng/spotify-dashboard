<script lang="ts">
  import { Clock, Disc3, Layers, PieChart, Sparkles, Tags } from 'lucide-svelte';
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
  import type { DateRangeFilter, TopGenresAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { M3E_CHART_PALETTE } from './m3e-palette';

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

  const GENRE_PALETTE = M3E_CHART_PALETTE;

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

  const metricOptions: M3ButtonGroupOption[] = [
    { value: 'hours', label: 'Hours', icon: Clock as unknown as M3ButtonGroupOption['icon'] },
    { value: 'plays', label: 'Plays', icon: Disc3 as unknown as M3ButtonGroupOption['icon'] }
  ];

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

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="flower" size={42} tone="primary">
        <Tags class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Top Genres &amp; Sound Spectrum
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Genre frequency breakdown, dominant anchors, and listening share.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      {#if dominantGenre}
        <Badge variant="primary" class="hidden md:inline-flex px-3 py-1 text-[11px] capitalize">
          <Sparkles class="h-3 w-3" />
          <span>{dominantGenre.name} ({dominantGenre.percentage}%)</span>
        </Badge>
      {/if}

      <M3ButtonGroup
        options={metricOptions}
        value={metricMode}
        onchange={(val) => (metricMode = val as 'hours' | 'plays')}
        size="sm"
        ariaLabel="Genre metric"
      />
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
          <Skeleton class="h-20 w-full rounded-[20px]" />
          <Skeleton class="h-20 w-full rounded-[20px]" />
          <Skeleton class="h-20 w-full rounded-[20px]" />
        </div>
        <Skeleton class="h-48 w-full rounded-[20px]" />
      </div>
    {:else if genresList.length > 0}
      {#if dominantGenre}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <M3Card variant="tonal-primary" radius="lg" padding="sm" class="space-y-1">
            <span class="type-label-medium text-on-primary-container/80 flex items-center gap-1.5">
              <Sparkles class="h-3.5 w-3.5" />
              <span>Dominant Sound</span>
            </span>
            <p class="type-title-large capitalize text-on-primary-container truncate">
              {dominantGenre.name}
            </p>
            <span class="text-xs tabular-nums text-on-primary-container/80 block">
              {dominantGenre.hours}h • {dominantGenre.percentage}% share
            </span>
          </M3Card>

          <M3Card variant="tonal-secondary" radius="lg" padding="sm" class="space-y-1">
            <span class="type-label-medium text-on-secondary-container/80 flex items-center gap-1.5">
              <Layers class="h-3.5 w-3.5" />
              <span>Genre Breadth</span>
            </span>
            <p class="type-title-large tabular-nums text-on-secondary-container">
              {totalGenresMapped} Styles
            </p>
            <span class="text-xs text-on-secondary-container/80 block">
              Distinct catalog tags
            </span>
          </M3Card>

          <M3Card variant="elevated" radius="lg" padding="sm" class="space-y-2.5 flex flex-col justify-between">
            <div class="flex items-center justify-between text-xs">
              <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
                <PieChart class="h-3.5 w-3.5 text-tertiary" />
                <span>Top 5 Share</span>
              </span>
              <span class="text-tertiary tabular-nums font-bold">
                {topFive.reduce((acc, g) => acc + g.percentage, 0)}%
              </span>
            </div>

            <!-- Proportional M3 Expressive Stacked Pill Bar -->
            <div class="h-3 w-full bg-surface-container-highest rounded-full overflow-hidden flex gap-0.5 p-0.5">
              {#each topFive as g, idx (g.name)}
                <div
                  style:width="{Math.max(4, g.percentage)}%"
                  style:background-color={GENRE_PALETTE[idx % GENRE_PALETTE.length]}
                  class="h-full rounded-full transition-all duration-500"
                  title="{g.name}: {g.percentage}%"
                ></div>
              {/each}
            </div>

            <div class="flex items-center gap-2.5 overflow-x-auto text-[11px] text-on-surface-variant pt-0.5 custom-scrollbar">
              {#each topFive as g, idx (g.name)}
                <span class="flex items-center gap-1.5 shrink-0">
                  <span
                    class="h-2 w-2 rounded-full"
                    style:background-color={GENRE_PALETTE[idx % GENRE_PALETTE.length]}
                  ></span>
                  <span class="capitalize">{g.name}</span>
                </span>
              {/each}
            </div>
          </M3Card>
        </div>
      {/if}

      <!-- SVG Horizontal Distribution Bar Chart -->
      <div class="relative w-full min-w-0 p-3.5 sm:p-5 rounded-[24px] bg-surface-container-low">
        <svg
          viewBox="0 0 960 {Math.max(190, topEight.length * 32 + 28)}"
          class="w-full h-auto select-none"
          role="img"
          aria-label="Top genres volume distribution"
        >
          {#each [0, 0.25, 0.5, 0.75, 1] as ratio (ratio)}
            {@const xPos = 220 + ratio * 645}
            <line
              x1={xPos}
              y1={6}
              x2={xPos}
              y2={topEight.length * 32}
              stroke="var(--md-sys-color-outline-variant)"
              stroke-opacity="0.45"
              stroke-dasharray="3 3"
              stroke-width="1"
            />
            <text
              x={xPos}
              y={topEight.length * 32 + 18}
              text-anchor="middle"
              fill="var(--md-sys-color-outline)"
              font-size="10.5"
              font-family="var(--font-mono)"
            >
              {metricMode === 'hours'
                ? `${(maxBarVal * ratio).toFixed(0)}h`
                : formatNumber(Math.round(maxBarVal * ratio))}
            </text>
          {/each}

          {#each topEight as genre, idx (genre.name)}
            {@const val = metricMode === 'hours' ? genre.hours : genre.plays}
            {@const barW = Math.max(14, (val / maxBarVal) * 645)}
            {@const y = idx * 32 + 6}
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
                x={206}
                y={y + 11}
                text-anchor="end"
                dominant-baseline="middle"
                fill="var(--md-sys-color-on-surface)"
                font-size="12"
                font-weight="500"
                font-family="var(--font-sans)"
              >
                {genre.name.length > 26 ? `${genre.name.slice(0, 25)}...` : genre.name}
              </text>

              <rect
                x={220}
                y={y + 3}
                width={645}
                height={16}
                rx={8}
                fill="var(--md-sys-color-surface-container-high)"
              />
              <rect
                x={220}
                y={y + 3}
                width={barW}
                height={16}
                rx={8}
                fill={color}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.42}
              />
              <text
                x={877}
                y={y + 11}
                dominant-baseline="middle"
                fill="var(--md-sys-color-on-surface-variant)"
                font-size="11"
                font-family="var(--font-mono)"
                font-weight="600"
              >
                {metricMode === 'hours' ? `${genre.hours}h` : formatNumber(genre.plays)}
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && topEight[hoveredIdx]}
          {@const activeGenre = topEight[hoveredIdx]}
          <div class="mt-3 px-4 py-2.5 rounded-full bg-surface-container-high text-xs flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span
                class="w-2.5 h-2.5 rounded-full"
                style:background-color={GENRE_PALETTE[hoveredIdx % GENRE_PALETTE.length]}
              ></span>
              <span class="font-bold text-on-surface capitalize">{activeGenre.name}</span>
              <span class="tabular-nums text-on-surface-variant">({activeGenre.percentage}%)</span>
            </div>
            <span class="tabular-nums text-on-surface-variant text-[11px]">
              {activeGenre.hours} hrs • {formatNumber(activeGenre.plays)} plays
              {#if activeGenre.topArtists.length > 0}
                • Top: {activeGenre.topArtists.slice(0, 3).join(', ')}
              {/if}
            </span>
          </div>
        {/if}
      </div>

      <!-- Genre Pills Cloud -->
      <div class="flex flex-wrap gap-2 pt-1">
        {#each genresList as item, idx (item.name)}
          {@const color = GENRE_PALETTE[idx % GENRE_PALETTE.length]}
          {@const isTopThree = idx < 3}
          <span
            class="transition-colors cursor-default text-xs py-1.5 px-3 rounded-full inline-flex items-center gap-2 font-medium bg-surface-container-high text-on-surface"
          >
            {#if isTopThree}
              <span
                class="text-[10px] tabular-nums font-bold px-1.5 py-0.5 rounded-full text-surface-container-lowest"
                style:background-color={color}
              >
                #{idx + 1}
              </span>
            {:else}
              <span
                class="h-2.5 w-2.5 rounded-full shrink-0"
                style:background-color={color}
              ></span>
            {/if}
            <span class="capitalize">{item.name}</span>
            <span class="text-[10px] tabular-nums font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full">
              {metricMode === 'hours' ? `${item.hours}h` : `${formatNumber(item.plays)}x`} • {item.percentage}%
            </span>
          </span>
        {/each}
      </div>
    {:else}
      <div class="h-36 flex items-center justify-center text-xs text-on-surface-variant">
        No genre spectrum data available for this time range.
      </div>
    {/if}
  </div>
</M3Card>
