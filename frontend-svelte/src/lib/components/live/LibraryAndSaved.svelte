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
  <GlassCard padding="md" class="overflow-hidden">
    <div class="pb-3.5 border-b border-outline-variant/40 flex items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-2xl bg-error-container text-on-error-container flex items-center justify-center shrink-0">
          <Heart class="h-4.5 w-4.5 fill-current" />
        </div>
        <div>
          <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
            <span>Liked Songs Collection</span>
            {#if loadingSaved}
              <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
            {/if}
          </h3>
          <p class="text-xs font-sans text-on-surface-variant mt-0.5">
            {savedTotal ? `${savedTotal} saved tracks` : 'Saved library tracks'}
          </p>
        </div>
      </div>
      <Badge variant="destructive" class="font-mono text-[8px]">/v1/me/tracks</Badge>
    </div>

    <div class="pt-3.5">
      <div class="flex items-center gap-3 px-2.5 pb-2 text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/30">
        <span class="w-5 text-center">#</span>
        <span class="flex-1 min-w-0">Track &amp; Artist</span>
        <span class="w-12 text-right shrink-0">Time</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1.5 space-y-1">
        {#if savedTracks.length === 0 && !loadingSaved}
          <div class="py-12 text-center space-y-2 text-on-surface-variant font-sans text-xs">
            <p class="font-bold text-on-surface">No liked songs found in library.</p>
            <p class="text-[11px] text-on-surface-variant/80">
              Like any song on Spotify to see your personal collection appear here.
            </p>
          </div>
        {:else}
          {#each savedTracks as item, idx (`${item.track?.id || 'saved'}-${idx}`)}
            {@const track = item.track}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track?.id}
            {@const albumCover = track?.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
            <div
              class="flex items-center gap-3 py-2 px-2.5 rounded-2xl liquid-glass-row group {isThisPlaying
                ? 'bg-error-container/45 border border-error/45'
                : 'border border-transparent'}"
            >
              <div class="w-5 text-center font-mono tabular-nums text-xs text-on-surface-variant group-hover:text-error transition-colors shrink-0">
                {idx + 1}
              </div>

              <button
                type="button"
                onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                aria-label="Preview {track?.name}"
                class="h-10 w-10 overflow-hidden shrink-0 bg-surface-container-high relative rounded-xl border border-outline-variant/50 shadow-sm cursor-pointer"
              >
                <img
                  src={albumCover}
                  alt={track?.name}
                  class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div
                  class="absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity {isThisPlaying
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'}"
                >
                  {#if isThisPlaying}
                    <div class="flex items-end gap-0.5 h-3">
                      <span class="w-0.5 bg-error animate-eq-1"></span>
                      <span class="w-0.5 bg-error animate-eq-2"></span>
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
                    class="font-sans text-xs sm:text-sm font-semibold truncate cursor-pointer transition-colors text-left {isThisPlaying
                      ? 'text-error font-bold'
                      : 'text-on-surface group-hover:text-error'}"
                  >
                    {track?.name}
                  </button>
                  <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5">
                    {track?.artists?.map((a) => a.name).join(', ')}
                  </p>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <a
                    href={track?.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="Play on Spotify"
                    class="text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full hover:bg-surface-container-highest"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                  <span class="text-xs font-mono tabular-nums text-on-surface-variant w-12 text-right">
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
  <GlassCard padding="md" class="overflow-hidden">
    <div class="pb-3.5 border-b border-outline-variant/40 flex items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
          <UserCheck class="h-4.5 w-4.5" />
        </div>
        <div>
          <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
            <span>Followed Artists</span>
            {#if loadingArtists}
              <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
            {/if}
          </h3>
          <p class="text-xs font-sans text-on-surface-variant mt-0.5">
            {followedTotal ? `${followedTotal} creators followed` : 'Creators you follow'}
          </p>
        </div>
      </div>
      <Badge variant="primary" class="font-mono text-[8px]">/v1/me/following</Badge>
    </div>

    <div class="pt-3.5">
      <div class="flex items-center gap-3 px-2.5 pb-2 text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/30">
        <span class="w-5 text-center">#</span>
        <span class="flex-1 min-w-0">Artist</span>
        <span class="w-20 text-right shrink-0">Followers</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1.5 space-y-1">
        {#if followedArtists.length === 0 && !loadingArtists}
          <div class="py-12 text-center text-xs font-sans text-on-surface-variant">
            No followed artists found.
          </div>
        {:else}
          {#each followedArtists as artist, idx (`${artist.id || 'artist'}-${idx}`)}
            {@const artistImage = artist.images?.[0]?.url || FALLBACK_ARTIST_ART}
            <div class="flex items-center gap-3 py-2 px-2.5 rounded-2xl liquid-glass-row group">
              <div class="w-5 text-center font-mono tabular-nums text-xs text-on-surface-variant group-hover:text-primary transition-colors shrink-0">
                {idx + 1}
              </div>

              <div class="h-10 w-10 overflow-hidden shrink-0 bg-surface-container-high relative rounded-full border border-outline-variant/50 shadow-sm">
                <img
                  src={artistImage}
                  alt={artist.name}
                  class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>

              <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
                <div class="flex flex-col min-w-0">
                  <a
                    href={artist.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    class="font-sans text-xs sm:text-sm font-semibold truncate group-hover:text-primary transition-colors text-on-surface"
                  >
                    {artist.name}
                  </a>
                  <p class="text-[11px] font-sans text-on-surface-variant capitalize truncate mt-0.5">
                    {artist.genres?.[0] || 'Artist'}
                  </p>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <a
                    href={artist.external_urls?.spotify || '#'}
                    target="_blank"
                    rel="noreferrer"
                    title="View Artist Profile"
                    class="text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full hover:bg-surface-container-highest"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                  <span class="text-xs font-mono tabular-nums text-on-surface-variant w-20 text-right">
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
