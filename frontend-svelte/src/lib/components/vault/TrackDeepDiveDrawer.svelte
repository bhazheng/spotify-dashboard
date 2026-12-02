<script lang="ts">
  import {
    CalendarDays,
    CheckCircle2,
    Clock,
    Disc3,
    ExternalLink,
    FastForward,
    Pause,
    Play,
    Trophy,
    Volume2
  } from 'lucide-svelte';
  import { ApiError, spotifyApi, vaultApi } from '$lib/api/client';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    Button,
    Drawer,
    M3Card,
    M3LoadingIndicator,
    M3Shape,
    Skeleton
  } from '$lib/components/ui';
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
      <div class="relative shrink-0 group">
        <M3Shape
          shape="squircle"
          src={data?.albumImageUrl || undefined}
          alt={selectedTrack?.name || 'Track'}
          size={60}
          tone="tertiary"
        >
          <Disc3 class="h-7 w-7" />
        </M3Shape>

        <button
          type="button"
          onclick={() => audioStore.toggleTrack(audioKey, data?.audioPreviewUrl)}
          aria-label={isPlayingThis ? 'Pause preview' : 'Play preview'}
          class="absolute inset-0 rounded-2xl bg-surface-container-lowest/60 hover:bg-surface-container-lowest/75 transition-colors flex items-center justify-center text-primary cursor-pointer"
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
          <h2 class="type-headline-small text-on-surface truncate">
            {selectedTrack?.name}
          </h2>
          {#if isLoading}
            <M3LoadingIndicator size="sm" contained={false} />
          {/if}
        </div>
        <p class="type-body-medium text-xs sm:text-sm text-on-surface-variant truncate mt-0.5">
          {selectedTrack?.artist} {data?.albumName ? `• ${data.albumName}` : ''}
        </p>

        {#if spotifyTrackId}
          <a
            href="https://open.spotify.com/track/{spotifyTrackId}"
            target="_blank"
            rel="noreferrer"
            class="inline-flex items-center gap-1.5 text-[11px] bg-primary text-on-primary font-semibold px-3 py-1 rounded-full mt-2 hover:opacity-90 transition-opacity"
          >
            <span>Open in Spotify</span>
            <ExternalLink class="h-3 w-3" />
          </a>
        {/if}
      </div>
    </div>
  {/snippet}

  <div class="space-y-6">
    {#if spotifyTrackId}
      <div class="rounded-[24px] overflow-hidden bg-surface-container-lowest">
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
      <M3Card variant="elevated" radius="lg" padding="sm" class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-xs text-on-surface-variant">
          <Volume2 class="h-4 w-4 text-primary" />
          <span>{data?.audioPreviewUrl ? '30-second Spotify Audio Preview' : 'Audio Preview'}</span>
        </div>
        <Button
          size="sm"
          variant="filled"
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
      </M3Card>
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
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
        <Skeleton class="h-20 w-full rounded-[20px]" />
      </div>
      <Skeleton class="h-48 w-full rounded-[20px]" />
    {:else if data}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <M3Card variant="tonal-secondary" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-secondary-container/80 flex items-center gap-1.5">
            <Trophy class="h-3.5 w-3.5" /> Total Streams
          </span>
          <p class="type-title-large tabular-nums text-on-secondary-container">
            {formatNumber(data.totalPlays)} plays
          </p>
        </M3Card>

        <M3Card variant="tonal-tertiary" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-tertiary-container/80 flex items-center gap-1.5">
            <Clock class="h-3.5 w-3.5" /> Total Time
          </span>
          <p class="type-title-large tabular-nums text-on-tertiary-container">
            {formatHours(data.totalMs)} Hours
          </p>
        </M3Card>

        <M3Card variant="tonal-primary" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-primary-container/80 flex items-center gap-1.5">
            <CheckCircle2 class="h-3.5 w-3.5" /> Completion
          </span>
          <p class="type-title-large tabular-nums text-on-primary-container">
            {data.completionRate ?? Math.max(0, 100 - (data.skipRate || 0))}%
          </p>
          <span class="text-[10px] tabular-nums text-on-primary-container/80 block">
            {formatNumber(data.completions)} full plays
          </span>
        </M3Card>

        <M3Card variant="elevated" radius="lg" padding="sm" class="space-y-1">
          <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
            <FastForward class="h-3.5 w-3.5 text-error" /> Skip Rate
          </span>
          <p class="type-title-large tabular-nums text-error">
            {data.skipRate}%
          </p>
          <span class="text-[10px] tabular-nums text-on-surface-variant block">
            {formatNumber(data.skips)} skips
          </span>
        </M3Card>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex items-center gap-2.5">
          <CalendarDays class="h-4 w-4 text-secondary shrink-0" />
          <span class="text-on-surface-variant">First Played: <strong class="text-on-surface tabular-nums">{data.firstPlayed}</strong></span>
        </M3Card>
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex items-center gap-2.5">
          <CalendarDays class="h-4 w-4 text-tertiary shrink-0" />
          <span class="text-on-surface-variant">Latest Play: <strong class="text-on-surface tabular-nums">{data.lastPlayed}</strong></span>
        </M3Card>
      </div>

      <ProgressionTimelineChart
        points={data.progressionTimeline || []}
        title="Monthly Listening Progression"
        subtitle="First: {data.firstPlayed} • Latest: {data.lastPlayed}"
        strokeColor="var(--chart-1)"
        gradientId="trackDiveGrad"
      />
    {/if}
  </div>
</Drawer>
