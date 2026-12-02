<script lang="ts">
  import { Clock, Disc3, Pause, Play } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { TrackSummary } from '$lib/types';

  interface Props {
    tracks?: TrackSummary[];
    loading?: boolean;
    sortBy?: 'plays' | 'ms';
    onsortchange?: (sort: 'plays' | 'ms') => void;
    onselect?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let {
    tracks = [],
    loading = false,
    sortBy = 'ms',
    onsortchange,
    onselect
  }: Props = $props();

  let showAll = $state(false);
  let limit = $state(10);
  let resolvedMeta = $state<Record<string, { imageUrl?: string; previewUrl?: string }>>({});
  const requestedTracks = new Set<string>();

  let displayedTracks = $derived(tracks.slice(0, showAll ? limit : 10));

  function trackKey(t: TrackSummary): string {
    return t.uri || `${t.artist}:::${t.name}`;
  }

  function toggleShowAll() {
    if (!showAll) {
      limit = 50;
      showAll = true;
    } else {
      limit = 10;
      showAll = false;
    }
  }

  function handleScroll(e: Event) {
    if (!showAll) return;
    const el = e.currentTarget as HTMLDivElement;
    if (el.scrollHeight - el.scrollTop <= el.clientHeight + 80) {
      limit = Math.min(limit + 50, tracks.length);
    }
  }

  async function enrichTrackVisual(track: TrackSummary, idx: number, immediate = false) {
    const key = trackKey(track);
    if ((track.albumImageUrl && track.audioPreviewUrl) || resolvedMeta[key] || requestedTracks.has(key)) {
      return;
    }
    requestedTracks.add(key);

    if (!immediate) {
      // Defer artwork/preview lookups slightly so analytics charts get full browser connection priority
      const delay = idx < 10 ? 1000 + idx * 180 : 1300 + Math.min(idx * 80, 2400);
      await new Promise((r) => setTimeout(r, delay));
    }

    try {
      const cleanId = (track.uri || '').replace('spotify:track:', '').trim();
      const params =
        cleanId.length === 22 && !cleanId.startsWith('local:')
          ? { id: cleanId }
          : { track: track.name, artist: track.artist };

      const payload = await spotifyApi.getTrackPreview(params);
      if (payload) {
        resolvedMeta = {
          ...resolvedMeta,
          [key]: {
            imageUrl: payload.albumImageUrl,
            previewUrl: payload.audioPreviewUrl
          }
        };
      }
    } catch {
      // silent fallback
    }
  }

  function observeVisible(node: HTMLElement, params: { track: TrackSummary; idx: number }) {
    if (params.track.albumImageUrl) return;
    if (params.idx < 10) {
      void enrichTrackVisual(params.track, params.idx);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void enrichTrackVisual(params.track, params.idx);
          observer.disconnect();
        }
      },
      { rootMargin: '150px' }
    );
    observer.observe(node);

    return {
      destroy() {
        observer.disconnect();
      }
    };
  }

  async function handlePreviewToggle(e: MouseEvent, track: TrackSummary, idx: number) {
    e.stopPropagation();
    const key = trackKey(track);
    let previewUrl = track.audioPreviewUrl || resolvedMeta[key]?.previewUrl;
    if (!previewUrl) {
      await enrichTrackVisual(track, idx, true);
      previewUrl = resolvedMeta[key]?.previewUrl;
    }
    audioStore.toggleTrack(key, previewUrl);
  }
</script>

