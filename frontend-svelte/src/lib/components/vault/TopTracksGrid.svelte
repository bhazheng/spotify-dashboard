<script lang="ts">
  import { Clock, Disc3, Pause, Play } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import {
    M3ButtonGroup,
    M3Card,
    M3Chip,
    M3ListGroup,
    M3ListItem,
    M3Shape,
    Skeleton,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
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

  const sortOptions: M3ButtonGroupOption[] = [
    { value: 'ms', label: 'Time', icon: Clock as unknown as M3ButtonGroupOption['icon'] },
    { value: 'plays', label: 'Plays', icon: Disc3 as unknown as M3ButtonGroupOption['icon'] }
  ];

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

  function rankPillClass(idx: number, isPlayingThis: boolean): string {
    if (isPlayingThis) return 'bg-primary text-on-primary';
    if (idx === 0) return 'bg-primary-container text-on-primary-container';
    if (idx === 1) return 'bg-secondary-container text-on-secondary-container';
    if (idx === 2) return 'bg-tertiary-container text-on-tertiary-container';
    return 'bg-surface-container-high text-on-surface-variant';
  }
</script>

<M3Card variant="filled" radius="xl" padding="sm" class="h-full bg-surface-container-low relative overflow-hidden">
  <div class="pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
    <div class="flex items-center gap-2.5">
      <M3Shape shape="squircle" size={38} tone="tertiary">
        <Disc3 class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">Top Tracks</h3>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between sm:justify-end gap-2">
      {#if onsortchange}
        <M3ButtonGroup
          options={sortOptions}
          value={sortBy}
          onchange={(val) => onsortchange(val as 'plays' | 'ms')}
          size="sm"
          ariaLabel="Sort top tracks"
        />
      {/if}

      <span class="text-[11px] tabular-nums text-on-surface-variant px-1">
        {showAll ? `${Math.min(limit, tracks.length)}/${tracks.length}` : `Top ${Math.min(10, tracks.length)}/${tracks.length}`}
      </span>

      {#if tracks.length > 10}
        <M3Chip
          selected={showAll}
          showCheck={false}
          onclick={toggleShowAll}
        >
          {showAll ? 'Show Less' : `Show All (${tracks.length})`}
        </M3Chip>
      {/if}
    </div>
  </div>

  <div
    onscroll={handleScroll}
    class="flex flex-col h-[500px] overflow-y-auto pr-1.5 custom-scrollbar"
  >
    {#if loading && tracks.length === 0}
      <div class="space-y-2 pt-1">
        {#each Array.from({ length: 10 }) as _, i (i)}
          <Skeleton class="h-14 w-full rounded-2xl" />
        {/each}
      </div>
    {:else if displayedTracks.length === 0}
      <div class="py-16 text-center text-xs text-on-surface-variant">
        No track playback records found for this filter.
      </div>
    {:else}
      <M3ListGroup gap="tight">
        {#each displayedTracks as track, idx (`${trackKey(track)}:::${idx}`)}
          {@const key = trackKey(track)}
          {@const imgSrc = track.albumImageUrl || resolvedMeta[key]?.imageUrl}
          {@const isPlayingThis = audioStore.isPlaying && audioStore.playingTrackId === key}
          {@const isTopThree = idx < 3}
          <M3ListItem
            active={isPlayingThis}
            class="py-2.5 px-3.5 group"
          >
            {#snippet leading()}
              <div
                use:observeVisible={{ track, idx }}
                class="flex items-center gap-3 shrink-0"
              >
                <span
                  class="w-7 h-7 rounded-full flex items-center justify-center tabular-nums text-[11px] font-bold shrink-0 transition-colors {rankPillClass(idx, isPlayingThis)}"
                >
                  {idx + 1}
                </span>

                <button
                  type="button"
                  onclick={(e) => handlePreviewToggle(e, track, idx)}
                  aria-label={isPlayingThis ? `Pause ${track.name}` : `Preview ${track.name}`}
                  class="relative w-10 h-10 shrink-0 flex items-center justify-center cursor-pointer rounded-xl overflow-hidden"
                >
                  {#if isTopThree}
                    <M3Shape
                      shape={idx === 0 ? 'cookie7' : 'squircle'}
                      src={imgSrc}
                      alt={track.name}
                      size={40}
                      tone={idx === 0 ? 'primary' : idx === 1 ? 'secondary' : 'tertiary'}
                    >
                      <Disc3 class="h-4 w-4" />
                    </M3Shape>
                  {:else}
                    <div class="w-10 h-10 rounded-xl overflow-hidden bg-surface-container-high flex items-center justify-center">
                      {#if imgSrc}
                        <img
                          src={imgSrc}
                          alt={track.name}
                          class="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      {:else}
                        <Disc3 class="h-4 w-4 text-on-surface-variant" />
                      {/if}
                    </div>
                  {/if}

                  <span
                    class="absolute inset-0 bg-surface-container-lowest/75 rounded-xl flex items-center justify-center transition-opacity {isPlayingThis
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100'}"
                  >
                    {#if isPlayingThis}
                      <Pause class="h-3.5 w-3.5 text-primary" />
                    {:else}
                      <Play class="h-3.5 w-3.5 text-on-surface fill-current ml-0.5" />
                    {/if}
                  </span>
                </button>
              </div>
            {/snippet}

            <button
              type="button"
              onclick={() => onselect?.({ name: track.name, artist: track.artist, uri: track.uri })}
              class="w-full text-left cursor-pointer min-w-0 block"
            >
              <span
                class="type-title-medium text-xs sm:text-sm truncate block leading-tight transition-colors {isPlayingThis
                  ? 'text-primary font-bold'
                  : 'text-on-surface group-hover:text-tertiary'}"
              >
                {track.name}
              </span>
              <span class="type-body-medium text-[11px] text-on-surface-variant truncate block mt-0.5">
                {track.artist}
              </span>
            </button>

            {#snippet trailing()}
              <button
                type="button"
                onclick={() => onselect?.({ name: track.name, artist: track.artist, uri: track.uri })}
                class="flex items-center gap-3 tabular-nums shrink-0 cursor-pointer"
              >
                <span class="text-xs font-bold text-tertiary">
                  {formatNumber(track.plays)}
                </span>
                <span class="text-[11px] text-on-surface-variant hidden sm:inline-block w-12 text-right">
                  {formatHours(track.ms)}h
                </span>
              </button>
            {/snippet}
          </M3ListItem>
        {/each}
      </M3ListGroup>

      {#if showAll && limit < tracks.length}
        <div class="py-3 text-center text-xs text-on-surface-variant animate-pulse">
          Scroll down to load more tracks...
        </div>
      {/if}
    {/if}
  </div>
</M3Card>
