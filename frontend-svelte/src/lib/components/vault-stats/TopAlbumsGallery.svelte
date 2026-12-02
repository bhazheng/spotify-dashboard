<script lang="ts">
  import { ChevronDown, ChevronUp, Disc3 } from 'lucide-svelte';
  import { apiFetch } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, Button, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import type { AlbumSummary, DateRangeFilter, EnrichedTrackPayload } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface Props {
    data?: AlbumSummary[] | null;
    loading?: boolean;
    error?: string | null;
    dateRange?: DateRangeFilter | null;
    userId?: string;
    autoFetch?: boolean;
    onSelectAlbum?: (album: { name: string; artist: string }) => void;
    onRetry?: () => void;
  }

  let {
    data = undefined,
    loading = undefined,
    error = undefined,
    dateRange = null,
    userId = undefined,
    autoFetch = false,
    onSelectAlbum,
    onRetry
  }: Props = $props();

  let internalData = $state<AlbumSummary[] | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let showAll = $state(false);
  let albumImages = $state<Record<string, string>>({});
  const requestedKeys = new Set<string>();

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);
  let allAlbums = $derived(Array.isArray(effectiveData) ? effectiveData : []);
  let displayedAlbums = $derived(showAll ? allAlbums : allAlbums.slice(0, 8));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<AlbumSummary[]>('albums', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load top albums';
    } finally {
      internalLoading = false;
    }
  }

  $effect(() => {
    if (autoFetch && data === undefined) {
      void userId;
      void dateRange?.start;
      void dateRange?.end;
      loadStandalone();
    }
  });

  // Staggered non-blocking album art enrichment for visible cards lacking imageUrl
  $effect(() => {
    const token = authStore.accessToken;
    const targets = displayedAlbums.slice(0, showAll ? 36 : 8);
    if (!targets.length) return;

    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    targets.forEach((album, idx) => {
      const key = `${album.name}:::${album.artist}`;
      if (album.imageUrl || albumImages[key] || requestedKeys.has(key)) return;
      requestedKeys.add(key);

      const timer = setTimeout(async () => {
        if (cancelled) return;
        try {
          const query = encodeURIComponent(album.topTrack || album.name);
          const artist = encodeURIComponent(album.artist);
          const payload = await apiFetch<EnrichedTrackPayload | null>(
            `/api/spotify/track-preview?track=${query}&artist=${artist}`,
            { accessToken: token }
          );
          if (!cancelled && payload?.albumImageUrl) {
            albumImages = { ...albumImages, [key]: payload.albumImageUrl };
          }
        } catch {
          // Non-fatal art lookup failure
        }
      }, idx * 140);

      timers.push(timer);
    });

    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  });

  function handleRetry() {
    if (onRetry) {
      onRetry();
    } else if (autoFetch) {
      loadStandalone();
    }
  }
</script>

