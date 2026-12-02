<script lang="ts">
  import { ExternalLink, Loader2, Music2, Play, Search, User } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { Badge, GlassCard } from '$lib/components/ui';
  import type { SpotifySearchResponse } from '$lib/types';

  const FALLBACK_TRACK_ART = 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300';
  const FALLBACK_ARTIST_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300';

  let query = $state('');
  let results = $state<SpotifySearchResponse>({ tracks: { items: [] }, artists: { items: [] } });
  let isLoading = $state(false);
  let inputEl: HTMLInputElement | undefined = $state();

  let tracks = $derived(results.tracks?.items || []);
  let artists = $derived(results.artists?.items || []);

  $effect(() => {
    const q = query.trim();
    if (!authStore.authenticated || q.length <= 1) {
      results = { tracks: { items: [] }, artists: { items: [] } };
      isLoading = false;
      return;
    }

    isLoading = true;
    const timer = setTimeout(async () => {
      try {
        results = await spotifyApi.search(q, authStore.accessToken);
      } finally {
        isLoading = false;
      }
    }, 280);

    return () => clearTimeout(timer);
  });

  function handleWindowKeydown(e: KeyboardEvent) {
    const activeTag = document.activeElement?.tagName;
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

<GlassCard padding="md">
  <div class="pb-3.5">
    <div class="flex items-center justify-between gap-3 flex-wrap">
      <div class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-2xl bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0">
          <Search class="h-4.5 w-4.5" />
        </div>
        <div>
          <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
            <span>Spotify Catalog Discovery</span>
            {#if isLoading}
              <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
            {/if}
          </h3>
          <p class="text-xs font-sans text-on-surface-variant mt-0.5">
            Live global catalog search query via <span class="font-mono text-[11px]">/v1/search</span>
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Badge variant="muted" class="hidden sm:inline-flex gap-1 px-2.5 py-1">
          Press <kbd class="font-mono font-semibold text-on-surface px-1 bg-surface-container-highest rounded">/</kbd> to search
        </Badge>
        <Badge variant="accent" class="font-mono text-[9px]">/v1/search</Badge>
      </div>
    </div>

    <div class="relative mt-3.5">
      <Search class="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-on-surface-variant" />
      <input
        bind:this={inputEl}
        type="text"
        bind:value={query}
        placeholder="Search tracks, artists, or albums... (Press '/' to focus)"
        class="w-full pl-11 pr-16 bg-surface-container-high border border-outline-variant/60 font-sans text-sm h-11 rounded-full focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 text-on-surface placeholder:text-on-surface-variant transition-all"
      />
      <div class="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
        <kbd class="hidden sm:inline-block text-[10px] font-mono bg-surface-container-highest text-on-surface-variant px-2 py-0.5 rounded-full border border-outline-variant/50">
          ESC
        </kbd>
      </div>
    </div>
  </div>

  {#if query.trim().length > 1}
    <div class="pt-4 space-y-5 border-t border-outline-variant/40 mt-1">
      {#if tracks.length > 0}
        <div>
          <h5 class="text-xs font-sans font-bold text-on-surface-variant uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Music2 class="h-3.5 w-3.5 text-secondary" /> Matching Tracks
          </h5>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {#each tracks.slice(0, 4) as track (track.id)}
              {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
              {@const albumArt = track.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
              <div
                class="flex items-center gap-3 p-2.5 rounded-2xl border transition-all liquid-glass-row {isThisPlaying
                  ? 'bg-primary-container/40 border-primary/50'
                  : 'bg-surface-container-low/70 border-outline-variant/30 hover:border-outline/50'}"
              >
                <button
                  type="button"
                  onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                  aria-label="Preview {track.name}"
                  class="relative h-11 w-11 rounded-xl overflow-hidden shrink-0 border border-outline-variant/40 bg-surface-container-high cursor-pointer shadow-sm group"
                >
                  <img src={albumArt} alt={track.name} class="h-full w-full object-cover" />
                  <div
                    class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity {isThisPlaying
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100'}"
                  >
                    {#if isThisPlaying}
                      <div class="flex items-end gap-0.5 h-3">
                        <span class="w-0.5 bg-primary animate-eq-1"></span>
                        <span class="w-0.5 bg-primary animate-eq-2"></span>
                      </div>
                    {:else}
                      <Play class="h-3.5 w-3.5 text-white fill-white ml-0.5" />
                    {/if}
                  </div>
                </button>

                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                      class="text-xs sm:text-sm font-semibold font-sans truncate leading-tight cursor-pointer hover:text-primary transition-colors text-on-surface text-left"
                    >
                      {track.name}
                    </button>
                    <a
                      href={track.external_urls?.spotify || '#'}
                      target="_blank"
                      rel="noreferrer"
                      title="Open in Spotify"
                      class="text-on-surface-variant hover:text-on-surface shrink-0 p-1 rounded-full hover:bg-surface-container-highest transition-colors"
                    >
                      <ExternalLink class="h-3.5 w-3.5" />
                    </a>
                  </div>
                  <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5">
                    {track.artists?.map((a) => a.name).join(', ')}
                  </p>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if artists.length > 0}
        <div>
          <h5 class="text-xs font-sans font-bold text-on-surface-variant uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <User class="h-3.5 w-3.5 text-primary" /> Matching Artists
          </h5>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {#each artists.slice(0, 4) as artist (artist.id)}
              <div
                class="flex items-center gap-3 p-2.5 rounded-2xl border border-outline-variant/30 bg-surface-container-low/70 hover:border-primary/40 transition-all liquid-glass-row"
              >
                <div class="h-11 w-11 rounded-full overflow-hidden shrink-0 border border-outline-variant/50 bg-surface-container-high">
                  <img
                    src={artist.images?.[0]?.url || FALLBACK_ARTIST_ART}
                    alt={artist.name}
                    class="h-full w-full object-cover"
                  />
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1.5">
                    <a
                      href={artist.external_urls?.spotify || '#'}
                      target="_blank"
                      rel="noreferrer"
                      class="text-xs sm:text-sm font-semibold font-sans truncate leading-tight hover:text-primary transition-colors text-on-surface"
                    >
                      {artist.name}
                    </a>
                    <a
                      href={artist.external_urls?.spotify || '#'}
                      target="_blank"
                      rel="noreferrer"
                      title="Open Artist on Spotify"
                      class="text-on-surface-variant hover:text-on-surface shrink-0 p-1 rounded-full hover:bg-surface-container-highest transition-colors"
                    >
                      <ExternalLink class="h-3.5 w-3.5" />
                    </a>
                  </div>
                  <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5 capitalize">
                    {artist.genres?.[0] || 'Artist'}
                  </p>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if tracks.length === 0 && artists.length === 0 && !isLoading}
        <p class="text-xs font-sans text-center text-on-surface-variant py-3">
          No results found for "{query}"
        </p>
      {/if}
    </div>
  {/if}
</GlassCard>
