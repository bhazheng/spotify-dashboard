<script lang="ts">
  import { untrack } from 'svelte';
  import { ExternalLink, History, ListMusic, Play } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { timeAgo } from '$lib/utils/format';
  import {
    Badge,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3LoadingIndicator,
    M3Shape
  } from '$lib/components/ui';
  import type { SpotifyPlayHistoryItem, SpotifyPlaylistSimplified } from '$lib/types';

  const FALLBACK_TRACK_ART = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300';
  const FALLBACK_PLAYLIST_ART = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300';

  let recentTracks = $state<SpotifyPlayHistoryItem[]>([]);
  let loadingRecent = $state(true);

  let playlists = $state<SpotifyPlaylistSimplified[]>([]);
  let loadingPlaylists = $state(true);

  async function loadHistoryAndPlaylists() {
    if (!authStore.authenticated) return;
    loadingRecent = true;
    loadingPlaylists = true;
    try {
      const [recentRes, playlistsRes] = await Promise.all([
        spotifyApi.getRecentlyPlayed(authStore.accessToken),
        spotifyApi.getPlaylists(authStore.accessToken)
      ]);
      recentTracks = recentRes.filter((item) => Boolean(item?.track));
      playlists = playlistsRes.filter(Boolean);
    } finally {
      loadingRecent = false;
      loadingPlaylists = false;
    }
  }

  $effect(() => {
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadHistoryAndPlaylists();
    });
  });
</script>

<div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
  <!-- Recently Played History -->
  <M3Card variant="filled" radius="2xl" padding="lg" class="flex flex-col gap-5 overflow-hidden">
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3.5">
        <M3Shape shape="sunny" size={44} tone="tertiary">
          <History class="h-5 w-5" />
        </M3Shape>
        <div>
          <h3 class="type-title-large text-on-surface">
            Recently Played
          </h3>
          <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
            Live playback timeline — tap artwork to preview
          </p>
        </div>
      </div>

      {#if recentTracks.length > 0}
        <Badge variant="tertiary" class="px-3 py-1">
          <span class="font-mono tabular-nums">{recentTracks.length}</span>
          <span>recent</span>
        </Badge>
      {/if}
    </div>

    {#if loadingRecent}
      <div class="py-16 flex items-center justify-center">
        <M3LoadingIndicator size="md" label="Loading playback history..." />
      </div>
    {:else if recentTracks.length === 0}
      <div class="py-12 text-center space-y-1.5 text-on-surface-variant">
        <p class="type-title-medium text-on-surface">No recent streams recorded</p>
        <p class="type-body-medium text-xs">
          Play any song on Spotify to see your live listening history appear here.
        </p>
      </div>
    {:else}
      <div class="max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
        <M3ListGroup>
          {#each recentTracks as item, idx (`${item.track?.id || 'track'}-${item.played_at || idx}`)}
            {@const track = item.track}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track?.id}
            {@const coverUrl = track?.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
            <M3ListItem active={isThisPlaying} class="group">
              {#snippet leading()}
                <div class="flex items-center gap-3">
                  <span class="w-5 text-center font-mono tabular-nums text-xs font-semibold text-on-surface-variant group-hover:text-tertiary transition-colors">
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
                      src={coverUrl}
                      alt={track?.name || 'Track art'}
                    />
                    <span
                      class="absolute inset-0 flex items-center justify-center transition-opacity {isThisPlaying
                        ? 'opacity-100'
                        : 'opacity-0 group-hover/art:opacity-100 group-hover:opacity-100'}"
                    >
                      <span class="h-6 w-6 rounded-full bg-surface/85 flex items-center justify-center shadow-sm">
                        {#if isThisPlaying}
                          <span class="flex items-end gap-0.5 h-2.5">
                            <span class="w-0.5 bg-tertiary animate-eq-1"></span>
                            <span class="w-0.5 bg-tertiary animate-eq-2"></span>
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
                    : 'text-on-surface group-hover:text-tertiary'}"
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
                <span class="text-xs font-mono tabular-nums text-on-surface-variant w-16 text-right truncate">
                  {timeAgo(item.played_at)}
                </span>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </div>
    {/if}
  </M3Card>

  <!-- User Playlists -->
  <M3Card variant="filled" radius="2xl" padding="lg" class="flex flex-col gap-5 overflow-hidden">
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3.5">
        <M3Shape shape="cookie7" size={44} tone="secondary">
          <ListMusic class="h-5 w-5" />
        </M3Shape>
        <div>
          <h3 class="type-title-large text-on-surface">
            Your Playlists
          </h3>
          <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
            Curated collections and library mixtapes
          </p>
        </div>
      </div>

      {#if playlists.length > 0}
        <Badge variant="secondary" class="px-3 py-1">
          <span class="font-mono tabular-nums">{playlists.length}</span>
          <span>playlists</span>
        </Badge>
      {/if}
    </div>

    {#if loadingPlaylists}
      <div class="py-16 flex items-center justify-center">
        <M3LoadingIndicator size="md" label="Loading playlists..." />
      </div>
    {:else if playlists.length === 0}
      <div class="py-12 text-center space-y-1.5 text-on-surface-variant">
        <p class="type-title-medium text-on-surface">No playlists found in your library</p>
        <p class="type-body-medium text-xs">
          Create or follow a playlist on Spotify to see it listed here.
        </p>
      </div>
    {:else}
      <div class="max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
        <M3ListGroup>
          {#each playlists as playlist, idx (`${playlist.id || 'playlist'}-${idx}`)}
            {@const playlistCover = playlist.images?.[0]?.url || FALLBACK_PLAYLIST_ART}
            {@const ownerName = playlist.owner?.display_name || 'Spotify'}
            {@const spotifyUrl = playlist.external_urls?.spotify || '#'}
            <M3ListItem
              href={spotifyUrl}
              target="_blank"
              title={playlist.name || 'Untitled Playlist'}
              subtitle={ownerName}
              class="group"
            >
              {#snippet leading()}
                <div class="flex items-center gap-3">
                  <span class="w-5 text-center font-mono tabular-nums text-xs font-semibold text-on-surface-variant group-hover:text-secondary transition-colors">
                    {idx + 1}
                  </span>
                  <M3Shape
                    shape={idx === 0 ? 'cookie7' : 'squircle'}
                    size={42}
                    src={playlistCover}
                    alt={playlist.name || 'Playlist'}
                  />
                </div>
              {/snippet}

              {#snippet trailing()}
                <ExternalLink class="h-3.5 w-3.5 text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity" />
                <span class="text-xs font-mono tabular-nums text-on-surface-variant text-right">
                  {playlist.tracks?.total || 0}
                </span>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </div>
    {/if}
  </M3Card>
</div>
