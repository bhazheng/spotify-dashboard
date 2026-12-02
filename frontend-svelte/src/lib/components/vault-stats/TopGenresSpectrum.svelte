<script lang="ts">
  import { Clock, Disc3, Layers, PieChart, Sparkles, Tags } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Pill, Skeleton } from '$lib/components/ui';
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

<GlassCard
  padding="none"
  class="overflow-hidden h-full rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#00522f] text-[#8afdb9] shrink-0">
        <Tags class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Top Genres &amp; Sound Spectrum
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Categorical frequency breakdown, dominant sound anchors, and volume distribution.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if dominantGenre}
        <Badge
          variant="primary"
          class="hidden md:inline-flex rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30 px-3 py-1 text-[11px] font-semibold capitalize"
        >
          <Sparkles class="h-3 w-3" />
          <span>Anchor: {dominantGenre.name} ({dominantGenre.percentage}%)</span>
        </Badge>
      {/if}

      <div class="flex items-center gap-1 bg-[#0c0f0d] border border-[#404942]/40 rounded-full p-1 shrink-0">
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
          <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-1">
            <span class="text-[11px] font-medium text-[#c0c9c0] flex items-center gap-1.5">
              <Sparkles class="h-3.5 w-3.5 text-[#6de09f]" />
              Dominant Sound Anchor
            </span>
            <p class="text-base sm:text-lg font-bold tracking-tight capitalize text-[#6de09f] truncate">
              {dominantGenre.name}
            </p>
            <span class="text-[11px] font-mono tabular-nums text-[#8a938b]">
              {dominantGenre.hours}h • {dominantGenre.percentage}% share
            </span>
          </div>

          <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-1">
            <span class="text-[11px] font-medium text-[#c0c9c0] flex items-center gap-1.5">
              <Layers class="h-3.5 w-3.5 text-[#b7c4ff]" />
              Genre Breadth
            </span>
            <p class="text-base sm:text-lg font-bold tracking-tight tabular-nums text-[#b7c4ff]">
              {totalGenresMapped} Distinct Styles
            </p>
            <span class="text-[11px] text-[#8a938b]">
              Catalog sound diversity
            </span>
          </div>

          <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-2.5 flex flex-col justify-between">
            <div class="flex items-center justify-between text-[11px]">
              <span class="text-[#c0c9c0] font-medium flex items-center gap-1.5">
                <PieChart class="h-3.5 w-3.5 text-[#ffb599]" />
                Top 5 Share
              </span>
              <span class="text-[#ffb599] font-mono tabular-nums font-bold">
                {topFive.reduce((acc, g) => acc + g.percentage, 0)}%
              </span>
            </div>

            <!-- Proportional M3 Expressive Stacked Pill Bar -->
            <div class="h-3 w-full bg-[#0c0f0d] rounded-full overflow-hidden flex gap-0.5 p-0.5">
              {#each topFive as g, idx (g.name)}
                <div
                  style:width="{Math.max(4, g.percentage)}%"
                  style:background-color={GENRE_PALETTE[idx % GENRE_PALETTE.length]}
                  class="h-full rounded-full transition-all duration-500"
                  title="{g.name}: {g.percentage}%"
                ></div>
              {/each}
            </div>

            <div class="flex items-center gap-2.5 overflow-x-auto text-[10px] text-[#c0c9c0] pt-0.5 custom-scrollbar">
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
          </div>
        </div>
      {/if}

      <!-- SVG Horizontal Distribution Bar Chart -->
      <div class="relative w-full min-w-0 p-3 sm:p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/35">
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
              stroke="#404942"
              stroke-opacity="0.4"
              stroke-dasharray="3 3"
              stroke-width="1"
            />
            <text
              x={xPos}
              y={topEight.length * 28 + 16}
              text-anchor="middle"
              fill="#8a938b"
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
            {@const barW = Math.max(12, (val / maxBarVal) * 370)}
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
                fill="#e2e3df"
                font-size="10.5"
                font-weight="500"
              >
                {genre.name.length > 18 ? `${genre.name.slice(0, 17)}...` : genre.name}
              </text>

              <rect
                x={155}
                y={y + 3}
                width={370}
                height={15}
                rx={7.5}
                fill="#272c28"
              />
              <rect
                x={155}
                y={y + 3}
                width={barW}
                height={15}
                rx={7.5}
                fill={color}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.45}
              />
              <text
                x={155 + barW + 8}
                y={y + 11}
                dominant-baseline="middle"
                fill="#c0c9c0"
                font-size="9.5"
                font-family="ui-monospace, monospace"
              >
                {metricMode === 'hours' ? `${genre.hours}h` : formatNumber(genre.plays)}
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && topEight[hoveredIdx]}
          {@const activeGenre = topEight[hoveredIdx]}
          <div class="mt-3 px-3.5 py-2.5 rounded-[20px] bg-[#272c28] border border-[#404942]/50 text-xs flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span
                class="w-2.5 h-2.5 rounded-full"
                style:background-color={GENRE_PALETTE[hoveredIdx % GENRE_PALETTE.length]}
              ></span>
              <span class="font-bold text-[#e2e3df] capitalize">{activeGenre.name}</span>
              <span class="font-mono tabular-nums text-[#8a938b]">({activeGenre.percentage}%)</span>
            </div>
            <span class="font-mono tabular-nums text-[#c0c9c0] text-[11px]">
              {activeGenre.hours} hrs • {formatNumber(activeGenre.plays)} plays
              {#if activeGenre.topArtists.length > 0}
                • Top: {activeGenre.topArtists.slice(0, 3).join(', ')}
              {/if}
            </span>
          </div>
        {/if}
      </div>

      <!-- Genre Pills Cloud -->
      <div class="flex flex-wrap gap-2 pt-3 border-t border-[#404942]/35">
        {#each genresList as item, idx (item.name)}
          {@const color = GENRE_PALETTE[idx % GENRE_PALETTE.length]}
          {@const isTopThree = idx < 3}
          <span
            class="transition-all cursor-default text-xs py-1.5 px-3 rounded-full inline-flex items-center gap-2 font-semibold {isTopThree
              ? ''
              : 'opacity-90'}"
            style:background-color={color}
            style:color="#111412"
          >
            {#if isTopThree}
              <span class="text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-full bg-[#111412]/80 text-[#e2e3df]">
                #{idx + 1}
              </span>
            {/if}
            <span class="capitalize">{item.name}</span>
            <span class="text-[10px] font-mono tabular-nums font-bold bg-[#111412]/15 px-2 py-0.5 rounded-full text-[#111412]">
              {metricMode === 'hours' ? `${item.hours}h` : `${formatNumber(item.plays)}x`} • {item.percentage}%
            </span>
          </span>
        {/each}
      </div>
    {:else}
      <div class="h-36 flex items-center justify-center text-xs text-[#8a938b]">
        No genre sound spectrum data available for this time range.
      </div>
    {/if}
  </div>
</GlassCard>
