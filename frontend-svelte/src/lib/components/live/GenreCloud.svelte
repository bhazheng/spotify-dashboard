<script lang="ts">
  import { Layers, Loader2, PieChart, Sparkles, Tags } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { ApiErrorCard, Badge, GlassCard, Tabs } from '$lib/components/ui';
  import type { LiveGenresResponse, TimeRange } from '$lib/types';

  const TIME_RANGES: Array<{ id: TimeRange; label: string }> = [
    { id: 'short_term', label: '4 Weeks' },
    { id: 'medium_term', label: '6 Months' },
    { id: 'long_term', label: 'All Time' }
  ];

  const PALETTE_COLORS = [
    { badge: 'bg-[#6de09f] text-[#00391f] border-[#6de09f]', bar: 'bg-[#6de09f]' },
    { badge: 'bg-[#b7c4ff] text-[#1f2c61] border-[#b7c4ff]', bar: 'bg-[#b7c4ff]' },
    { badge: 'bg-[#ffb599] text-[#5b1c00] border-[#ffb599]', bar: 'bg-[#ffb599]' },
    { badge: 'bg-[#ffd97d] text-[#281b00] border-[#ffd97d]', bar: 'bg-[#ffd97d]' },
    { badge: 'bg-[#f2a2e8] text-[#3d0e39] border-[#f2a2e8]', bar: 'bg-[#f2a2e8]' },
    { badge: 'bg-[#7ad4f0] text-[#002c39] border-[#7ad4f0]', bar: 'bg-[#7ad4f0]' }
  ];

  let timeRange = $state<TimeRange>('medium_term');
  let genresResult = $state<LiveGenresResponse | null>(null);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  async function loadGenres() {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      genresResult = await spotifyApi.getGenres(timeRange, authStore.accessToken);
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
    void timeRange;
    void authStore.authenticated;
    loadGenres();
  });

  let genres = $derived(genresResult?.genres || []);
  let totalGenreCount = $derived(genresResult?.totalGenres || 0);
  let dominantGenre = $derived(genres[0] || null);
</script>

<GlassCard padding="lg" class="overflow-hidden">
  <div class="pb-4 border-b border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
        <Tags class="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
          <span>Sound Palette &amp; Genre Spectrum</span>
          {#if isLoading}
            <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
          {/if}
        </h3>
        <p class="text-xs font-sans text-on-surface-variant mt-0.5">
          Micro-genres computed by server from your top artists rotation.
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
      <Tabs
        items={TIME_RANGES}
        value={timeRange}
        onchange={(v) => (timeRange = v as TimeRange)}
      />
    </div>
  </div>

  <div class="pt-6 space-y-6">
    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error={errorObj.error}
        message={errorObj.message}
        endpoint={`/api/spotify/genres?time_range=${timeRange}`}
        onRetry={loadGenres}
      />
    {:else}
      <!-- Primary Spectrum Stacked Bar -->
      <div class="space-y-2.5">
        <div class="flex items-center justify-between text-xs font-sans text-on-surface-variant">
          <span class="flex items-center gap-1.5 font-bold uppercase tracking-wider text-on-surface">
            <Layers class="h-3.5 w-3.5 text-primary" /> Primary Spectrum Distribution
          </span>
          <span class="font-mono tabular-nums">{totalGenreCount} Unique Micro-genres</span>
        </div>

        <div class="h-3.5 w-full rounded-full overflow-hidden bg-surface-container-lowest border border-outline-variant/40 flex p-0.5 gap-1">
          {#each genres.slice(0, 6) as genre, idx (genre.name)}
            {@const color = PALETTE_COLORS[idx % PALETTE_COLORS.length]}
            <div
              class="h-full rounded-full transition-all duration-500 ease-[var(--md-sys-motion-emphasized)] {color.bar}"
              style:width="{Math.max(5, genre.pct)}%"
              title="{genre.name}: {genre.pct}%"
            ></div>
          {/each}
        </div>
      </div>

      <!-- Dynamic Micro-Genre Pill Cloud -->
      <div class="space-y-3">
        <span class="text-xs font-sans font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
          <PieChart class="h-3.5 w-3.5 text-tertiary" /> Active Sub-genres &amp; Tags
        </span>

        <div class="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto custom-scrollbar p-1">
          {#each genres as genre, idx (genre.name)}
            {@const color = PALETTE_COLORS[idx % PALETTE_COLORS.length]}
            <span
              class="inline-flex items-center text-[11px] font-sans capitalize px-3 py-1.5 rounded-full hover:rounded-[12px] border font-bold shadow-sm transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105 cursor-default {color.badge}"
            >
              <span>{genre.name}</span>
              <span class="ml-1.5 font-mono tabular-nums opacity-80 text-[10px] font-semibold">{genre.count}</span>
            </span>
          {/each}

          {#if !isLoading && genres.length === 0}
            <div class="w-full py-8 text-center text-xs font-sans text-on-surface-variant">
              No genre tags recorded in this time range.
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</GlassCard>
