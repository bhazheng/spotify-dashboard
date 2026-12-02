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
    { badge: 'bg-[#fabd2f] text-[#282828] border-[#fabd2f]', bar: 'bg-[#fabd2f]' },
    { badge: 'bg-[#8ec07c] text-[#282828] border-[#8ec07c]', bar: 'bg-[#8ec07c]' },
    { badge: 'bg-[#fe8019] text-[#282828] border-[#fe8019]', bar: 'bg-[#fe8019]' },
    { badge: 'bg-[#b8bb26] text-[#282828] border-[#b8bb26]', bar: 'bg-[#b8bb26]' },
    { badge: 'bg-[#d3869b] text-[#282828] border-[#d3869b]', bar: 'bg-[#d3869b]' },
    { badge: 'bg-[#83a598] text-[#282828] border-[#83a598]', bar: 'bg-[#83a598]' },
    { badge: 'bg-[#fb4934] text-white border-[#fb4934]', bar: 'bg-[#fb4934]' }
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

<GlassCard padding="lg" class="border border-white/10 shadow-xl overflow-hidden">
  <div class="pb-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-foreground">
        <Tags class="h-4 w-4 text-primary" />
        <span>Sound Palette &amp; Genre Spectrum</span>
        {#if isLoading}
          <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
        {/if}
      </h3>
      <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
        Micro-genres computed by server from your top artists rotation.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if dominantGenre}
        <Badge variant="primary" class="hidden md:inline-flex capitalize px-2 py-0.5">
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
      <div class="space-y-2">
        <div class="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <span class="flex items-center gap-1.5 font-bold uppercase tracking-wider text-foreground">
            <Layers class="h-3.5 w-3.5 text-primary" /> Primary Spectrum Distribution
          </span>
          <span>{totalGenreCount} Unique Micro-genres</span>
        </div>

        <div class="h-3 w-full rounded-full overflow-hidden bg-black/40 border border-white/10 flex p-0.5 gap-0.5">
          {#each genres.slice(0, 7) as genre, idx (genre.name)}
            {@const color = PALETTE_COLORS[idx % PALETTE_COLORS.length]}
            <div
              class="h-full rounded-sm transition-all duration-500 {color.bar}"
              style:width="{Math.max(5, genre.pct)}%"
              title="{genre.name}: {genre.pct}%"
            ></div>
          {/each}
        </div>
      </div>

      <!-- Dynamic Micro-Genre Pill Cloud -->
      <div class="space-y-3">
        <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
          <PieChart class="h-3 w-3 text-accent" /> Active Sub-genres &amp; Tags
        </span>

        <div class="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto custom-scrollbar p-1">
          {#each genres as genre, idx (genre.name)}
            {@const color = PALETTE_COLORS[idx % PALETTE_COLORS.length]}
            <span
              class="inline-flex items-center text-[10px] font-mono capitalize px-2.5 py-1 rounded-lg border font-bold shadow-sm transition-transform hover:scale-105 cursor-default {color.badge}"
            >
              <span>{genre.name}</span>
              <span class="ml-1.5 opacity-75 text-[8px] font-normal">{genre.count}</span>
            </span>
          {/each}

          {#if !isLoading && genres.length === 0}
            <div class="w-full py-8 text-center text-xs font-mono text-muted-foreground">
              No genre tags recorded in this time range.
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</GlassCard>
