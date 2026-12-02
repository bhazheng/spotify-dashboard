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

<GlassCard padding="sm" class="h-full relative overflow-hidden">
  <div class="pb-2.5 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-secondary">
        <User class="h-4 w-4" />
        <span>Top Artists</span>
        {#if isLoading}
          <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
        {/if}
      </h3>
      <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
        Most listened musical creators and bands
      </p>
    </div>

    <Tabs
      items={TIME_RANGES}
      value={timeRange}
      onchange={(v) => (timeRange = v as TimeRange)}
      fullWidthOnMobile={true}
    />
  </div>

  <div class="pt-3">
    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error={errorObj.error}
        message={errorObj.message}
        endpoint={`/api/spotify/top-artists?time_range=${timeRange}&limit=50`}
        onRetry={loadArtists}
      />
    {:else}
      <div class="flex items-center justify-between gap-2 sm:gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
        <span class="w-4 text-center">#</span>
        <span class="flex-1 min-w-0">Artist &amp; Genre</span>
        <span class="w-16 text-right shrink-0">Popularity</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
        {#if !isLoading && artists.length === 0}
          <div class="py-12 text-center text-xs font-mono text-muted-foreground">
            No top artists recorded for this timeframe.
          </div>
        {/if}
        {#each artists as artist, idx (artist.id)}
          {@const coverUrl = artist.images?.[0]?.url || FALLBACK_ART}
          <div class="flex items-center gap-2 sm:gap-3 py-2 px-2 rounded-xl liquid-glass-row group">
            <div class="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-secondary transition-colors shrink-0">
              {idx + 1}
            </div>

            <div class="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 rounded-full border border-white/10 shadow-sm">
              <img
                src={coverUrl}
                alt={artist.name}
                class="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
              />
            </div>

            <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
              <div class="flex flex-col min-w-0">
                <h4 class="font-mono text-xs sm:text-sm font-medium truncate text-foreground group-hover:text-secondary transition-colors">
                  {artist.name}
                </h4>
                <p class="text-[10px] text-muted-foreground truncate font-mono mt-0.5 capitalize">
                  {artist.genres?.slice(0, 2).join(', ') || 'Artist'}
                </p>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <a
                  href={artist.external_urls?.spotify || '#'}
                  target="_blank"
                  rel="noreferrer"
                  title="View on Spotify"
                  class="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                >
                  <ExternalLink class="h-3.5 w-3.5" />
                </a>
                <span class="text-[10px] sm:text-xs font-mono font-bold text-secondary flex items-center gap-1 w-16 justify-end">
                  <Flame class="h-3 w-3 text-secondary" />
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