<GlassCard
  padding="none"
  class="overflow-hidden h-full rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#7d2d0a] text-[#ffdbce] shrink-0">
        <Disc3 class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Top Albums Vinyl Gallery
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Your most consumed full-length records and long-play releases.
        </p>
      </div>
    </div>

    <div class="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
      <Badge
        variant="muted"
        class="rounded-full bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 px-3 py-1 text-[11px] font-mono tabular-nums"
      >
        {showAll ? `All (${allAlbums.length})` : `Top ${Math.min(8, allAlbums.length)} of ${allAlbums.length}`}
      </Badge>
      {#if allAlbums.length > 8}
        <Pill
          active={showAll}
          class="rounded-full {showAll
            ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
            : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df]'}"
          onclick={() => (showAll = !showAll)}
        >
          {showAll ? 'Show Less' : `Show All (${allAlbums.length})`}
        </Pill>
      {/if}
    </div>
  </div>

  <div class="p-4 sm:p-6 space-y-4">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Top Albums Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/albums"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        {#each Array.from({ length: 8 }) as _, i (i)}
          <div class="rounded-3xl p-3 bg-[#272c28] border border-[#404942]/30 space-y-2.5">
            <Skeleton class="aspect-square w-full rounded-2xl" />
            <Skeleton class="h-3.5 w-3/4 rounded-full" />
            <Skeleton class="h-3 w-1/2 rounded-full" />
          </div>
        {/each}
      </div>
    {:else if displayedAlbums.length > 0}
      <div class={showAll ? 'max-h-[580px] overflow-y-auto custom-scrollbar pr-2 pb-2' : ''}>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4 p-0.5">
          {#each displayedAlbums as album, idx (`${album.name}:::${album.artist}:::${idx}`)}
            {@const key = `${album.name}:::${album.artist}`}
            {@const finalImg = album.imageUrl || albumImages[key]}
            <button
              type="button"
              onclick={() => onSelectAlbum?.({ name: album.name, artist: album.artist })}
              class="group relative rounded-3xl p-3 bg-[#272c28] border border-[#404942]/35 hover:bg-[#323733] hover:border-[#ffb599]/50 hover:-translate-y-1 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] flex flex-col justify-between text-left cursor-pointer"
            >
              <div class="space-y-2.5 w-full">
                <!-- Vinyl Cover Frame with Turntable Rotation -->
                <div class="aspect-square w-full rounded-2xl overflow-hidden bg-[#111412] border border-[#404942]/40 relative flex items-center justify-center">
                  <!-- Subtle vinyl disc ring revealed on hover -->
                  <div
                    class="absolute inset-2 rounded-full border border-[#404942]/50 bg-[#191d1a] opacity-0 group-hover:opacity-100 group-hover:rotate-45 transition-all duration-700 pointer-events-none"
                    aria-hidden="true"
                  ></div>
                  {#if finalImg}
                    <img
                      src={finalImg}
                      alt={album.name}
                      class="w-full h-full object-cover relative z-10 transition-transform duration-500 ease-out group-hover:scale-105 group-hover:rotate-2"
                    />
                  {:else}
                    <div class="flex flex-col items-center justify-center text-[#8a938b] relative z-10">
                      <Disc3 class="h-9 w-9 text-[#ffb599]/70 transition-transform duration-700 group-hover:rotate-90" />
                    </div>
                  {/if}
                  <span class="absolute top-2 left-2 z-20 bg-[#0c0f0d]/90 px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-bold text-[#ffb599] border border-[#404942]/60">
                    #{idx + 1}
                  </span>
                </div>

                <div class="space-y-0.5 min-w-0">
                  <h5 class="text-xs sm:text-sm font-bold tracking-tight text-[#e2e3df] truncate leading-tight group-hover:text-[#ffb599] transition-colors">
                    {album.name}
                  </h5>
                  <p class="text-[11px] text-[#c0c9c0] truncate">
                    {album.artist}
                  </p>
                </div>
              </div>

              <div class="mt-3 pt-2.5 border-t border-[#404942]/35 w-full flex items-center justify-between text-[10px] font-mono tabular-nums text-[#8a938b]">
                <span>{formatHours(album.ms)}h</span>
                <span class="font-bold text-[#e2e3df]">{formatNumber(album.plays)} plays</span>
              </div>
            </button>
          {/each}
        </div>
      </div>

      {#if allAlbums.length > 8}
        <div class="flex justify-center pt-2 border-t border-[#404942]/35">
          <Button
            variant="ghost"
            size="sm"
            class="rounded-full text-[#c0c9c0] hover:bg-[#272c28] hover:text-[#e2e3df]"
            onclick={() => (showAll = !showAll)}
          >
            {#if showAll}
              <ChevronUp class="h-3.5 w-3.5" />
              <span>Collapse to Top 8</span>
            {:else}
              <ChevronDown class="h-3.5 w-3.5" />
              <span>Expand &amp; Scroll All {allAlbums.length} Albums</span>
            {/if}
          </Button>
        </div>
      {/if}
    {:else}
      <div class="h-36 flex items-center justify-center text-xs text-[#8a938b]">
        No album records found for this period.
      </div>
    {/if}
  </div>
</GlassCard>
