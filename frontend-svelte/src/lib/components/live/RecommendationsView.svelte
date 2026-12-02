<script lang="ts">
  import { Compass, ExternalLink, Loader2, Play } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatDuration } from '$lib/utils/format';
  import { Badge, GlassCard } from '$lib/components/ui';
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
    void authStore.authenticated;
    loadRecommendations();
  });
</script>

<GlassCard padding="md" class="overflow-hidden">
  <div class="pb-3.5 border-b border-outline-variant/40 flex flex-wrap items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-2xl bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0">
        <Compass class="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
          <span>Smart Recommendations</span>
          {#if isLoading}
            <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
          {/if}
        </h3>
        <p class="text-xs font-sans text-on-surface-variant mt-0.5">
          Algorithmic track discovery seeded by your current rotation (max catalog depth)
        </p>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <Badge variant="primary" class="font-mono tabular-nums text-[9px]">{recommendedTracks.length} tracks</Badge>
      <Badge variant="accent" class="font-mono text-[8px]">/v1/recommendations</Badge>
    </div>
  </div>

  <div class="pt-4">
    <div class="max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
      {#if !isLoading && recommendedTracks.length === 0}
        <div class="py-10 text-center text-xs font-sans text-on-surface-variant">
          Connect Spotify with an active top rotation to unlock tailored track recommendations.
        </div>
      {:else}
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {#each recommendedTracks as track, idx (`${track.id}-${idx}`)}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
            {@const albumArt = track.album?.images?.[0]?.url || FALLBACK_ART}
            <div
              class="flex items-center gap-2.5 p-2.5 rounded-2xl border transition-all liquid-glass-row group {isThisPlaying
                ? 'bg-tertiary-container/45 border-tertiary/50'
                : 'bg-surface-container-low/70 border-outline-variant/30 hover:border-tertiary/40'}"
            >
              <button
                type="button"
                onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                aria-label="Preview {track.name}"
                class="relative h-10 w-10 rounded-xl overflow-hidden shrink-0 border border-outline-variant/50 bg-surface-container-high cursor-pointer shadow-sm"
              >
                <img
                  src={albumArt}
                  alt={track.name}
                  class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div
                  class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity {isThisPlaying
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'}"
                >
                  {#if isThisPlaying}
                    <div class="flex items-end gap-0.5 h-3">
                      <span class="w-0.5 bg-tertiary animate-eq-1"></span>
                      <span class="w-0.5 bg-tertiary animate-eq-2"></span>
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
                    class="font-semibold font-sans text-xs truncate transition-colors leading-tight cursor-pointer text-left {isThisPlaying
                      ? 'text-tertiary font-bold'
                      : 'text-on-surface group-hover:text-tertiary'}"
                  >
                    {track.name}
                  </button>
                  <a
                    href={track.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="Open on Spotify"
                    class="text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-1 rounded-full hover:bg-surface-container-highest"
                  >
                    <ExternalLink class="h-3 w-3" />
                  </a>
                </div>
                <div class="flex items-center justify-between gap-1 mt-0.5">
                  <p class="text-[11px] text-on-surface-variant truncate font-sans">
                    {track.artists?.map((a) => a.name).join(', ')}
                  </p>
                  <span class="text-[10px] font-mono tabular-nums text-on-surface-variant/85 shrink-0">
                    {formatDuration(track.duration_ms || 0)}
                  </span>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</GlassCard>
