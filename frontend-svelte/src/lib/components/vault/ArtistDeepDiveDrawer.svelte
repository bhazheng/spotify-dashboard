<script lang="ts">
  import { Clock, Disc3, ExternalLink, Loader2, Pause, Play, Trophy } from 'lucide-svelte';
  import { ApiError, apiFetch, vaultApi } from '$lib/api/client';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, Drawer, Skeleton } from '$lib/components/ui';
  import type { ArtistDiveResult, DateRangeFilter } from '$lib/types';
  import ProgressionTimelineChart from './ProgressionTimelineChart.svelte';

  interface Props {
    artistName: string | null;
    userId?: string;
    dateRange?: DateRangeFilter | null;
    onclose?: () => void;
    onselectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
    onselectAlbum?: (album: { name: string; artist: string }) => void;
  }

  let {
    artistName = null,
    userId = undefined,
    dateRange = null,
    onclose,
    onselectTrack,
    onselectAlbum
  }: Props = $props();

  let data = $state<(ArtistDiveResult & { followers?: number; id?: string }) | null>(null);
  let isLoading = $state(false);
  let errorObj = $state<{ statusCode: number; message: string } | null>(null);

  let isOpen = $derived(Boolean(artistName));

  let spotifyArtistId = $derived.by(() => {
    const rawUri = data?.spotifyUri || '';
    const cleanId = rawUri.replace('spotify:artist:', '').trim();
    if (cleanId.length === 22 && !cleanId.startsWith('local:')) return cleanId;
    if (data?.id && data.id.length === 22) return data.id;
    return null;
  });

  async function loadArtistDive(name: string) {
    isLoading = true;
    errorObj = null;
    data = null;

    try {
      const uid = userId || authStore.user?.id || authStore.user?.email || undefined;
      const result = await vaultApi.getArtistDive({ artistName: name, userId: uid });
      data = result;
      isLoading = false;

      // Background auto-enrichment for missing photo, genres, followers, or Spotify URI
      const initialUri = result?.spotifyUri || '';
      const cleanId = initialUri.replace('spotify:artist:', '').trim();
      const needsEnrichment =
        !initialUri ||
        initialUri.startsWith('local:') ||
        cleanId.length !== 22 ||
        !result?.imageUrl ||
        !result?.genres?.length;

      if (needsEnrichment) {
        const endpoint =
          cleanId.length === 22 && !cleanId.startsWith('local:')
            ? `/api/spotify/artist-image?id=${encodeURIComponent(cleanId)}`
            : `/api/spotify/artist-image?artist=${encodeURIComponent(name)}`;

        const apiData = await apiFetch<{
          id?: string;
          imageUrl?: string;
          genres?: string[];
          followers?: number;
          spotifyUri?: string;
        } | null>(endpoint, { accessToken: authStore.accessToken }).catch(() => null);

        if (apiData && artistName === name) {
          data = {
            ...(data || {
              name,
              imageUrl: null,
              genres: [],
              spotifyUri: null,
              totalPlays: 0,
              totalMs: 0,
              topTracks: [],
              topAlbums: [],
              timeline: []
            }),
            id: apiData.id || data?.id,
            imageUrl: apiData.imageUrl || data?.imageUrl || null,
            genres: data?.genres?.length ? data.genres : (apiData.genres || []),
            followers: apiData.followers || data?.followers,
            spotifyUri:
              apiData.spotifyUri && !apiData.spotifyUri.startsWith('local:')
                ? apiData.spotifyUri
                : data?.spotifyUri || apiData.spotifyUri || null
          };
        }
      }
    } catch (err) {
      errorObj = {
        statusCode: err instanceof ApiError ? err.statusCode : 500,
        message: err instanceof Error ? err.message : 'Failed to load artist deep dive'
      };
      isLoading = false;
    }
  }

  $effect(() => {
    void dateRange?.start;
    void dateRange?.end;
    if (artistName) {
      void loadArtistDive(artistName);
    } else {
      data = null;
      errorObj = null;
    }
  });
</script>

