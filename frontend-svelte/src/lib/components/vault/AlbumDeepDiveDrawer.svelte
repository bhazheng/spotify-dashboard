<script lang="ts">
  import { untrack } from 'svelte';
  import { Clock, Disc3, Music, Trophy } from 'lucide-svelte';
  import { ApiError, apiFetch, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    Drawer,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3LoadingIndicator,
    M3Shape,
    Skeleton
  } from '$lib/components/ui';
  import type { AlbumDiveResult, DateRangeFilter } from '$lib/types';
  import ProgressionTimelineChart from './ProgressionTimelineChart.svelte';

  interface Props {
    selectedAlbum: { name: string; artist: string; id?: string } | null;
    userId?: string;
    dateRange?: DateRangeFilter | null;
    onclose?: () => void;
    onselectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let {
    selectedAlbum = null,
    userId = undefined,
    dateRange = null,
    onclose,
    onselectTrack
  }: Props = $props();

  let data = $state<(AlbumDiveResult & { spotifyUri?: string }) | null>(null);
  let isLoading = $state(false);
  let errorObj = $state<{ statusCode: number; message: string } | null>(null);

  let isOpen = $derived(Boolean(selectedAlbum));

  let spotifyAlbumId = $derived.by(() => {
    const candidate = (data?.spotifyUri || selectedAlbum?.id || '').replace('spotify:album:', '').trim();
    return candidate.length === 22 && !candidate.startsWith('local:') ? candidate : null;
  });

  let maxTrackPlays = $derived(
    Math.max(1, ...(data?.tracklist || []).map((t) => t.plays || 0))
  );

  async function loadAlbumDive(album: { name: string; artist: string; id?: string }) {
    isLoading = true;
    errorObj = null;
    data = null;

    try {
      const uid = userId || authStore.user?.id || authStore.user?.email || undefined;
      const result = await vaultApi.getAlbumDive({
        albumName: album.name,
        artistName: album.artist,
        id: album.id,
        userId: uid
      });
      data = result;
      isLoading = false;

      if (result && (!result.imageUrl || !result.releaseDate || result.releaseDate === 'Unknown')) {
        const cleanId = (album.id || '').replace('spotify:album:', '').trim();
        const endpoint =
          cleanId.length === 22 && !cleanId.startsWith('local:')
            ? `/api/spotify/album-preview?id=${encodeURIComponent(cleanId)}`
            : `/api/spotify/album-preview?album=${encodeURIComponent(album.name)}&artist=${encodeURIComponent(album.artist)}`;

        const apiData = await apiFetch<{
          imageUrl?: string;
          releaseDate?: string;
          spotifyUri?: string;
        } | null>(endpoint, { accessToken: authStore.accessToken }).catch(() => null);

        if (apiData && selectedAlbum?.name === album.name) {
          data = {
            ...result,
            imageUrl: result.imageUrl || apiData.imageUrl || null,
            releaseDate:
              result.releaseDate && result.releaseDate !== 'Unknown'
                ? result.releaseDate
                : apiData.releaseDate || result.releaseDate,
            spotifyUri:
              apiData.spotifyUri && !apiData.spotifyUri.startsWith('local:')
                ? apiData.spotifyUri
                : undefined
          };
        }
      }
    } catch (err) {
      errorObj = {
        statusCode: err instanceof ApiError ? err.statusCode : 500,
        message: err instanceof Error ? err.message : 'Failed to load album deep dive'
      };
      isLoading = false;
    }
  }

  $effect(() => {
    const album = selectedAlbum;
    void dateRange?.start;
    void dateRange?.end;
    untrack(() => {
      if (album) {
        void loadAlbumDive(album);
      } else {
        data = null;
        errorObj = null;
      }
    });
  });
</script>

<Drawer open={isOpen} widthClass="max-w-3xl" onclose={() => onclose?.()}>
  {#snippet header()}
    <div class="flex items-center gap-4 min-w-0">
      <M3Shape
        shape="squircle"
        src={data?.imageUrl || undefined}
        alt={selectedAlbum?.name || 'Album'}
        size={60}
        tone="tertiary"
      >
        <Disc3 class="h-7 w-7" />
      </M3Shape>

      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="type-headline-small text-on-surface truncate">
            {selectedAlbum?.name}
          </h2>
          {#if isLoading}
            <M3LoadingIndicator size="sm" contained={false} />
          {/if}
        </div>
        <p class="type-body-medium text-xs sm:text-sm text-on-surface-variant truncate mt-0.5">
          {selectedAlbum?.artist}
        </p>
        {#if data}
          <span class="text-[11px] tabular-nums text-outline block mt-1">
            First Logged: {data.firstPlayed} • Latest: {data.lastPlayed}
          </span>
        {/if}
      </div>
    </div>
  {/snippet}

  <div class="space-y-6">
    {#if spotifyAlbumId}
      <div class="rounded-[24px] overflow-hidden bg-surface-container-lowest">
        <iframe
          src="https://open.spotify.com/embed/album/{spotifyAlbumId}?utm_source=generator&theme=0"
          width="100%"
          height="152"
          frameborder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          class="w-full"
          title="Spotify Embed Player - {selectedAlbum?.name}"
        ></iframe>
      </div>
    {/if}

    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error="Album Dive Failed"
        message={errorObj.message}
        endpoint="/api/vault/album-dive"
        onRetry={() => selectedAlbum && loadAlbumDive(selectedAlbum)}
      />
    {:else if isLoading && !data}
      <div class="grid grid-cols-3 gap-3">
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
      </div>
      <Skeleton class="h-48 w-full rounded-[20px]" />
    {:else if data}
      <div class="grid grid-cols-3 gap-3">
        <M3Card variant="tonal-tertiary" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-tertiary-container/80 flex items-center gap-1.5">
            <Trophy class="h-3.5 w-3.5" /> Total Streams
          </span>
          <p class="type-title-large tabular-nums text-on-tertiary-container">
            {formatNumber(data.totalPlays)} plays
          </p>
        </M3Card>

        <M3Card variant="tonal-primary" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-primary-container/80 flex items-center gap-1.5">
            <Clock class="h-3.5 w-3.5" /> Total Time
          </span>
          <p class="type-title-large tabular-nums text-on-primary-container">
            {formatHours(data.totalMs)} Hours
          </p>
        </M3Card>

        <M3Card variant="tonal-secondary" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-secondary-container/80 flex items-center gap-1.5">
            <Music class="h-3.5 w-3.5" /> Unique Tracks
          </span>
          <p class="type-title-large tabular-nums text-on-secondary-container">
            {data.tracklist?.length || 0} songs
          </p>
        </M3Card>
      </div>

      <ProgressionTimelineChart
        points={data.monthlyProgression || []}
        title="Monthly Album Listening Progression"
        subtitle="Release listening volume across time"
        strokeColor="var(--chart-2)"
        gradientId="albumDiveGrad"
      />

      <!-- Tracklist Play Distribution -->
      <div class="space-y-3">
        <h4 class="type-title-medium text-on-surface flex items-center gap-2 pb-1">
          <Disc3 class="h-4 w-4 text-tertiary" />
          <span>Album Tracklist Distribution</span>
        </h4>

        <div class="max-h-[320px] overflow-y-auto custom-scrollbar pr-1">
          <M3ListGroup gap="tight">
            {#each data.tracklist || [] as track, idx (`${track.spotifyUri}:::${idx}`)}
              <M3ListItem
                onclick={() =>
                  onselectTrack?.({
                    name: track.name,
                    artist: data?.artist || selectedAlbum?.artist || '',
                    uri: track.spotifyUri
                  })
                }
                class="py-3 px-3.5"
              >
                <div class="w-full space-y-2">
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-6 h-6 rounded-full bg-surface-container-high text-[11px] tabular-nums font-bold text-on-surface-variant flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span class="text-xs sm:text-sm font-semibold text-on-surface truncate">
                        {track.name}
                      </span>
                    </div>

                    <div class="flex items-center gap-3 shrink-0 tabular-nums">
                      <span class="text-xs font-bold text-tertiary">{formatNumber(track.plays)} plays</span>
                      <span class="text-[11px] text-on-surface-variant">{track.hours}h</span>
                    </div>
                  </div>

                  <div class="h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                    <div
                      class="h-full rounded-full bg-tertiary transition-all duration-500"
                      style:width="{Math.min(100, Math.max(4, (track.plays / maxTrackPlays) * 100))}%"
                    ></div>
                  </div>
                </div>
              </M3ListItem>
            {/each}
          </M3ListGroup>
        </div>
      </div>
    {/if}
  </div>
</Drawer>
