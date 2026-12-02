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

<GlassCard
  padding="sm"
  class="h-full relative overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="pb-3 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
    <div class="flex items-center gap-2.5">
      <div class="rounded-2xl p-2 bg-[#7d2d0a] text-[#ffdbce]">
        <Disc3 class="h-4 w-4" />
      </div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">Top Tracks</h3>
    </div>

    <div class="flex flex-wrap items-center justify-between sm:justify-end gap-2">
      {#if onsortchange}
        <div class="flex items-center gap-1 bg-[#0c0f0d] border border-[#404942]/40 rounded-full p-0.5">
          <Pill
            active={sortBy === 'ms'}
            class="rounded-full {sortBy === 'ms'
              ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
              : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
            onclick={() => onsortchange('ms')}
          >
            <Clock class="h-3 w-3" />
            <span>Hours</span>
          </Pill>
          <Pill
            active={sortBy === 'plays'}
            class="rounded-full {sortBy === 'plays'
              ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
              : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
            onclick={() => onsortchange('plays')}
          >
            <Disc3 class="h-3 w-3" />
            <span>Plays</span>
          </Pill>
        </div>
      {/if}

      <span class="text-[11px] font-mono tabular-nums text-[#8a938b]">
        {showAll ? `${Math.min(limit, tracks.length)}/${tracks.length}` : `Top ${Math.min(10, tracks.length)}/${tracks.length}`}
      </span>

      {#if tracks.length > 10}
        <Pill
          active={showAll}
          class="rounded-full {showAll
            ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
            : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df]'}"
          onclick={toggleShowAll}
        >
          {showAll ? 'Show Less' : `Show All (${tracks.length})`}
        </Pill>
      {/if}
    </div>
  </div>

  <div class="pt-2.5">
    <div
      onscroll={handleScroll}
      class="flex flex-col h-[500px] overflow-y-auto pr-2 custom-scrollbar space-y-1"
    >
      <div class="flex items-center gap-3 px-2.5 pb-2 text-[11px] font-semibold text-[#8a938b] uppercase tracking-wider border-b border-[#404942]/40 sticky top-0 bg-[#191d1a] z-10">
        <span class="w-6 text-center shrink-0">#</span>
        <span class="w-9 shrink-0">Cover</span>
        <span class="flex-1 min-w-0">Track</span>
        <span class="w-16 text-right shrink-0">Plays</span>
        <span class="w-14 text-right shrink-0 hidden sm:inline-block">Hours</span>
      </div>

      {#if loading && tracks.length === 0}
        <div class="space-y-2 pt-2">
          {#each Array.from({ length: 10 }) as _, i (i)}
            <Skeleton class="h-12 w-full rounded-2xl" />
          {/each}
        </div>
      {:else if displayedTracks.length === 0}
        <div class="py-16 text-center text-xs text-[#8a938b]">
          No track playback records found for this filter.
        </div>
      {:else}
        {#each displayedTracks as track, idx (`${trackKey(track)}:::${idx}`)}
          {@const key = trackKey(track)}
          {@const imgSrc = track.albumImageUrl || resolvedMeta[key]?.imageUrl}
          {@const isPlayingThis = audioStore.isPlaying && audioStore.playingTrackId === key}
          <div
            use:observeVisible={{ track, idx }}
            class="flex items-center gap-3 py-2 px-2.5 rounded-2xl group transition-colors {isPlayingThis
              ? 'bg-[#00522f]/35 border border-[#6de09f]/40'
              : 'hover:bg-[#272c28]'}"
          >
            <span class="w-6 h-6 rounded-full flex items-center justify-center font-mono tabular-nums text-[11px] font-bold shrink-0 transition-colors {isPlayingThis
              ? 'bg-[#6de09f] text-[#00391f]'
              : 'bg-[#272c28] text-[#c0c9c0] group-hover:bg-[#7d2d0a] group-hover:text-[#ffdbce]'}">
              {idx + 1}
            </span>

            <button
              type="button"
              onclick={(e) => handlePreviewToggle(e, track, idx)}
              aria-label={isPlayingThis ? `Pause ${track.name}` : `Preview ${track.name}`}
              class="w-9 h-9 rounded-xl shrink-0 overflow-hidden bg-[#272c28] border border-[#404942]/45 flex items-center justify-center relative cursor-pointer"
            >
              {#if imgSrc}
                <img
                  src={imgSrc}
                  alt={track.name}
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              {:else}
                <Disc3 class="h-4 w-4 text-[#8a938b]" />
              {/if}

              <span
                class="absolute inset-0 bg-[#0c0f0d]/70 flex items-center justify-center transition-opacity {isPlayingThis
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100'}"
              >
                {#if isPlayingThis}
                  <Pause class="h-3.5 w-3.5 text-[#6de09f]" />
                {:else}
                  <Play class="h-3.5 w-3.5 text-[#e2e3df] fill-[#e2e3df] ml-0.5" />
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
                  class="text-xs sm:text-sm font-semibold truncate block leading-tight transition-colors {isPlayingThis
                    ? 'text-[#6de09f] font-bold'
                    : 'text-[#e2e3df] group-hover:text-[#ffb599]'}"
                >
                  {track.name}
                </span>
                <span class="text-[11px] text-[#8a938b] truncate block">
                  {track.artist}
                </span>
              </div>

              <span class="w-16 text-right font-mono tabular-nums text-xs font-bold text-[#ffb599] shrink-0">
                {formatNumber(track.plays)}
              </span>
              <span class="w-14 text-right font-mono tabular-nums text-[11px] text-[#c0c9c0] shrink-0 hidden sm:inline-block">
                {formatHours(track.ms)}h
              </span>
            </button>
          </div>
        {/each}

        {#if showAll && limit < tracks.length}
          <div class="py-3 text-center text-xs text-[#8a938b] animate-pulse">
            Scroll down to load more tracks...
          </div>
        {/if}
      {/if}
    </div>
  </div>
</GlassCard>
