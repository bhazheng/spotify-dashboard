<script lang="ts">
  import { ExternalLink, Flame, Loader2, User } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { ApiErrorCard, GlassCard, Tabs } from '$lib/components/ui';
  import type { SpotifyArtist, TimeRange } from '$lib/types';

  const TIME_RANGES: Array<{ id: TimeRange; label: string }> = [
    { id: 'short_term', label: '4 Weeks' },
    { id: 'medium_term', label: '6 Months' },
    { id: 'long_term', label: 'All Time' }
  ];

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300';

  let timeRange = $state<TimeRange>('medium_term');
  let artists = $state<SpotifyArtist[]>([]);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  async function loadArtists() {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      artists = await spotifyApi.getTopArtists(timeRange, 50, authStore.accessToken);
    } catch (err) {
      if (err instanceof ApiError) {
        errorObj = {
          statusCode: err.statusCode,
          error: (err.details.error as string) || 'Top Artists Fetch Failed',
          message: err.message
        };
      } else {
        errorObj = {
          statusCode: 500,
          error: 'Top Artists Fetch Failed',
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
    loadArtists();
  });
</script>

<GlassCard padding="md" class="h-full relative overflow-hidden">
  <div class="pb-3.5 border-b border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-2xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
        <User class="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
          <span>Top Artists</span>
          {#if isLoading}
            <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
          {/if}
        </h3>
        <p class="text-xs font-sans text-on-surface-variant mt-0.5">
          Most listened musical creators and bands
        </p>
      </div>
    </div>

    <Tabs
      items={TIME_RANGES}
      value={timeRange}
      onchange={(v) => (timeRange = v as TimeRange)}
      fullWidthOnMobile={true}
    />
  </div>

  <div class="pt-3.5">
    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error={errorObj.error}
        message={errorObj.message}
        endpoint={`/api/spotify/top-artists?time_range=${timeRange}&limit=50`}
        onRetry={loadArtists}
      />
    {:else}
      <div class="flex items-center justify-between gap-3 px-2.5 pb-2 text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/30">
        <span class="w-5 text-center">#</span>
        <span class="flex-1 min-w-0">Artist &amp; Genre</span>
        <span class="w-16 text-right shrink-0">Popularity</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1.5 space-y-1">
        {#if !isLoading && artists.length === 0}
          <div class="py-12 text-center text-xs font-sans text-on-surface-variant">
            No top artists recorded for this timeframe.
          </div>
        {/if}
        {#each artists as artist, idx (artist.id)}
          {@const coverUrl = artist.images?.[0]?.url || FALLBACK_ART}
          <div class="flex items-center gap-3 py-2 px-2.5 rounded-2xl liquid-glass-row group">
            <div class="w-5 text-center font-mono tabular-nums text-xs text-on-surface-variant group-hover:text-secondary transition-colors shrink-0">
              {idx + 1}
            </div>

            <div class="h-10 w-10 overflow-hidden shrink-0 bg-surface-container-high rounded-full border border-outline-variant/50 shadow-sm">
              <img
                src={coverUrl}
                alt={artist.name}
                class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>

            <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
              <div class="flex flex-col min-w-0">
                <h4 class="font-sans text-xs sm:text-sm font-semibold truncate text-on-surface group-hover:text-secondary transition-colors">
                  {artist.name}
                </h4>
                <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5 capitalize">
                  {artist.genres?.slice(0, 2).join(', ') || 'Artist'}
                </p>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <a
                  href={artist.external_urls?.spotify || '#'}
                  target="_blank"
                  rel="noreferrer"
                  title="View on Spotify"
                  class="text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full hover:bg-surface-container-highest"
                >
                  <ExternalLink class="h-3.5 w-3.5" />
                </a>
                <span class="text-xs font-mono tabular-nums font-bold text-secondary flex items-center gap-1 w-16 justify-end">
                  <Flame class="h-3.5 w-3.5 text-secondary" />
                  {artist.popularity ?? 0}%
                </span>
              </div>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</GlassCard>