<Drawer open={isOpen} widthClass="max-w-3xl" onclose={() => onclose?.()}>
  {#snippet header()}
    <div class="flex items-center gap-4 min-w-0">
      <div class="h-14 w-14 sm:h-16 sm:w-16 rounded-full overflow-hidden bg-[#272c28] border border-[#404942]/50 shrink-0 flex items-center justify-center">
        {#if data?.imageUrl}
          <img src={data.imageUrl} alt={artistName || 'Artist'} class="h-full w-full object-cover" />
        {:else}
          <Disc3 class="h-7 w-7 text-[#6de09f]/70" />
        {/if}
      </div>

      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-lg sm:text-xl font-bold tracking-tight text-[#e2e3df] truncate">
            {artistName}
          </h2>
          {#if isLoading}
            <Loader2 class="h-4 w-4 animate-spin text-[#8a938b]" />
          {/if}
          {#if spotifyArtistId}
            <a
              href="https://open.spotify.com/artist/{spotifyArtistId}"
              target="_blank"
              rel="noreferrer"
              aria-label="Open {artistName} in Spotify"
              class="text-[#c0c9c0] hover:text-[#6de09f] transition-colors inline-flex items-center"
            >
              <ExternalLink class="h-4 w-4" />
            </a>
          {/if}
        </div>

        <div class="flex items-center gap-1.5 mt-1.5 flex-wrap">
          {#each (data?.genres || []).slice(0, 3) as genre (genre)}
            <Badge
              variant="primary"
              class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30 capitalize text-[10px] px-2.5 py-0.5"
            >
              {genre}
            </Badge>
          {/each}
          {#if data?.followers}
            <Badge
              variant="muted"
              class="rounded-full bg-[#272c28] text-[#c0c9c0] border-[#404942]/50 font-mono tabular-nums text-[10px] px-2.5 py-0.5"
            >
              {formatNumber(data.followers)} Followers
            </Badge>
          {/if}
        </div>
      </div>
    </div>
  {/snippet}

  <div class="space-y-6">
    {#if spotifyArtistId}
      <div class="rounded-[20px] overflow-hidden border border-[#404942]/40 bg-[#0c0f0d]">
        <iframe
          src="https://open.spotify.com/embed/artist/{spotifyArtistId}?utm_source=generator&theme=0"
          width="100%"
          height="152"
          frameborder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          class="w-full"
          title="Spotify Embed Player - {artistName}"
        ></iframe>
      </div>
    {/if}

    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error="Artist Dive Failed"
        message={errorObj.message}
        endpoint="/api/vault/artist-dive"
        onRetry={() => artistName && loadArtistDive(artistName)}
      />
    {:else if isLoading && !data}
      <div class="grid grid-cols-3 gap-3">
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
      </div>
      <Skeleton class="h-48 w-full rounded-[20px]" />
    {:else if data}
      <!-- 3 Aggregate Telemetry Capsules -->
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-1">
          <span class="text-[11px] font-medium text-[#c0c9c0] flex items-center gap-1.5">
            <Trophy class="h-3.5 w-3.5 text-[#6de09f]" /> Total Plays
          </span>
          <p class="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-[#6de09f]">
            {formatNumber(data.totalPlays)} plays
          </p>
        </div>

        <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-1">
          <span class="text-[11px] font-medium text-[#c0c9c0] flex items-center gap-1.5">
            <Clock class="h-3.5 w-3.5 text-[#ffb599]" /> Time Listened
          </span>
          <p class="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-[#ffb599]">
            {formatHours(data.totalMs)} Hours
          </p>
        </div>

        <div class="p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35 space-y-1 col-span-2 sm:col-span-1">
          <span class="text-[11px] font-medium text-[#c0c9c0] flex items-center gap-1.5">
            <Disc3 class="h-3.5 w-3.5 text-[#b7c4ff]" /> Unique Tracks
          </span>
          <p class="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-[#b7c4ff]">
            {data.topTracks?.length || 0} tracks
          </p>
        </div>
      </div>

      <!-- Obsession Timeline SVG Chart -->
      <ProgressionTimelineChart
        points={data.timeline || []}
        title="Obsession Velocity"
        subtitle="Monthly stream frequency curve"
        strokeColor="#6de09f"
        gradientId="artistObsessionGrad"
        emptyText="No playback events recorded for {artistName} yet."
      />

      <!-- Top Tracks & Top Albums Two-Column Layout -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Top Tracks -->
        <div class="space-y-3">
          <h4 class="text-sm font-bold tracking-tight text-[#e2e3df] flex items-center gap-2 border-b border-[#404942]/40 pb-2.5">
            <Disc3 class="h-4 w-4 text-[#b7c4ff]" />
            <span>Most Played Tracks</span>
          </h4>

          <div class="flex flex-col gap-2 max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
            {#if !data.topTracks || data.topTracks.length === 0}
              <p class="text-xs text-[#8a938b] py-4 text-center">
                No tracks found for this artist.
              </p>
            {:else}
              {#each data.topTracks as track, idx (`${track.uri}:::${idx}`)}
                {@const isPlayingThis = audioStore.isPlaying && audioStore.playingTrackId === (track.uri || track.name)}
                <div class="p-2.5 rounded-2xl bg-[#272c28]/80 border border-[#404942]/30 flex items-center justify-between hover:bg-[#323733] transition-colors gap-2.5">
                  <button
                    type="button"
                    onclick={() => onselectTrack?.({ name: track.name, artist: data?.name || artistName || '', uri: track.uri })}
                    class="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span class="w-6 h-6 rounded-full bg-[#191d1a] font-mono tabular-nums text-[11px] font-bold text-[#c0c9c0] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-[#e2e3df] truncate hover:text-[#6de09f] transition-colors">
                        {track.name}
                      </p>
                      <p class="font-mono tabular-nums text-[10px] text-[#8a938b]">
                        {track.hours} hrs listened
                      </p>
                    </div>
                  </button>

                  <div class="flex items-center gap-2 shrink-0">
                    <span class="font-mono tabular-nums text-xs font-bold text-[#6de09f]">
                      {formatNumber(track.plays)}
                    </span>
                    {#if track.audioPreviewUrl}
                      <button
                        type="button"
                        aria-label={isPlayingThis ? `Pause ${track.name}` : `Play preview ${track.name}`}
                        onclick={() => audioStore.toggleTrack(track.uri || track.name, track.audioPreviewUrl)}
                        class="w-7 h-7 rounded-full bg-[#6de09f] text-[#00391f] flex items-center justify-center cursor-pointer hover:bg-[#8afdb9] transition-colors"
                      >
                        {#if isPlayingThis}
                          <Pause class="h-3.5 w-3.5" />
                        {:else}
                          <Play class="h-3.5 w-3.5 ml-0.5" />
                        {/if}
                      </button>
                    {/if}
                  </div>
                </div>
              {/each}
            {/if}
          </div>
        </div>

        <!-- Top Albums -->
        <div class="space-y-3">
          <h4 class="text-sm font-bold tracking-tight text-[#e2e3df] flex items-center gap-2 border-b border-[#404942]/40 pb-2.5">
            <Disc3 class="h-4 w-4 text-[#ffb599]" />
            <span>Top Albums</span>
          </h4>

          <div class="flex flex-col gap-2 max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
            {#if !data.topAlbums || data.topAlbums.length === 0}
              <p class="text-xs text-[#8a938b] py-4 text-center">
                No albums found for this artist.
              </p>
            {:else}
              {#each data.topAlbums as album, idx (`${album.name}:::${idx}`)}
                <button
                  type="button"
                  onclick={() => onselectAlbum?.({ name: album.name, artist: data?.name || artistName || '' })}
                  class="p-2.5 rounded-2xl bg-[#272c28]/80 border border-[#404942]/30 flex items-center justify-between hover:bg-[#323733] hover:border-[#ffb599]/40 transition-colors gap-3 text-left cursor-pointer w-full"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-6 h-6 rounded-full bg-[#191d1a] font-mono tabular-nums text-[11px] font-bold text-[#c0c9c0] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-[#e2e3df] truncate">
                        {album.name}
                      </p>
                      <p class="font-mono tabular-nums text-[10px] text-[#8a938b]">
                        {album.hours} hrs listened
                      </p>
                    </div>
                  </div>
                  <span class="font-mono tabular-nums text-xs font-bold text-[#ffb599] shrink-0">
                    {formatNumber(album.plays)} plays
                  </span>
                </button>
              {/each}
            {/if}
          </div>
        </div>
      </div>
    {/if}
  </div>
</Drawer>
