<script lang="ts">
  import { untrack } from 'svelte';
  import { ExternalLink, Flame, User } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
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
  import type { SpotifyArtist, TimeRange } from '$lib/types';

  const TIME_RANGES: M3ButtonGroupOption[] = [
    { value: 'short_term', label: '4 Weeks' },
    { value: 'medium_term', label: '6 Months' },
    { value: 'long_term', label: 'All Time' }
  ];

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300';

  let timeRange = $state<TimeRange>('medium_term');
  let artists = $state<SpotifyArtist[]>([]);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  async function loadArtists(range: TimeRange) {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      artists = await spotifyApi.getTopArtists(range, 50, authStore.accessToken);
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
    const activeRange = timeRange;
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadArtists(activeRange);
    });
  });
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="h-full flex flex-col gap-5 overflow-hidden">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="clover4" size={44} tone="secondary">
        <User class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface flex items-center gap-2">
          <span>Top Artists</span>
          {#if isLoading && artists.length > 0}
            <M3LoadingIndicator size="sm" contained={false} label="" />
          {/if}
        </h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          Most listened musical creators and bands
        </p>
      </div>
    </div>

    <M3ButtonGroup
      options={TIME_RANGES}
      value={timeRange}
      onchange={(v) => (timeRange = v as TimeRange)}
      size="sm"
      variant="tonal"
      ariaLabel="Top artists time range"
    />
  </div>

  {#if errorObj}
    <ApiErrorCard
      statusCode={errorObj.statusCode}
      error={errorObj.error}
      message={errorObj.message}
      endpoint={`/api/spotify/top-artists?time_range=${timeRange}&limit=50`}
      onRetry={() => loadArtists(timeRange)}
    />
  {:else if isLoading && artists.length === 0}
    <div class="py-16 flex items-center justify-center">
      <M3LoadingIndicator size="md" label="Loading top artists..." />
    </div>
  {:else if artists.length === 0}
    <div class="py-12 text-center type-body-medium text-on-surface-variant">
      No top artists recorded for this timeframe.
    </div>
  {:else}
    <div class="max-h-[520px] overflow-y-auto pr-1 custom-scrollbar">
      <M3ListGroup>
        {#each artists as artist, idx (artist.id)}
          {@const coverUrl = artist.images?.[0]?.url || FALLBACK_ART}
          <M3ListItem
            href={artist.external_urls?.spotify || '#'}
            target="_blank"
            title={artist.name}
            subtitle={artist.genres?.slice(0, 2).join(', ') || 'Artist'}
            class="group"
          >
            {#snippet leading()}
              <div class="flex items-center gap-3">
                <span class="w-5 text-center font-mono tabular-nums text-xs font-semibold text-on-surface-variant group-hover:text-secondary transition-colors">
                  {idx + 1}
                </span>
                <M3Shape
                  shape={idx === 0 ? 'cookie7' : idx < 3 ? 'clover4' : 'cookie9'}
                  size={44}
                  src={coverUrl}
                  alt={artist.name}
                />
              </div>
            {/snippet}

            {#snippet trailing()}
              <span class="inline-flex items-center gap-1 rounded-full bg-secondary-container/75 text-on-secondary-container px-2.5 py-1 text-xs font-mono tabular-nums font-semibold">
                <Flame class="h-3 w-3" />
                {artist.popularity ?? 0}%
              </span>
              <ExternalLink class="h-3.5 w-3.5 text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity" />
            {/snippet}
          </M3ListItem>
        {/each}
      </M3ListGroup>
    </div>
  {/if}
</M3Card>
