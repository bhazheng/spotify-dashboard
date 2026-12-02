<script lang="ts">
  import {
    CalendarDays,
    CheckCircle2,
    Clock,
    Disc3,
    ExternalLink,
    FastForward,
    Loader2,
    Pause,
    Play,
    Trophy,
    Volume2
  } from 'lucide-svelte';
  import { ApiError, spotifyApi, vaultApi } from '$lib/api/client';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Button, Drawer, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, TrackDiveResult } from '$lib/types';
  import ProgressionTimelineChart from './ProgressionTimelineChart.svelte';

  interface Props {
    selectedTrack: { name: string; artist: string; uri?: string } | null;
    userId?: string;
    dateRange?: DateRangeFilter | null;
    onclose?: () => void;
  }

  let {
    selectedTrack = null,
    userId = undefined,
    dateRange = null,
    onclose
  }: Props = $props();

  let data = $state<(TrackDiveResult & { id?: string }) | null>(null);
  let isLoading = $state(false);
  let errorObj = $state<{ statusCode: number; message: string } | null>(null);

  let isOpen = $derived(Boolean(selectedTrack));

  let spotifyTrackId = $derived.by(() => {
    const rawUri = data?.spotifyUri || selectedTrack?.uri || '';
    const cleanId = rawUri.replace('spotify:track:', '').trim();
    if (cleanId.length === 22 && !cleanId.startsWith('local:')) return cleanId;
    if (data?.id && data.id.length === 22) return data.id;
    return null;
  });

  let audioKey = $derived(
    data?.spotifyUri || selectedTrack?.uri || `${selectedTrack?.artist}:::${selectedTrack?.name}`
  );
  let isPlayingThis = $derived(audioStore.isPlaying && audioStore.playingTrackId === audioKey);

  async function loadTrackDive(track: { name: string; artist: string; uri?: string }) {
    isLoading = true;
    errorObj = null;
    data = null;

    try {
      const uid = userId || authStore.user?.id || authStore.user?.email || undefined;
      const result = await vaultApi.getTrackDive({
        trackName: track.name,
        artistName: track.artist,
        id: track.uri,
        userId: uid
      });
      data = result;
      isLoading = false;

      const initialUri = track.uri || result?.spotifyUri || '';
      const cleanId = initialUri.replace('spotify:track:', '').trim();
      const needsEnrichment =
        !initialUri ||
        initialUri.startsWith('local:') ||
        cleanId.length !== 22 ||
        !result?.albumImageUrl ||
        !result?.audioPreviewUrl;

      if (needsEnrichment) {
        const apiData = await spotifyApi.getTrackPreview(
          cleanId.length === 22 && !cleanId.startsWith('local:')
            ? { id: cleanId }
            : { track: track.name, artist: track.artist }
        );
        if (apiData && selectedTrack?.name === track.name) {
          data = {
            ...(result || {
              name: track.name,
              artist: track.artist,
              albumName: 'Unknown Album',
              albumImageUrl: null,
              audioPreviewUrl: null,
              spotifyUri: track.uri || '',
              totalPlays: 0,
              totalMs: 0,
              firstPlayed: 'Unknown',
              lastPlayed: 'Unknown',
              skips: 0,
              completions: 0,
              skipRate: 0,
              completionRate: 0,
              progressionTimeline: []
            }),
            id: apiData.id || data?.id,
            albumImageUrl: apiData.albumImageUrl || result?.albumImageUrl || null,
            audioPreviewUrl: apiData.audioPreviewUrl || result?.audioPreviewUrl || null,
            albumName:
              result?.albumName && result.albumName !== 'Unknown Album'
                ? result.albumName
                : apiData.albumName || result?.albumName || 'Unknown Album',
            spotifyUri:
              apiData.spotifyUri && !apiData.spotifyUri.startsWith('local:')
                ? apiData.spotifyUri
                : result?.spotifyUri || apiData.spotifyUri || ''
          };
        }
      }
    } catch (err) {
      errorObj = {
        statusCode: err instanceof ApiError ? err.statusCode : 500,
        message: err instanceof Error ? err.message : 'Failed to load track deep dive'
      };
      isLoading = false;
    }
  }

  $effect(() => {
    void dateRange?.start;
    void dateRange?.end;
    if (selectedTrack) {
      void loadTrackDive(selectedTrack);
    } else {
      data = null;
      errorObj = null;
    }
  });
</script>

