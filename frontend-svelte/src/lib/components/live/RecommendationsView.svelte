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

<GlassCard padding="md" class="border border-white/10 shadow-lg overflow-hidden">
  <div class="pb-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-foreground">
        <Compass class="h-4 w-4 text-accent" />
        <span>Smart Recommendations</span>
        {#if isLoading}
          <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
        {/if}
      </h3>
      <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
        Algorithmic track discovery seeded by your current rotation (Max catalog depth)
      </p>
    </div>
    <div class="flex items-center gap-2">
      <Badge variant="primary" class="text-[8px]">{recommendedTracks.length} tracks</Badge>
      <Badge variant="primary" class="text-[8px]">/v1/recommendations</Badge>
    </div>
  </div>

  <div class="pt-3">
    <div class="max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
      {#if !isLoading && recommendedTracks.length === 0}
        <div class="py-10 text-center text-xs font-mono text-muted-foreground">
          Connect Spotify with an active top rotation to unlock tailored track recommendations.
        </div>
      {:else}
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
          {#each recommendedTracks as track, idx (`${track.id}-${idx}`)}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track.id}
            {@const albumArt = track.album?.images?.[0]?.url || FALLBACK_ART}
            <div
              class="flex items-center gap-2.5 p-2 rounded-xl border transition-all liquid-glass-row group {isThisPlaying
                ? 'bg-accent/15 border-accent/40'
                : 'border-white/5 hover:border-accent/30'}"
            >
              <button
                type="button"
                onclick={() => audioStore.toggleTrack(track.id, track.preview_url)}
                aria-label="Preview {track.name}"
                class="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-muted cursor-pointer shadow-sm"
              >
                <img
                  src={albumArt}
                  alt={track.name}
                  class="h-full w-full object-cover group-hover:scale-105 transition-transform"
                />
                <div
                  class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity {isThisPlaying
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'}"
                >
                  {#if isThisPlaying}
                    <div class="flex items-end gap-0.5 h-3">
                      <span class="w-0.5 bg-accent animate-eq-1"></span>
                      <span class="w-0.5 bg-accent animate-eq-2"></span>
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
                    class="font-semibold font-mono text-xs truncate transition-colors leading-tight cursor-pointer text-left {isThisPlaying
                      ? 'text-accent font-bold'
                      : 'text-foreground group-hover:text-accent'}"
                  >
                    {track.name}
                  </button>
                  <a
                    href={track.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="Open on Spotify"
                    class="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-0.5"
                  >
                    <ExternalLink class="h-3 w-3" />
                  </a>
                </div>
                <div class="flex items-center justify-between gap-1 mt-0.5">
                  <p class="text-[10px] text-muted-foreground truncate font-mono">
                    {track.artists?.map((a) => a.name).join(', ')}
                  </p>
                  <span class="text-[9px] font-mono text-muted-foreground/80 shrink-0">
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
