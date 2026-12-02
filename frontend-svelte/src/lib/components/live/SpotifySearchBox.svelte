<script lang="ts">
  import { untrack } from 'svelte';
  import { ExternalLink, Music2, Play, Search, User } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import {
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3LoadingIndicator,
    M3SearchBar,
    M3Shape
  } from '$lib/components/ui';
  import type { SpotifySearchResponse } from '$lib/types';

  const FALLBACK_TRACK_ART = 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300';
  const FALLBACK_ARTIST_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300';

  let query = $state('');
  let results = $state<SpotifySearchResponse>({ tracks: { items: [] }, artists: { items: [] } });
  let isLoading = $state(false);
  let searchBoxEl: HTMLDivElement | undefined = $state();

  let tracks = $derived(results.tracks?.items || []);
  let artists = $derived(results.artists?.items || []);

  $effect(() => {
    const q = query.trim();
    const isAuthenticated = authStore.authenticated;

    if (!isAuthenticated || q.length <= 1) {
      untrack(() => {
        results = { tracks: { items: [] }, artists: { items: [] } };
        isLoading = false;
      });
      return;
    }

    untrack(() => {
      isLoading = true;
    });

    const timer = setTimeout(async () => {
      try {
        const res = await spotifyApi.search(q, authStore.accessToken);
        results = res;
      } finally {
        isLoading = false;
      }
    }, 280);

    return () => clearTimeout(timer);
  });

  function handleWindowKeydown(e: KeyboardEvent) {
    const activeTag = document.activeElement?.tagName;
    const inputEl = searchBoxEl?.querySelector('input');
    if (
      (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) &&
      activeTag !== 'INPUT' &&
      activeTag !== 'TEXTAREA'
    ) {
      e.preventDefault();
      inputEl?.focus();
      inputEl?.select();
    } else if (e.key === 'Escape' && document.activeElement === inputEl) {
      inputEl?.blur();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<M3Card variant="elevated" radius="2xl" padding="lg" class="space-y-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="sunny" size={44} tone="tertiary">
        <Search class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">Catalog Discovery</h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          Search Spotify tracks, artists, and albums in real time
        </p>
      </div>
    </div>

    <span class="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-surface-container-high text-on-surface-variant px-3 py-1 type-label-medium self-start sm:self-auto">
      Press <span class="text-on-surface font-bold">/</span> to jump to search
    </span>
  </div>

  <div bind:this={searchBoxEl}>
    <M3SearchBar
      bind:value={query}
      placeholder="Search tracks, artists, or albums..."
    >
      {#snippet trailing()}
        {#if isLoading}
          <M3LoadingIndicator size="sm" contained={false} label="" />
        {/if}
      {/snippet}
    </M3SearchBar>
  </div>

  {#if query.trim().length > 1}
    <div class="pt-2 space-y-6">
      {#if tracks.length > 0 || artists.length > 0}
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {#if tracks.length > 0}
            <div class="space-y-2.5">
              <h5 class="type-label-medium text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5 px-1">
                <Music2 class="h-3.5 w-3.5 text-primary" /> Matching Tracks
              </h5>
              <M3ListGroup>
                {#each tracks.slice(0, 5) as track, idx (track.id)}
                  {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
                  {@const albumArt = track.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
                  <M3ListItem active={isThisPlaying} class="group">
                    {#snippet leading()}
                      <button
                        type="button"
                        onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                        aria-label="Preview {track.name}"
                        class="relative shrink-0 cursor-pointer group/art"
                      >
                        <M3Shape
                          shape={idx === 0 ? 'cookie7' : 'squircle'}
                          size={44}
                          src={albumArt}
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
                              </span>
                            {:else}
                              <Play class="h-3 w-3 text-on-surface fill-current ml-0.5" />
                            {/if}
                          </span>
                        </span>
                      </button>
                    {/snippet}

                    <button
                      type="button"
                      onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                      class="w-full text-left cursor-pointer"
                    >
                      <p
                        class="type-title-medium truncate {isThisPlaying
                          ? 'text-on-secondary-container font-bold'
                          : 'text-on-surface group-hover:text-primary transition-colors'}"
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
                        title="Open in Spotify"
                        aria-label="Open {track.name} in Spotify"
                        class="m3-state-layer h-8 w-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest transition-colors"
                      >
                        <ExternalLink class="h-3.5 w-3.5" />
                      </a>
                    {/snippet}
                  </M3ListItem>
                {/each}
              </M3ListGroup>
            </div>
          {/if}

          {#if artists.length > 0}
            <div class="space-y-2.5">
              <h5 class="type-label-medium text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5 px-1">
                <User class="h-3.5 w-3.5 text-secondary" /> Matching Artists
              </h5>
              <M3ListGroup>
                {#each artists.slice(0, 5) as artist, idx (artist.id)}
                  <M3ListItem
                    href={artist.external_urls?.spotify || '#'}
                    target="_blank"
                    title={artist.name}
                    subtitle={artist.genres?.[0] || 'Artist'}
                    class="group"
                  >
                    {#snippet leading()}
                      <M3Shape
                        shape={idx === 0 ? 'cookie7' : 'clover4'}
                        size={44}
                        src={artist.images?.[0]?.url || FALLBACK_ARTIST_ART}
                        alt={artist.name}
                      />
                    {/snippet}

                    {#snippet trailing()}
                      <ExternalLink class="h-4 w-4 text-on-surface-variant group-hover:text-on-surface transition-colors" />
                    {/snippet}
                  </M3ListItem>
                {/each}
              </M3ListGroup>
            </div>
          {/if}
        </div>
      {:else if !isLoading}
        <p class="type-body-medium text-center text-on-surface-variant py-4">
          No results found for "{query}"
        </p>
      {/if}
    </div>
  {/if}
</M3Card>
