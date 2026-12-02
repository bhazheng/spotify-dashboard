<script lang="ts">
  import { Clock, Disc3, Loader2, Music, Trophy } from 'lucide-svelte';
  import { ApiError, apiFetch, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Drawer, ProgressBar, Skeleton } from '$lib/components/ui';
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
    void dateRange?.start;
    void dateRange?.end;
    if (selectedAlbum) {
      void loadAlbumDive(selectedAlbum);
    } else {
      data = null;
      errorObj = null;
    }
  });
</script>

<Drawer open={isOpen} widthClass="max-w-3xl" onclose={() => onclose?.()}>
  {#snippet header()}
    <div class="flex items-center gap-4 min-w-0">
      <div class="h-14 w-14 sm:h-16 sm:w-16 rounded-xl overflow-hidden bg-black/50 border border-white/15 shrink-0 flex items-center justify-center">
        {#if data?.imageUrl}
          <img src={data.imageUrl} alt={selectedAlbum?.name || 'Album'} class="h-full w-full object-cover" />
        {:else}
          <Disc3 class="h-7 w-7 text-accent/60" />
        {/if}
      </div>

      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-lg sm:text-xl font-mono font-bold text-accent truncate">
            {selectedAlbum?.name}
          </h2>
          {#if isLoading}
            <Loader2 class="h-4 w-4 animate-spin text-muted-foreground" />
          {/if}
        </div>
        <p class="text-xs sm:text-sm font-mono text-muted-foreground truncate mt-0.5">
          {selectedAlbum?.artist}
        </p>
        {#if data}
          <span class="text-[10px] font-mono text-muted-foreground block mt-1">
            First Logged: {data.firstPlayed} • Latest: {data.lastPlayed}
          </span>
        {/if}
      </div>
    </div>
  {/snippet}

  <div class="space-y-6">
    {#if spotifyAlbumId}
      <div class="rounded-xl overflow-hidden border border-white/10 bg-black/50">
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
        <Skeleton class="h-20 w-full rounded-xl" />
        <Skeleton class="h-20 w-full rounded-xl" />
        <Skeleton class="h-20 w-full rounded-xl" />
      </div>
      <Skeleton class="h-48 w-full rounded-xl" />
    {:else if data}
      <div class="grid grid-cols-3 gap-3">
        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Trophy class="h-3 w-3 text-accent" /> Total Streams
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-foreground">
            {formatNumber(data.totalPlays)} plays
          </p>
        </div>

        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Clock class="h-3 w-3 text-primary" /> Total Time
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-foreground">
            {formatHours(data.totalMs)} Hours
          </p>
        </div>

        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Music class="h-3 w-3 text-secondary" /> Unique Tracks
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-foreground">
            {data.tracklist?.length || 0} songs
          </p>
        </div>
      </div>

      <ProgressionTimelineChart
        points={data.monthlyProgression || []}
        title="Monthly Album Listening Progression"
        subtitle="Release listening volume across time"
        strokeColor="#8ec07c"
        gradientId="albumDiveGrad"
      />

      <!-- Tracklist Play Distribution -->
      <div class="space-y-3">
        <h4 class="text-xs sm:text-sm font-mono font-bold text-foreground flex items-center gap-1.5 border-b border-white/10 pb-2">
          <Disc3 class="h-4 w-4 text-accent" />
          <span>Album Tracklist Play Distribution</span>
        </h4>

        <div class="flex flex-col gap-2 max-h-[320px] overflow-y-auto custom-scrollbar pr-1">
          {#each data.tracklist || [] as track, idx (`${track.spotifyUri}:::${idx}`)}
            <button
              type="button"
              onclick={() =>
                onselectTrack?.({
                  name: track.name,
                  artist: data?.artist || selectedAlbum?.artist || '',
                  uri: track.spotifyUri
                })
              }
              class="p-2.5 rounded-lg bg-black/25 border border-white/5 hover:bg-white/5 hover:border-accent/30 transition-all text-left cursor-pointer space-y-1.5 w-full"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="text-[10px] font-mono text-muted-foreground w-4 text-center shrink-0">
                    {idx + 1}
                  </span>
                  <span class="text-xs sm:text-sm font-mono font-bold text-foreground truncate">
                    {track.name}
                  </span>
                </div>

                <div class="flex items-center gap-3 shrink-0 font-mono">
                  <span class="text-xs font-bold text-accent">{formatNumber(track.plays)} plays</span>
                  <span class="text-[10px] text-muted-foreground">{track.hours}h</span>
                </div>
              </div>

              <ProgressBar
                value={track.plays}
                max={maxTrackPlays}
                colorClass="bg-accent"
                heightClass="h-1"
              />
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</Drawer>
