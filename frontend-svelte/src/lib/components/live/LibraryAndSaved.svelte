<script lang="ts">
  import { untrack } from 'svelte';
  import { ExternalLink, Heart, Play, UserCheck } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatDuration } from '$lib/utils/format';
  import {
    Badge,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3LoadingIndicator,
    M3Shape
  } from '$lib/components/ui';
  import type { SpotifyArtist, SpotifySavedTrackItem } from '$lib/types';

  const FALLBACK_TRACK_ART = 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300';
  const FALLBACK_ARTIST_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300';

  let savedTotal = $state(0);
  let savedTracks = $state<SpotifySavedTrackItem[]>([]);
  let loadingSaved = $state(true);

  let followedTotal = $state(0);
  let followedArtists = $state<SpotifyArtist[]>([]);
  let loadingArtists = $state(true);

  async function loadLibrary() {
    if (!authStore.authenticated) return;
    loadingSaved = true;
    loadingArtists = true;
    try {
      const [tracksRes, artistsRes] = await Promise.all([
        spotifyApi.getSavedTracks(authStore.accessToken),
        spotifyApi.getFollowedArtists(authStore.accessToken)
      ]);
      savedTotal = tracksRes.total || 0;
      savedTracks = tracksRes.items || [];
      followedTotal = artistsRes.artists?.total || 0;
      followedArtists = artistsRes.artists?.items || [];
    } finally {
      loadingSaved = false;
      loadingArtists = false;
    }
  }

  $effect(() => {
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadLibrary();
    });
  });
</script>