<Drawer open={isOpen} widthClass="max-w-3xl" onclose={() => onclose?.()}>
  {#snippet header()}
    <div class="flex items-center gap-4 min-w-0">
      <div class="relative h-14 w-14 sm:h-16 sm:w-16 rounded-xl overflow-hidden bg-black/50 border border-white/15 shrink-0 flex items-center justify-center group">
        {#if data?.albumImageUrl}
          <img src={data.albumImageUrl} alt={selectedTrack?.name || 'Track'} class="h-full w-full object-cover" />
        {:else}
          <Disc3 class="h-7 w-7 text-accent/60" />
        {/if}

        <button
          type="button"
          onclick={() => audioStore.toggleTrack(audioKey, data?.audioPreviewUrl)}
          aria-label={isPlayingThis ? 'Pause preview' : 'Play preview'}
          class="absolute inset-0 bg-black/50 hover:bg-black/65 transition-colors flex items-center justify-center text-primary cursor-pointer"
        >
          {#if isPlayingThis}
            <Pause class="h-6 w-6" />
          {:else}
            <Play class="h-6 w-6 ml-0.5" />
          {/if}
        </button>
      </div>

      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-lg sm:text-xl font-mono font-bold text-primary truncate">
            {selectedTrack?.name}
          </h2>
          {#if isLoading}
            <Loader2 class="h-4 w-4 animate-spin text-muted-foreground" />
          {/if}
        </div>
        <p class="text-xs sm:text-sm font-mono text-muted-foreground truncate mt-0.5">
          {selectedTrack?.artist} {data?.albumName ? `• ${data.albumName}` : ''}
        </p>

        {#if spotifyTrackId}
          <a
            href="https://open.spotify.com/track/{spotifyTrackId}"
            target="_blank"
            rel="noreferrer"
            class="inline-flex items-center gap-1.5 text-[9px] font-mono pill-active px-2 py-0.5 rounded-md mt-2 hover:opacity-90"
          >
            <span>Open in Spotify</span>
            <ExternalLink class="h-2.5 w-2.5" />
          </a>
        {/if}
      </div>
    </div>
  {/snippet}

  <div class="space-y-6">
    {#if spotifyTrackId}
      <div class="rounded-xl overflow-hidden border border-white/10 bg-black/50">
        <iframe
          src="https://open.spotify.com/embed/track/{spotifyTrackId}?utm_source=generator&theme=0"
          width="100%"
          height="152"
          frameborder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          class="w-full"
          title="Spotify Embed Player - {selectedTrack?.name}"
        ></iframe>
      </div>
    {:else}
      <div class="p-3 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
          <Volume2 class="h-4 w-4 text-primary" />
          <span>{data?.audioPreviewUrl ? '30-second Official Spotify Audio Snippet' : 'Audio Preview Deck'}</span>
        </div>
        <Button
          size="sm"
          variant="primary"
          onclick={() => audioStore.toggleTrack(audioKey, data?.audioPreviewUrl)}
        >
          {#if isPlayingThis}
            <Pause class="h-3.5 w-3.5" />
            <span>Pause</span>
          {:else}
            <Play class="h-3.5 w-3.5" />
            <span>Play Preview</span>
          {/if}
        </Button>
      </div>
    {/if}

    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error="Track Dive Failed"
        message={errorObj.message}
        endpoint="/api/vault/track-dive"
        onRetry={() => selectedTrack && loadTrackDive(selectedTrack)}
      />
    {:else if isLoading && !data}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Skeleton class="h-20 w-full rounded-xl" />
        <Skeleton class="h-20 w-full rounded-xl" />
        <Skeleton class="h-20 w-full rounded-xl" />
        <Skeleton class="h-20 w-full rounded-xl" />
      </div>
      <Skeleton class="h-48 w-full rounded-xl" />
    {:else if data}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Trophy class="h-3 w-3 text-primary" /> Total Streams
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-foreground">
            {formatNumber(data.totalPlays)} plays
          </p>
        </div>

        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Clock class="h-3 w-3 text-accent" /> Total Time
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-foreground">
            {formatHours(data.totalMs)} Hours
          </p>
        </div>

        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <CheckCircle2 class="h-3 w-3 text-[#b8bb26]" /> Completion Rate
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-[#b8bb26]">
            {data.completionRate ?? Math.max(0, 100 - (data.skipRate || 0))}%
          </p>
          <span class="text-[9px] font-mono text-muted-foreground">
            {formatNumber(data.completions)} full plays
          </span>
        </div>

        <div class="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <FastForward class="h-3 w-3 text-destructive" /> Skip Rate
          </span>
          <p class="text-base sm:text-lg font-mono font-bold text-destructive">
            {data.skipRate}%
          </p>
          <span class="text-[9px] font-mono text-muted-foreground">
            {formatNumber(data.skips)} skips
          </span>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 text-[11px] font-mono">
        <div class="p-3 rounded-xl bg-black/25 border border-white/5 flex items-center gap-2">
          <CalendarDays class="h-3.5 w-3.5 text-secondary shrink-0" />
          <span class="text-muted-foreground">First Played: <strong class="text-foreground">{data.firstPlayed}</strong></span>
        </div>
        <div class="p-3 rounded-xl bg-black/25 border border-white/5 flex items-center gap-2">
          <CalendarDays class="h-3.5 w-3.5 text-accent shrink-0" />
          <span class="text-muted-foreground">Latest Play: <strong class="text-foreground">{data.lastPlayed}</strong></span>
        </div>
      </div>

      <ProgressionTimelineChart
        points={data.progressionTimeline || []}
        title="Monthly Listening Progression"
        subtitle="First: {data.firstPlayed} • Latest: {data.lastPlayed}"
        strokeColor="#fabd2f"
        gradientId="trackDiveGrad"
      />
    {/if}
  </div>
</Drawer>
