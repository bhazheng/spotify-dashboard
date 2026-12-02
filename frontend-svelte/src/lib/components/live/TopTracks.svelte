<script lang="ts">
  import { Disc3, ExternalLink, Loader2, Play } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatDuration } from '$lib/utils/format';
  import { ApiErrorCard, GlassCard, Tabs } from '$lib/components/ui';
  import type { SpotifyTrack, TimeRange } from '$lib/types';

  const TIME_RANGES: Array<{ id: TimeRange; label: string }> = [
    { id: 'short_term', label: '4 Weeks' },
    { id: 'medium_term', label: '6 Months' },
    { id: 'long_term', label: 'All Time' }
  ];

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300';

  let timeRange = $state<TimeRange>('medium_term');
  let tracks = $state<SpotifyTrack[]>([]);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  async function loadTracks() {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      tracks = await spotifyApi.getTopTracks(timeRange, 50, authStore.accessToken);
    } catch (err) {
      if (err instanceof ApiError) {
        errorObj = {
          statusCode: err.statusCode,
          error: (err.details.error as string) || 'Top Tracks Fetch Failed',
          message: err.message
        };
      } else {
        errorObj = {
          statusCode: 500,
          error: 'Top Tracks Fetch Failed',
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
    loadTracks();
  });
</script>

<GlassCard padding="md" class="h-full relative overflow-hidden">
  <div class="pb-3.5 border-b border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
        <Disc3 class="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
          <span>Top Tracks</span>
          {#if isLoading}
            <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
          {/if}
        </h3>
        <p class="text-xs font-sans text-on-surface-variant mt-0.5">
          Most frequently played tracks (click art to preview audio)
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
        endpoint={`/api/spotify/top-tracks?time_range=${timeRange}&limit=50`}
        onRetry={loadTracks}
      />
    {:else}
      <div class="flex items-center justify-between gap-3 px-2.5 pb-2 text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/30">
        <span class="w-5 text-center">#</span>
        <span class="flex-1 min-w-0">Track &amp; Artist</span>
        <span class="w-12 text-right shrink-0">Time</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1.5 space-y-1">
        {#if !isLoading && tracks.length === 0}
          <div class="py-12 text-center text-xs font-sans text-on-surface-variant">
            No top tracks recorded for this timeframe.
          </div>
        {/if}
        {#each tracks as track, idx (track.id)}
          {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
          {@const coverUrl = track.album?.images?.[0]?.url || FALLBACK_ART}
          <div
            class="flex items-center gap-3 py-2 px-2.5 rounded-2xl liquid-glass-row group {isThisPlaying
              ? 'bg-primary-container/45 border border-primary/45'
              : 'border border-transparent'}"
          >
            <div class="w-5 text-center font-mono tabular-nums text-xs text-on-surface-variant group-hover:text-primary transition-colors shrink-0">
              {idx + 1}
            </div>

            <button
              type="button"
              onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
              aria-label="Preview {track.name}"
              class="h-10 w-10 overflow-hidden shrink-0 bg-surface-container-high relative rounded-xl border border-outline-variant/50 shadow-sm cursor-pointer"
            >
              <img
                src={coverUrl}
                alt={track.name}
                class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div
                class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity {isThisPlaying
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100'}"
              >
                {#if isThisPlaying}
                  <div class="flex items-end gap-0.5 h-3">
                    <span class="w-0.5 bg-primary animate-eq-1"></span>
                    <span class="w-0.5 bg-primary animate-eq-2"></span>
                    <span class="w-0.5 bg-primary animate-eq-3"></span>
                  </div>
                {:else}
                  <Play class="h-3.5 w-3.5 text-white fill-white ml-0.5" />
                {/if}
              </div>
            </button>

            <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
              <div class="flex flex-col min-w-0">
                <button
                  type="button"
                  onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                  class="font-sans text-xs sm:text-sm font-semibold truncate cursor-pointer transition-colors text-left {isThisPlaying
                    ? 'text-primary font-bold'
                    : 'text-on-surface group-hover:text-primary'}"
                >
                  {track.name}
                </button>
                <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5">
                  {track.artists?.map((a) => a.name).join(', ')}
                </p>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <a
                  href={track.external_urls?.spotify || '#'}
                  target="_blank"
                  rel="noreferrer"
                  title="Play on Spotify"
                  class="text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full hover:bg-surface-container-highest"
                >
                  <ExternalLink class="h-3.5 w-3.5" />
                </a>
                <span class="text-xs font-mono tabular-nums text-on-surface-variant w-12 text-right">
                  {formatDuration(track.duration_ms)}
                </span>
              </div>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</GlassCard>
