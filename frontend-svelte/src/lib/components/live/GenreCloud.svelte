<script lang="ts">
  import { untrack } from 'svelte';
  import { Layers, PieChart, Sparkles, Tags } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import {
    ApiErrorCard,
    Badge,
    M3ButtonGroup,
    M3Card,
    M3LoadingIndicator,
    M3Shape,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
  import type { LiveGenresResponse, TimeRange } from '$lib/types';

  const TIME_RANGES: M3ButtonGroupOption[] = [
    { value: 'short_term', label: '4 Weeks' },
    { value: 'medium_term', label: '6 Months' },
    { value: 'long_term', label: 'All Time' }
  ];

  const CHART_VARS = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ];

  let timeRange = $state<TimeRange>('medium_term');
  let genresResult = $state<LiveGenresResponse | null>(null);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  async function loadGenres(range: TimeRange) {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      genresResult = await spotifyApi.getGenres(range, authStore.accessToken);
    } catch (err) {
      if (err instanceof ApiError) {
        errorObj = {
          statusCode: err.statusCode,
          error: (err.details.error as string) || 'Genre Computation Failed',
          message: err.message
        };
      } else {
        errorObj = {
          statusCode: 500,
          error: 'Genre Computation Failed',
          message: err instanceof Error ? err.message : 'Unknown error'
        };
      }
    } finally {
      isLoading = false;
    }
  }

  $effect(() => {
    const activeRange = timeRange;
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadGenres(activeRange);
    });
  });

  let genres = $derived(genresResult?.genres || []);
  let totalGenreCount = $derived(genresResult?.totalGenres || 0);
  let dominantGenre = $derived(genres[0] || null);
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="overflow-hidden space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="flower" size={44} tone="primary">
        <Tags class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Sound Palette &amp; Genre Spectrum
        </h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          Micro-genres distilled from your top artist rotation
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      {#if dominantGenre}
        <Badge variant="primary" class="hidden md:inline-flex capitalize px-3 py-1">
          <Sparkles class="h-3 w-3" />
          Dominant: {dominantGenre.name}
        </Badge>
      {/if}
      <M3ButtonGroup
        options={TIME_RANGES}
        value={timeRange}
        onchange={(v) => (timeRange = v as TimeRange)}
        size="sm"
        variant="tonal"
        ariaLabel="Genre spectrum time range"
      />
    </div>
  </div>

  {#if errorObj}
    <ApiErrorCard
      statusCode={errorObj.statusCode}
      error={errorObj.error}
      message={errorObj.message}
      endpoint={`/api/spotify/genres?time_range=${timeRange}`}
      onRetry={() => loadGenres(timeRange)}
    />
  {:else if isLoading}
    <div class="py-12 flex items-center justify-center">
      <M3LoadingIndicator size="md" label="Distilling micro-genres..." />
    </div>
  {:else}
    <div class="space-y-6">
      <!-- Primary Spectrum Stacked Bar -->
      <div class="space-y-2.5">
        <div class="flex items-center justify-between text-xs text-on-surface-variant">
          <span class="flex items-center gap-1.5 type-label-large text-on-surface">
            <Layers class="h-3.5 w-3.5 text-primary" /> Primary Spectrum Distribution
          </span>
          <span class="type-label-medium">
            <span class="font-mono tabular-nums font-semibold text-on-surface">{totalGenreCount}</span> unique micro-genres
          </span>
        </div>

        <div class="h-4 w-full rounded-full overflow-hidden bg-surface-container-lowest flex p-1 gap-1">
          {#each genres.slice(0, 6) as genre, idx (genre.name)}
            {@const chartColor = CHART_VARS[idx % CHART_VARS.length]}
            <div
              class="h-full rounded-full transition-all duration-500 ease-[var(--md-sys-motion-emphasized)]"
              style:width="{Math.max(5, genre.pct)}%"
              style:background-color={chartColor}
              title="{genre.name}: {genre.pct}%"
            ></div>
          {/each}
        </div>
      </div>

      <!-- Dynamic Micro-Genre Pill Cloud -->
      <div class="space-y-3">
        <span class="type-label-medium text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
          <PieChart class="h-3.5 w-3.5 text-tertiary" /> Active Sub-genres &amp; Tags
        </span>

        <div class="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto custom-scrollbar p-1">
          {#each genres as genre, idx (genre.name)}
            {@const chartColor = CHART_VARS[idx % CHART_VARS.length]}
            <span
              class="inline-flex items-center text-xs font-sans capitalize px-3.5 py-1.5 rounded-full hover:rounded-[12px] font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105 cursor-default"
              style:background-color={`color-mix(in srgb, ${chartColor} 18%, var(--md-sys-color-surface-container-high))`}
              style:color={chartColor}
            >
              <span>{genre.name}</span>
              <span class="ml-1.5 font-mono tabular-nums opacity-80 text-[11px]">{genre.count}</span>
            </span>
          {/each}

          {#if genres.length === 0}
            <div class="w-full py-8 text-center type-body-medium text-on-surface-variant">
              No genre tags recorded in this time range.
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</M3Card>
