<script lang="ts">
  import { untrack } from 'svelte';
  import { Disc3, ExternalLink, Play } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatDuration } from '$lib/utils/format';
  import {
    ApiErrorCard,
    M3ButtonGroup,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3LoadingIndicator,
    M3Shape,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
  import type { SpotifyTrack, TimeRange } from '$lib/types';

  const TIME_RANGES: M3ButtonGroupOption[] = [
    { value: 'short_term', label: '4 Weeks' },
    { value: 'medium_term', label: '6 Months' },
    { value: 'long_term', label: 'All Time' }
  ];

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300';

  let timeRange = $state<TimeRange>('medium_term');
  let tracks = $state<SpotifyTrack[]>([]);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  async function loadTracks(range: TimeRange) {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      tracks = await spotifyApi.getTopTracks(range, 50, authStore.accessToken);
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
    const activeRange = timeRange;
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadTracks(activeRange);
    });
  });
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="h-full flex flex-col gap-5 overflow-hidden">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="cookie9" size={44} tone="primary">
        <Disc3 class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface flex items-center gap-2">
          <span>Top Tracks</span>
          {#if isLoading && tracks.length > 0}
            <M3LoadingIndicator size="sm" contained={false} label="" />
          {/if}
        </h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          Most played tracks — tap artwork or title to preview
        </p>
      </div>
    </div>

    <M3ButtonGroup
      options={TIME_RANGES}
      value={timeRange}
      onchange={(v) => (timeRange = v as TimeRange)}
      size="sm"
      variant="tonal"
      ariaLabel="Top tracks time range"
    />
  </div>

  {#if errorObj}
    <ApiErrorCard
      statusCode={errorObj.statusCode}
      error={errorObj.error}
      message={errorObj.message}
      endpoint={`/api/spotify/top-tracks?time_range=${timeRange}&limit=50`}
      onRetry={() => loadTracks(timeRange)}
    />
  {:else if isLoading && tracks.length === 0}
    <div class="py-16 flex items-center justify-center">
      <M3LoadingIndicator size="md" label="Loading top tracks..." />
    </div>
  {:else if tracks.length === 0}
    <div class="py-12 text-center type-body-medium text-on-surface-variant">
      No top tracks recorded for this timeframe.
    </div>
  {:else}
    <div class="max-h-[520px] overflow-y-auto pr-1 custom-scrollbar">
      <M3ListGroup>
        {#each tracks as track, idx (track.id)}
          {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
          {@const coverUrl = track.album?.images?.[0]?.url || FALLBACK_ART}
          <M3ListItem active={isThisPlaying} class="group">
            {#snippet leading()}
              <div class="flex items-center gap-3">
                <span
                  class="w-5 text-center font-mono tabular-nums text-xs font-semibold transition-colors {isThisPlaying
                    ? 'text-on-secondary-container'
                    : 'text-on-surface-variant group-hover:text-primary'}"
                >
                  {idx + 1}
                </span>

                <button
                  type="button"
                  onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                  aria-label="Preview {track.name}"
                  class="relative shrink-0 cursor-pointer group/art"
                >
                  <M3Shape
                    shape={idx === 0 ? 'cookie7' : idx < 3 ? 'clover4' : 'squircle'}
                    size={44}
                    src={coverUrl}
                    alt={track.name}
                  />
                  <span
                    class="absolute inset-0 flex items-center justify-center transition-opacity {isThisPlaying
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/art:opacity-100 group-hover:opacity-100'}"
                  >
                    <span class="h-6 w-6 rounded-full bg-surface/85 flex items-center justify-center shadow-sm">
                      {#if isThisPlaying}
                        <span class="flex items-end gap-0.5 h-2.5">
                          <span class="w-0.5 bg-primary animate-eq-1"></span>
                          <span class="w-0.5 bg-primary animate-eq-2"></span>
                          <span class="w-0.5 bg-primary animate-eq-3"></span>
                        </span>
                      {:else}
                        <Play class="h-3 w-3 text-on-surface fill-current ml-0.5" />
                      {/if}
                    </span>
                  </span>
                </button>
              </div>
            {/snippet}

            <button
              type="button"
              onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
              class="w-full text-left cursor-pointer"
            >
              <p
                class="type-title-medium truncate transition-colors {isThisPlaying
                  ? 'text-on-secondary-container font-bold'
                  : 'text-on-surface group-hover:text-primary'}"
              >
                {track.name}
              </p>
              <p class="type-body-medium text-on-surface-variant text-xs truncate mt-0.5">
                {track.artists?.map((a) => a.name).join(', ')}
              </p>
            </button>

            {#snippet trailing()}
              <a
                href={track.external_urls?.spotify || '#'}
                target="_blank"
                rel="noreferrer"
                title="Open on Spotify"
                aria-label="Open {track.name} on Spotify"
                class="m3-state-layer h-8 w-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity hover:bg-surface-container-highest"
              >
                <ExternalLink class="h-3.5 w-3.5" />
              </a>
              <span class="text-xs font-mono tabular-nums text-on-surface-variant w-11 text-right">
                {formatDuration(track.duration_ms)}
              </span>
            {/snippet}
          </M3ListItem>
        {/each}
      </M3ListGroup>
    </div>
  {/if}
</M3Card>
