<script lang="ts">
  import { ExternalLink, History, ListMusic, Loader2, Play } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { timeAgo } from '$lib/utils/format';
  import { Badge, GlassCard } from '$lib/components/ui';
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
    void authStore.authenticated;
    loadHistoryAndPlaylists();
  });
</script>

<div class="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
  <!-- Recently Played History -->
  <GlassCard padding="md" class="overflow-hidden">
    <div class="pb-3.5 border-b border-outline-variant/40 flex items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-2xl bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0">
          <History class="h-4.5 w-4.5" />
        </div>
        <div>
          <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
            <span>Recently Played</span>
            {#if loadingRecent}
              <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
            {/if}
          </h3>
          <p class="text-xs font-sans text-on-surface-variant mt-0.5">
            Playback timeline (click art for audio preview)
          </p>
        </div>
      </div>
      <Badge variant="accent" class="font-mono text-[8px]">/v1/me/player/recently-played</Badge>
    </div>

    <div class="pt-3.5">
      <div class="flex items-center gap-3 px-2.5 pb-2 text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/30">
        <span class="w-5 text-center">#</span>
        <span class="flex-1 min-w-0">Track &amp; Artist</span>
        <span class="w-16 text-right shrink-0">Played</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1.5 space-y-1">
        {#if recentTracks.length === 0 && !loadingRecent}
          <div class="py-12 text-center space-y-2 text-on-surface-variant font-sans text-xs">
            <p class="font-bold text-on-surface">No recent streams recorded.</p>
            <p class="text-[11px] text-on-surface-variant/80">
              Play any song on your Spotify app to see your live listening history appear here.
            </p>
          </div>
        {:else}
          {#each recentTracks as item, idx (`${item.track?.id || 'track'}-${item.played_at || idx}`)}
            {@const track = item.track}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track?.id}
            {@const coverUrl = track?.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
            <div
              class="flex items-center gap-3 py-2 px-2.5 rounded-2xl liquid-glass-row group {isThisPlaying
                ? 'bg-tertiary-container/45 border border-tertiary/45'
                : 'border border-transparent'}"
            >
              <div class="w-5 text-center font-mono tabular-nums text-xs text-on-surface-variant group-hover:text-tertiary transition-colors shrink-0">
                {idx + 1}
              </div>

              <button
                type="button"
                onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                aria-label="Preview {track?.name}"
                class="h-10 w-10 overflow-hidden shrink-0 bg-surface-container-high relative rounded-xl border border-outline-variant/50 shadow-sm cursor-pointer"
              >
                <img
                  src={coverUrl}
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
                      <span class="w-0.5 bg-tertiary animate-eq-1"></span>
                      <span class="w-0.5 bg-tertiary animate-eq-2"></span>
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
                      ? 'text-tertiary font-bold'
                      : 'text-on-surface group-hover:text-tertiary'}"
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
                  <span class="text-[11px] font-mono tabular-nums text-on-surface-variant w-16 text-right truncate">
                    {timeAgo(item.played_at)}
                  </span>
                </div>
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </div>
  </GlassCard>

  <!-- User Playlists -->
  <GlassCard padding="md" class="overflow-hidden">
    <div class="pb-3.5 border-b border-outline-variant/40 flex items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
          <ListMusic class="h-4.5 w-4.5" />
        </div>
        <div>
          <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
            <span>Your Playlists</span>
            {#if loadingPlaylists}
              <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
            {/if}
          </h3>
          <p class="text-xs font-sans text-on-surface-variant mt-0.5">
            Curated collections &amp; library mixtapes
          </p>
        </div>
      </div>
      <Badge variant="primary" class="font-mono text-[8px]">/v1/me/playlists</Badge>
    </div>

    <div class="pt-3.5">
      <div class="flex items-center gap-3 px-2.5 pb-2 text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/30">
        <span class="w-5 text-center">#</span>
        <span class="flex-1 min-w-0">Playlist Name</span>
        <span class="w-16 text-right shrink-0">Tracks</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1.5 space-y-1">
        {#if playlists.length === 0 && !loadingPlaylists}
          <div class="py-12 text-center space-y-2 text-on-surface-variant font-sans text-xs">
            <p class="font-bold text-on-surface">No playlists found in your library.</p>
            <p class="text-[11px] text-on-surface-variant/80">
              Create or follow a playlist on Spotify to see it listed here.
            </p>
          </div>
        {:else}
          {#each playlists as playlist, idx (`${playlist.id || 'playlist'}-${idx}`)}
            {@const playlistCover = playlist.images?.[0]?.url || FALLBACK_PLAYLIST_ART}
            {@const ownerName = playlist.owner?.display_name || 'Spotify'}
            {@const spotifyUrl = playlist.external_urls?.spotify || '#'}
            <div class="flex items-center gap-3 py-2 px-2.5 rounded-2xl liquid-glass-row group">
              <div class="w-5 text-center font-mono tabular-nums text-xs text-on-surface-variant group-hover:text-primary transition-colors shrink-0">
                {idx + 1}
              </div>

              <div class="h-10 w-10 overflow-hidden shrink-0 bg-surface-container-high relative rounded-xl border border-outline-variant/50 shadow-sm">
                <img
                  src={playlistCover}
                  alt={playlist.name || 'Playlist'}
                  class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>

              <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
                <div class="flex flex-col min-w-0">
                  <a
                    href={spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    class="font-sans text-xs sm:text-sm font-semibold truncate group-hover:text-primary transition-colors text-on-surface"
                  >
                    {playlist.name || 'Untitled Playlist'}
                  </a>
                  <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5">
                    {ownerName}
                  </p>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <a
                    href={spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Open on Spotify"
                    class="text-on-surface-variant hover:text-on-surface opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full hover:bg-surface-container-highest"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                  <span class="text-xs font-mono tabular-nums text-on-surface-variant w-16 text-right">
                    {playlist.tracks?.total || 0}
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
