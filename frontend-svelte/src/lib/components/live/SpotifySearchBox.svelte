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

<GlassCard padding="md" class="border border-white/10 shadow-lg">
  <div class="pb-3">
    <div class="flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-foreground">
          <Search class="h-4 w-4 text-accent" />
          <span>Spotify Catalog Discovery</span>
          {#if isLoading}
            <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
          {/if}
        </h3>
        <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
          Live global catalog search query via /v1/search
        </p>
      </div>
      <div class="flex items-center gap-2">
        <Badge variant="muted" class="hidden sm:inline-flex gap-1 px-1.5 py-0.5">
          Press <kbd class="font-semibold text-foreground px-1 bg-white/10 rounded border border-white/15">/</kbd> to search
        </Badge>
        <Badge variant="primary" class="text-[8px]">/v1/search</Badge>
      </div>
    </div>

    <div class="relative mt-2.5">
      <Search class="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
      <input
        bind:this={inputEl}
        type="text"
        bind:value={query}
        placeholder="Search tracks, artists, or albums... (Press '/' to focus)"
        class="w-full pl-9 pr-16 bg-white/5 border border-white/10 font-mono text-xs h-9 rounded-xl focus:outline-none focus:ring-2 focus:ring-accent text-foreground placeholder:text-muted-foreground"
      />
      <div class="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
        <kbd class="hidden sm:inline-block text-[9px] font-mono bg-white/10 text-muted-foreground px-1.5 py-0.5 rounded border border-white/10">
          ESC
        </kbd>
      </div>
    </div>
  </div>

  {#if query.trim().length > 1}
    <div class="pt-3 space-y-4 border-t border-white/10 mt-1">
      {#if tracks.length > 0}
        <div>
          <h5 class="text-[10px] font-mono font-bold text-muted-foreground uppercase mb-2 flex items-center gap-1.5">
            <Music2 class="h-3 w-3 text-secondary" /> Matching Tracks
          </h5>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {#each tracks.slice(0, 4) as track (track.id)}
              {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
              {@const albumArt = track.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
              <div
                class="flex items-center gap-2.5 p-2 rounded-xl border transition-all liquid-glass-row {isThisPlaying
                  ? 'bg-primary/10 border-primary/40'
                  : 'border-white/5 hover:border-white/20'}"
              >
                <button
                  type="button"
                  onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                  aria-label="Preview {track.name}"
                  class="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-muted cursor-pointer shadow-sm group"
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
                      <Play class="h-3 w-3 text-white fill-white ml-0.5" />
                    {/if}
                  </div>
                </button>

                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                      class="text-xs font-semibold font-mono truncate leading-tight cursor-pointer hover:text-primary transition-colors text-foreground text-left"
                    >
                      {track.name}
                    </button>
                    <a
                      href={track.external_urls?.spotify || '#'}
                      target="_blank"
                      rel="noreferrer"
                      title="Open in Spotify"
                      class="text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                    >
                      <ExternalLink class="h-3 w-3" />
                    </a>
                  </div>
                  <p class="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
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
          <h5 class="text-[10px] font-mono font-bold text-muted-foreground uppercase mb-2 flex items-center gap-1.5">
            <User class="h-3 w-3 text-primary" /> Matching Artists
          </h5>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {#each artists.slice(0, 4) as artist (artist.id)}
              <div
                class="flex items-center gap-2.5 p-2 rounded-xl border border-white/5 bg-white/5 hover:border-primary/40 transition-colors liquid-glass-row"
              >
                <div class="h-10 w-10 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-muted">
                  <img
                    src={artist.images?.[0]?.url || FALLBACK_ARTIST_ART}
                    alt={artist.name}
                    class="h-full w-full object-cover"
                  />
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1">
                    <a
                      href={artist.external_urls?.spotify || '#'}
                      target="_blank"
                      rel="noreferrer"
                      class="text-xs font-semibold font-mono truncate leading-tight hover:text-primary transition-colors text-foreground"
                    >
                      {artist.name}
                    </a>
                    <a
                      href={artist.external_urls?.spotify || '#'}
                      target="_blank"
                      rel="noreferrer"
                      title="Open Artist on Spotify"
                      class="text-muted-foreground hover:text-foreground shrink-0 p-0.5"
                    >
                      <ExternalLink class="h-3 w-3" />
                    </a>
                  </div>
                  <p class="text-[10px] text-muted-foreground truncate font-mono mt-0.5 capitalize">
                    {artist.genres?.[0] || 'Artist'}
                  </p>
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}

      {#if tracks.length === 0 && artists.length === 0 && !isLoading}
        <p class="text-xs font-mono text-center text-muted-foreground py-2">
          No results found for "{query}"
        </p>
      {/if}
    </div>
  {/if}
</GlassCard>