<div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
  <!-- Liked / Saved Songs -->
  <M3Card variant="filled" radius="2xl" padding="lg" class="flex flex-col gap-5 overflow-hidden">
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3.5">
        <M3Shape
          shape="flower"
          size={44}
          tone="none"
          class="text-error-container [&>.m3-shape-fg]:text-on-error-container"
        >
          <Heart class="h-5 w-5 fill-current" />
        </M3Shape>
        <div>
          <h3 class="type-title-large text-on-surface">
            Liked Songs Collection
          </h3>
          <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
            {savedTotal ? `${savedTotal.toLocaleString()} saved tracks in library` : 'Your saved library tracks'}
          </p>
        </div>
      </div>

      {#if savedTotal > 0}
        <Badge variant="destructive" class="px-3 py-1">
          <span class="font-mono tabular-nums">{savedTotal.toLocaleString()}</span>
          <span>saved</span>
        </Badge>
      {/if}
    </div>

    {#if loadingSaved}
      <div class="py-16 flex items-center justify-center">
        <M3LoadingIndicator size="md" label="Loading liked songs..." />
      </div>
    {:else if savedTracks.length === 0}
      <div class="py-12 text-center space-y-1.5 text-on-surface-variant">
        <p class="type-title-medium text-on-surface">No liked songs found in library</p>
        <p class="type-body-medium text-xs">
          Like any song on Spotify to see your personal collection appear here.
        </p>
      </div>
    {:else}
      <div class="max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
        <M3ListGroup>
          {#each savedTracks as item, idx (`${item.track?.id || 'saved'}-${idx}`)}
            {@const track = item.track}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track?.id}
            {@const albumCover = track?.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
            <M3ListItem active={isThisPlaying} class="group">
              {#snippet leading()}
                <div class="flex items-center gap-3">
                  <span class="w-5 text-center font-mono tabular-nums text-xs font-semibold text-on-surface-variant group-hover:text-error transition-colors">
                    {idx + 1}
                  </span>

                  <button
                    type="button"
                    onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                    aria-label="Preview {track?.name}"
                    class="relative shrink-0 cursor-pointer group/art"
                  >
                    <M3Shape
                      shape={idx === 0 ? 'cookie7' : 'squircle'}
                      size={42}
                      src={albumCover}
                      alt={track?.name || 'Album art'}
                    />
                    <span
                      class="absolute inset-0 flex items-center justify-center transition-opacity {isThisPlaying
                        ? 'opacity-100'
                        : 'opacity-0 group-hover/art:opacity-100 group-hover:opacity-100'}"
                    >
                      <span class="h-6 w-6 rounded-full bg-surface/85 flex items-center justify-center shadow-sm">
                        {#if isThisPlaying}
                          <span class="flex items-end gap-0.5 h-2.5">
                            <span class="w-0.5 bg-error animate-eq-1"></span>
                            <span class="w-0.5 bg-error animate-eq-2"></span>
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
                onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                class="w-full text-left cursor-pointer"
              >
                <p
                  class="type-title-medium truncate transition-colors {isThisPlaying
                    ? 'text-on-secondary-container font-bold'
                    : 'text-on-surface group-hover:text-error'}"
                >
                  {track?.name}
                </p>
                <p class="type-body-medium text-on-surface-variant text-xs truncate mt-0.5">
                  {track?.artists?.map((a) => a.name).join(', ')}
                </p>
              </button>

              {#snippet trailing()}
                <a
                  href={track?.external_urls?.spotify || '#'}
                  target="_blank"
                  rel="noreferrer"
                  title="Open on Spotify"
                  aria-label="Open {track?.name} on Spotify"
                  class="m3-state-layer h-8 w-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity hover:bg-surface-container-highest"
                >
                  <ExternalLink class="h-3.5 w-3.5" />
                </a>
                <span class="text-xs font-mono tabular-nums text-on-surface-variant w-11 text-right">
                  {formatDuration(track?.duration_ms || 0)}
                </span>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </div>
    {/if}
  </M3Card>

  <!-- Followed Artists -->
  <M3Card variant="filled" radius="2xl" padding="lg" class="flex flex-col gap-5 overflow-hidden">
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3.5">
        <M3Shape shape="cookie9" size={44} tone="primary">
          <UserCheck class="h-5 w-5" />
        </M3Shape>
        <div>
          <h3 class="type-title-large text-on-surface">
            Followed Artists
          </h3>
          <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
            {followedTotal ? `${followedTotal.toLocaleString()} creators followed` : 'Creators you follow'}
          </p>
        </div>
      </div>

      {#if followedTotal > 0}
        <Badge variant="primary" class="px-3 py-1">
          <span class="font-mono tabular-nums">{followedTotal.toLocaleString()}</span>
          <span>following</span>
        </Badge>
      {/if}
    </div>

    {#if loadingArtists}
      <div class="py-16 flex items-center justify-center">
        <M3LoadingIndicator size="md" label="Loading followed artists..." />
      </div>
    {:else if followedArtists.length === 0}
      <div class="py-12 text-center type-body-medium text-on-surface-variant">
        No followed artists found.
      </div>
    {:else}
      <div class="max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
        <M3ListGroup>
          {#each followedArtists as artist, idx (`${artist.id || 'artist'}-${idx}`)}
            {@const artistImage = artist.images?.[0]?.url || FALLBACK_ARTIST_ART}
            <M3ListItem
              href={artist.external_urls?.spotify || '#'}
              target="_blank"
              title={artist.name}
              subtitle={artist.genres?.[0] || 'Artist'}
              class="group"
            >
              {#snippet leading()}
                <div class="flex items-center gap-3">
                  <span class="w-5 text-center font-mono tabular-nums text-xs font-semibold text-on-surface-variant group-hover:text-primary transition-colors">
                    {idx + 1}
                  </span>
                  <M3Shape
                    shape={idx === 0 ? 'cookie7' : 'clover4'}
                    size={42}
                    src={artistImage}
                    alt={artist.name}
                  />
                </div>
              {/snippet}

              {#snippet trailing()}
                <ExternalLink class="h-3.5 w-3.5 text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity" />
                <span class="text-xs font-mono tabular-nums text-on-surface-variant text-right">
                  {(artist.followers?.total || 0).toLocaleString()}
                </span>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </div>
    {/if}
  </M3Card>
</div>
