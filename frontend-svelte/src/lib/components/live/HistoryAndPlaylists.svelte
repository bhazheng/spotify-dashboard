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
  <GlassCard padding="md" class="border border-white/10 shadow-lg overflow-hidden">
    <div class="pb-3 border-b border-white/10 flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-accent">
          <History class="h-4 w-4" />
          <span>Recently Played</span>
          {#if loadingRecent}
            <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
          {/if}
        </h3>
        <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
          Playback timeline (Click art for audio preview)
        </p>
      </div>
      <Badge variant="primary" class="text-[8px]">/v1/me/player/recently-played</Badge>
    </div>

    <div class="pt-3">
      <div class="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
        <span class="w-4 text-center">#</span>
        <span class="flex-1 min-w-0">Track &amp; Artist</span>
        <span class="w-16 text-right shrink-0">Played</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
        {#if recentTracks.length === 0 && !loadingRecent}
          <div class="py-12 text-center space-y-2 text-muted-foreground font-mono text-xs">
            <p class="font-bold text-foreground">No recent streams recorded.</p>
            <p class="text-[10px] text-muted-foreground/70">
              Play any song on your Spotify app to see your live listening history appear here.
            </p>
          </div>
        {:else}
          {#each recentTracks as item, idx (`${item.track?.id || 'track'}-${item.played_at || idx}`)}
            {@const track = item.track}
            {@const isThisPlaying = audioStore.isPlaying && audioStore.playingTrackId === track?.id}
            {@const coverUrl = track?.album?.images?.[0]?.url || FALLBACK_TRACK_ART}
            <div
              class="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group {isThisPlaying
                ? 'bg-accent/15 border border-accent/40'
                : ''}"
            >
              <div class="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-accent transition-colors shrink-0">
                {idx + 1}
              </div>

              <button
                type="button"
                onclick={() => track?.id && audioStore.toggleTrack(track.id, track.preview_url)}
                aria-label="Preview {track?.name}"
                class="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm cursor-pointer"
              >
                <img
                  src={coverUrl}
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
                      <span class="w-0.5 bg-accent animate-eq-1"></span>
                      <span class="w-0.5 bg-accent animate-eq-2"></span>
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
                      ? 'text-accent font-bold'
                      : 'text-foreground group-hover:text-accent'}"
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
                  <span class="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right truncate">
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
  <GlassCard padding="md" class="border border-white/10 shadow-lg overflow-hidden">
    <div class="pb-3 border-b border-white/10 flex items-center justify-between gap-2">
      <div>
        <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-primary">
          <ListMusic class="h-4 w-4" />
          <span>Your Playlists</span>
          {#if loadingPlaylists}
            <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
          {/if}
        </h3>
        <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
          Curated collections &amp; library mixtapes
        </p>
      </div>
      <Badge variant="primary" class="text-[8px]">/v1/me/playlists</Badge>
    </div>

    <div class="pt-3">
      <div class="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground/70 uppercase border-b border-white/5">
        <span class="w-4 text-center">#</span>
        <span class="flex-1 min-w-0">Playlist Name</span>
        <span class="w-16 text-right shrink-0">Tracks</span>
      </div>

      <div class="max-h-[490px] overflow-y-auto pr-1 custom-scrollbar mt-1 space-y-1">
        {#if playlists.length === 0 && !loadingPlaylists}
          <div class="py-12 text-center space-y-2 text-muted-foreground font-mono text-xs">
            <p class="font-bold text-foreground">No playlists found in your library.</p>
            <p class="text-[10px] text-muted-foreground/70">
              Create or follow a playlist on Spotify to see it listed here.
            </p>
          </div>
        {:else}
          {#each playlists as playlist, idx (`${playlist.id || 'playlist'}-${idx}`)}
            {@const playlistCover = playlist.images?.[0]?.url || FALLBACK_PLAYLIST_ART}
            {@const ownerName = playlist.owner?.display_name || 'Spotify'}
            {@const spotifyUrl = playlist.external_urls?.spotify || '#'}
            <div class="flex items-center gap-3 py-2 px-2 rounded-xl liquid-glass-row group">
              <div class="w-4 text-center font-mono text-xs text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                {idx + 1}
              </div>

              <div class="h-10 w-10 overflow-hidden shrink-0 bg-muted/80 relative rounded-lg border border-white/10 shadow-sm">
                <img
                  src={playlistCover}
                  alt={playlist.name || 'Playlist'}
                  class="h-full w-full object-cover group-hover:scale-105 transition-all duration-300"
                />
              </div>

              <div class="flex-1 min-w-0 flex items-center justify-between gap-3">
                <div class="flex flex-col min-w-0">
                  <a
                    href={spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    class="font-mono text-xs sm:text-sm font-medium truncate group-hover:text-primary transition-colors text-foreground"
                  >
                    {playlist.name || 'Untitled Playlist'}
                  </a>
                  <p class="text-[10px] text-muted-foreground truncate font-mono mt-0.5">
                    {ownerName}
                  </p>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <a
                    href={spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Open on Spotify"
                    class="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity p-1"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                  <span class="text-[10px] sm:text-xs font-mono text-muted-foreground w-16 text-right">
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
