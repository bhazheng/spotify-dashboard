<script lang="ts">
  import { ExternalLink, Heart, Loader2, Play, UserCheck } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatDuration } from '$lib/utils/format';
  import { Badge, GlassCard } from '$lib/components/ui';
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
    void authStore.authenticated;
    loadLibrary();
  });
</script>

<div class="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
  <!-- Liked / Saved Songs -->
  <GlassCard padding="md" class="border border-white/10 shadow-lg overflow-hidden">
    <div class="pb-3 border-b border-white/10 flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-destructive">
          <Heart class="h-4 w-4 fill-destructive" />
          <span>Liked Songs Collection</span>
          {#if loadingSaved}
            <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
          {/if}
        </h3>
        <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
          {savedTotal ? `${savedTotal} saved tracks` : 'Saved library tracks'}
        </p>
      </div>
      <Badge variant="destructive" class="text-[8px]">/v1/me/tracks</Badge>
    </div>

    <div class="pt-3">
      <div class="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
        <span class="w-4 text-center">#</span>
        <span class="flex-1 min-w-0">Track &amp; Artist</span>
        <span class="w-12 text-right shrink-0">Time</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
        {#if savedTracks.length === 0 && !loadingSaved}
          <div class="py-12 text-center space-y-2 text-muted-foreground font-mono text-xs">
            <p class="font-bold text-foreground">No liked songs found in library.</p>
            <p class="text-[10px] text-muted-foreground/70">
              Like any song on Spotify to see your personal collection appear here.
            </p>
          </div>
        {:else}
          {#each savedTracks as item, idx (`${item.track?.id || 'saved'}-${idx}`)}
            {@const track = item.track}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track?.id}
            {@const albumCover = track?.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
            <div
              class="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group {isThisPlaying
                ? 'bg-destructive/15 border border-destructive/40'
                : ''}"
            >
              <div class="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-destructive transition-colors shrink-0">
                {idx + 1}
              </div>

              <button
                type="button"
                onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                aria-label="Preview {track?.name}"
                class="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm cursor-pointer"
              >
                <img
                  src={albumCover}
                  alt={track?.name}
                  class="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                />
                <div
                  class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity {isThisPlaying
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'}"
                >
                  {#if isThisPlaying}
                    <div class="flex items-end gap-0.5 h-3">
                      <span class="w-0.5 bg-destructive animate-eq-1"></span>
                      <span class="w-0.5 bg-destructive animate-eq-2"></span>
                    </div>
                  {:else}
                    <Play class="h-3.5 w-3.5 text-white fill-white ml-0.5" />
                  {/if}
                </div>
              </button>

              <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
                <div class="flex flex-col min-w-0">
                  <button
                    type="button"
                    onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                    class="font-mono text-xs sm:text-sm font-medium truncate cursor-pointer transition-colors text-left {isThisPlaying
                      ? 'text-destructive font-bold'
                      : 'text-foreground group-hover:text-destructive'}"
                  >
                    {track?.name}
                  </button>
                  <p class="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                    {track?.artists?.map((a) => a.name).join(', ')}
                  </p>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <a
                    href={track?.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="Play on Spotify"
                    class="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                  <span class="text-[10px] sm:text-xs font-mono text-muted-foreground w-12 text-right">
                    {formatDuration(track?.duration_ms || 0)}
                  </span>
                </div>
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </div>
  </GlassCard>

  <!-- Followed Artists -->
  <GlassCard padding="md" class="border border-white/10 shadow-lg overflow-hidden">
    <div class="pb-3 border-b border-white/10 flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-primary">
          <UserCheck class="h-4 w-4" />
          <span>Followed Artists</span>
          {#if loadingArtists}
            <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
          {/if}
        </h3>
        <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
          {followedTotal ? `${followedTotal} creators followed` : 'Creators you follow'}
        </p>
      </div>
      <Badge variant="primary" class="text-[8px]">/v1/me/following</Badge>
    </div>

    <div class="pt-3">
      <div class="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
        <span class="w-4 text-center">#</span>
        <span class="flex-1 min-w-0">Artist</span>
        <span class="w-20 text-right shrink-0">Followers</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
        {#if followedArtists.length === 0 && !loadingArtists}
          <div class="py-12 text-center text-xs font-mono text-muted-foreground">
            No followed artists found.
          </div>
        {:else}
          {#each followedArtists as artist, idx (`${artist.id || 'artist'}-${idx}`)}
            {@const artistImage = artist.images?.[0]?.url || FALLBACK_ARTIST_ART}
            <div class="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group">
              <div class="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                {idx + 1}
              </div>

              <div class="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm">
                <img
                  src={artistImage}
                  alt={artist.name}
                  class="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                />
              </div>

              <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
                <div class="flex flex-col min-w-0">
                  <a
                    href={artist.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    class="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-primary transition-colors text-foreground"
                  >
                    {artist.name}
                  </a>
                  <p class="text-[10px] sm:text-xs font-mono text-muted-foreground capitalize truncate mt-0.5">
                    {artist.genres?.[0] || 'Artist'}
                  </p>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <a
                    href={artist.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="View Artist Profile"
                    class="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                  <span class="text-[10px] sm:text-xs font-mono text-muted-foreground w-20 text-right">
                    {(artist.followers?.total || 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </div>
  </GlassCard>
</div>