<GlassCard padding="sm" class="h-full relative overflow-hidden">
  <div class="pb-2.5 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
    <div class="flex items-center gap-2">
      <Disc3 class="h-4 w-4 text-accent" />
      <h3 class="text-sm sm:text-base font-mono font-bold text-accent">Top Tracks</h3>
    </div>

    <div class="flex flex-wrap items-center justify-between sm:justify-end gap-2">
      {#if onsortchange}
        <div class="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-0.5">
          <Pill active={sortBy === 'ms'} onclick={() => onsortchange('ms')}>
            <Clock class="h-3 w-3" />
            <span>Hours</span>
          </Pill>
          <Pill active={sortBy === 'plays'} onclick={() => onsortchange('plays')}>
            <Disc3 class="h-3 w-3" />
            <span>Plays</span>
          </Pill>
        </div>
      {/if}

      <span class="text-[10px] font-mono text-muted-foreground">
        {showAll ? `${Math.min(limit, tracks.length)}/${tracks.length}` : `Top ${Math.min(10, tracks.length)}/${tracks.length}`}
      </span>

      {#if tracks.length > 10}
        <Pill active={showAll} onclick={toggleShowAll}>
          {showAll ? 'Show Less' : `Show All (${tracks.length})`}
        </Pill>
      {/if}
    </div>
  </div>

  <div class="pt-2.5">
    <div
      onscroll={handleScroll}
      class="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar"
    >
      <div class="flex items-center gap-3 px-2 pb-2 text-[10px] font-mono text-muted-foreground uppercase border-b border-white/10 sticky top-0 bg-[#282828]/95 backdrop-blur-sm z-10">
        <span class="w-5 text-center shrink-0">#</span>
        <span class="w-9 shrink-0">Cover</span>
        <span class="flex-1 min-w-0">Track</span>
        <span class="w-16 text-right shrink-0">Plays</span>
        <span class="w-14 text-right shrink-0 hidden sm:inline-block">Hours</span>
      </div>

      {#if loading && tracks.length === 0}
        <div class="space-y-2 pt-2">
          {#each Array.from({ length: 10 }) as _, i (i)}
            <Skeleton class="h-11 w-full rounded-lg" />
          {/each}
        </div>
      {:else if displayedTracks.length === 0}
        <div class="py-16 text-center text-xs font-mono text-muted-foreground">
          No track playback records found for this filter.
        </div>
      {:else}
        {#each displayedTracks as track, idx (`${trackKey(track)}:::${idx}`)}
          {@const key = trackKey(track)}
          {@const imgSrc = track.albumImageUrl || resolvedMeta[key]?.imageUrl}
          {@const isPlayingThis = audioStore.isPlaying && audioStore.playingTrackId === key}
          <div
            use:observeVisible={{ track, idx }}
            class="flex items-center gap-3 py-2 px-2 border-b border-white/5 liquid-glass-row group transition-colors {isPlayingThis
              ? 'bg-primary/10 border-primary/30'
              : ''}"
          >
            <span class="w-5 text-center font-mono text-xs text-muted-foreground group-hover:text-accent shrink-0">
              {idx + 1}
            </span>

            <button
              type="button"
              onclick={(e) => handlePreviewToggle(e, track, idx)}
              aria-label={isPlayingThis ? `Pause ${track.name}` : `Preview ${track.name}`}
              class="w-9 h-9 rounded-md shrink-0 overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center relative cursor-pointer"
            >
              {#if imgSrc}
                <img
                  src={imgSrc}
                  alt={track.name}
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              {:else}
                <Disc3 class="h-4 w-4 text-muted-foreground/40" />
              {/if}

              <span
                class="absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity {isPlayingThis
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100'}"
              >
                {#if isPlayingThis}
                  <Pause class="h-3.5 w-3.5 text-primary" />
                {:else}
                  <Play class="h-3.5 w-3.5 text-white fill-white ml-0.5" />
                {/if}
              </span>
            </button>

            <button
              type="button"
              onclick={() => onselect?.({ name: track.name, artist: track.artist, uri: track.uri })}
              class="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div class="min-w-0 flex-1">
                <span
                  class="font-mono text-xs font-semibold truncate block leading-tight transition-colors {isPlayingThis
                    ? 'text-primary font-bold'
                    : 'group-hover:text-primary'}"
                >
                  {track.name}
                </span>
                <span class="font-mono text-[9px] text-muted-foreground truncate block">
                  {track.artist}
                </span>
              </div>

              <span class="w-16 text-right font-mono text-xs font-bold text-primary shrink-0">
                {formatNumber(track.plays)}
              </span>
              <span class="w-14 text-right font-mono text-[10px] text-muted-foreground shrink-0 hidden sm:inline-block">
                {formatHours(track.ms)}h
              </span>
            </button>
          </div>
        {/each}

        {#if showAll && limit < tracks.length}
          <div class="py-3 text-center text-[10px] font-mono text-muted-foreground/70 animate-pulse">
            Scroll down to load more tracks...
          </div>
        {/if}
      {/if}
    </div>
  </div>
</GlassCard>
