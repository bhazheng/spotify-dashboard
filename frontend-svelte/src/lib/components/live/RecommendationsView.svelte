<script lang="ts">
  import { untrack } from 'svelte';
  import { Compass, ExternalLink, Play } from 'lucide-svelte';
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
  import type { SpotifyTrack } from '$lib/types';

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300';

  let recommendedTracks = $state<SpotifyTrack[]>([]);
  let isLoading = $state(true);

  async function loadRecommendations() {
    if (!authStore.authenticated) return;
    isLoading = true;
    try {
      const topTracks = await spotifyApi.getTopTracks('short_term', 10, authStore.accessToken);
      const seedArtist = topTracks[0]?.artists?.[0]?.name;
      const res = await spotifyApi.getRecommendations(seedArtist, authStore.accessToken);
      recommendedTracks = res.tracks || [];
    } catch {
      recommendedTracks = [];
    } finally {
      isLoading = false;
    }
  }

  $effect(() => {
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadRecommendations();
    });
  });

  let splitIndex = $derived(Math.ceil(recommendedTracks.length / 2));
  let leftColumnTracks = $derived(recommendedTracks.slice(0, splitIndex));
  let rightColumnTracks = $derived(recommendedTracks.slice(splitIndex));
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="overflow-hidden space-y-5">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="softBurst" size={44} tone="tertiary">
        <Compass class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Smart Recommendations
        </h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          Tailored track discovery seeded by your current rotation
        </p>
      </div>
    </div>

    <Badge variant="tertiary" class="px-3 py-1">
      <span class="font-mono tabular-nums">{recommendedTracks.length}</span>
      <span>tracks</span>
    </Badge>
  </div>

  {#if isLoading}
    <div class="py-12 flex items-center justify-center">
      <M3LoadingIndicator size="md" label="Curating recommendations..." />
    </div>
  {:else if recommendedTracks.length === 0}
    <div class="py-10 text-center type-body-medium text-on-surface-variant">
      Connect Spotify with an active top rotation to unlock tailored track recommendations.
    </div>
  {:else}
    <div class="max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {#each [leftColumnTracks, rightColumnTracks] as column, colIdx (colIdx)}
          {#if column.length > 0}
            <M3ListGroup>
              {#each column as track, idx (`${track.id}-${colIdx}-${idx}`)}
                {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
                {@const albumArt = track.album?.images?.[0]?.url || FALLBACK_ART}
                <M3ListItem active={isThisPlaying} class="group">
                  {#snippet leading()}
                    <button
                      type="button"
                      onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                      aria-label="Preview {track.name}"
                      class="relative shrink-0 cursor-pointer group/art"
                    >
                      <M3Shape
                        shape={colIdx === 0 && idx === 0 ? 'cookie7' : 'squircle'}
                        size={42}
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
                              <span class="w-0.5 bg-tertiary animate-eq-1"></span>
                              <span class="w-0.5 bg-tertiary animate-eq-2"></span>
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
                      class="type-title-medium truncate transition-colors {isThisPlaying
                        ? 'text-on-secondary-container font-bold'
                        : 'text-on-surface group-hover:text-tertiary'}"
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
                    <span class="text-xs font-mono tabular-nums text-on-surface-variant shrink-0">
                      {formatDuration(track.duration_ms || 0)}
                    </span>
                  {/snippet}
                </M3ListItem>
              {/each}
            </M3ListGroup>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
</M3Card>
