<script lang="ts">
  import { untrack } from 'svelte';
  import { ChevronDown, ChevronUp, Disc3 } from 'lucide-svelte';
  import { apiFetch } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    Badge,
    Button,
    M3Card,
    M3Chip,
    M3Shape,
    Skeleton
  } from '$lib/components/ui';
  import type { AlbumSummary, DateRangeFilter, EnrichedTrackPayload } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface AlbumPreviewPayload {
    id?: string | null;
    name?: string | null;
    artist?: string | null;
    imageUrl?: string | null;
  }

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

  const ALBUM_ART_CACHE_KEY = 'sv_album_art_v1';

  function loadCachedAlbumArt(): Record<string, string> {
    if (typeof sessionStorage === 'undefined') return {};
    try {
      const raw = sessionStorage.getItem(ALBUM_ART_CACHE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  function saveCachedAlbumArt(map: Record<string, string>) {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(ALBUM_ART_CACHE_KEY, JSON.stringify(map));
    } catch {
      // Ignore quota errors
    }
  }

  const INITIAL_VISIBLE = 8;
  const LOAD_MORE_STEP = 12;

  let internalData = $state<AlbumSummary[] | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let visibleCount = $state(INITIAL_VISIBLE);
  let galleryEl = $state<HTMLDivElement | null>(null);
  let albumImages = $state<Record<string, string>>(loadCachedAlbumArt());
  const requestedKeys = new Set<string>();

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);
  let allAlbums = $derived(Array.isArray(effectiveData) ? effectiveData : []);
  let isExpanded = $derived(visibleCount > INITIAL_VISIBLE);
  let isShowingAll = $derived(allAlbums.length > 0 && visibleCount >= allAlbums.length);
  let displayedAlbums = $derived(allAlbums.slice(0, Math.min(visibleCount, allAlbums.length)));

  function toggleShowAll() {
    if (isShowingAll || isExpanded) {
      visibleCount = INITIAL_VISIBLE;
      galleryEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      visibleCount = allAlbums.length;
    }
  }

  function showMoreAlbums() {
    visibleCount = Math.min(allAlbums.length, visibleCount + LOAD_MORE_STEP);
  }

  function collapseAlbums() {
    visibleCount = INITIAL_VISIBLE;
    galleryEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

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
    const shouldFetch = autoFetch && data === undefined;
    void userId;
    void dateRange?.start;
    void dateRange?.end;
    if (shouldFetch) {
      untrack(() => {
        void loadStandalone();
      });
    }
  });

  async function fetchAlbumArt(album: AlbumSummary, idx: number, token?: string | null) {
    const key = `${album.name}:::${album.artist}`;
    if (album.imageUrl || albumImages[key] || requestedKeys.has(key)) return;
    requestedKeys.add(key);

    const delay = idx < 8 ? idx * 100 : (idx % 8) * 90;
    if (delay > 0) {
      await new Promise((r) => setTimeout(r, delay));
    }

    try {
      const albumQuery = encodeURIComponent(album.name);
      const artistQuery = encodeURIComponent(album.artist);
      let imageUrl: string | null | undefined = null;

      const albumPayload = await apiFetch<AlbumPreviewPayload | null>(
        `/api/spotify/album-preview?album=${albumQuery}&artist=${artistQuery}`,
        { accessToken: token }
      ).catch(() => null);

      imageUrl = albumPayload?.imageUrl;

      // Fallback to track-preview if album search had no cover and topTrack is known
      if (!imageUrl && album.topTrack) {
        const trackPayload = await apiFetch<EnrichedTrackPayload | null>(
          `/api/spotify/track-preview?track=${encodeURIComponent(album.topTrack)}&artist=${artistQuery}`,
          { accessToken: token }
        ).catch(() => null);
        imageUrl = trackPayload?.albumImageUrl;
      }

      if (imageUrl) {
        const nextMap = { ...albumImages, [key]: imageUrl };
        albumImages = nextMap;
        saveCachedAlbumArt(nextMap);
      } else {
        // Allow retry on next view if Spotify temporarily returned null/429
        requestedKeys.delete(key);
      }
    } catch {
      requestedKeys.delete(key);
    }
  }

  function observeAlbumCard(node: HTMLElement, params: { album: AlbumSummary; idx: number; hasImg: boolean }) {
    if (params.hasImg) return;
    const token = untrack(() => authStore.accessToken);
    if (params.idx < 8) {
      void fetchAlbumArt(params.album, params.idx, token);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void fetchAlbumArt(params.album, params.idx, untrack(() => authStore.accessToken));
          observer.disconnect();
        }
      },
      { rootMargin: '280px' }
    );
    observer.observe(node);

    return {
      destroy() {
        observer.disconnect();
      }
    };
  }

  function handleRetry() {
    if (onRetry) {
      onRetry();
    } else if (autoFetch) {
      loadStandalone();
    }
  }
</script>

<div bind:this={galleryEl}>
<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="cookie7" size={42} tone="tertiary">
        <Disc3 class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Top Albums Vinyl Gallery
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Your most played records and full-length releases.
        </p>
      </div>
    </div>

    <div class="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
      <Badge variant="muted" class="px-3 py-1 text-[11px] tabular-nums">
        {isShowingAll
          ? `All ${allAlbums.length}`
          : `${displayedAlbums.length} of ${allAlbums.length}`}
      </Badge>
      {#if allAlbums.length > INITIAL_VISIBLE}
        <M3Chip
          selected={isExpanded}
          showCheck={false}
          onclick={toggleShowAll}
        >
          {isExpanded ? 'Show Less' : `Show All (${allAlbums.length})`}
        </M3Chip>
      {/if}
    </div>
  </div>

  <div class="p-4 sm:p-6 space-y-5">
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
          <div class="rounded-[24px] p-3 bg-surface-container-high space-y-2.5">
            <Skeleton class="aspect-square w-full rounded-2xl" />
            <Skeleton class="h-3.5 w-3/4 rounded-full" />
            <Skeleton class="h-3 w-1/2 rounded-full" />
          </div>
        {/each}
      </div>
    {:else if displayedAlbums.length > 0}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        {#each displayedAlbums as album, idx (`${album.name}:::${album.artist}:::${idx}`)}
          {@const key = `${album.name}:::${album.artist}`}
          {@const finalImg = album.imageUrl || albumImages[key]}
          <button
            type="button"
            use:observeAlbumCard={{ album, idx, hasImg: Boolean(finalImg) }}
            onclick={() => onSelectAlbum?.({ name: album.name, artist: album.artist })}
            class="m3-state-layer group relative w-full min-w-0 rounded-[24px] hover:rounded-[28px] p-3 bg-surface-container-high hover:bg-surface-container-highest hover:-translate-y-1 active:scale-[0.98] transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex flex-col justify-between text-left cursor-pointer"
          >
            <div class="space-y-2.5 w-full min-w-0">
              <!-- Vinyl Cover Frame with Turntable Rotation -->
              <div class="aspect-square w-full rounded-[18px] overflow-hidden bg-surface-container-lowest relative flex items-center justify-center">
                <div
                  class="absolute inset-2 rounded-full bg-surface-container opacity-0 group-hover:opacity-100 group-hover:rotate-45 transition-all duration-700 pointer-events-none"
                  aria-hidden="true"
                ></div>
                {#if finalImg}
                  <img
                    src={finalImg}
                    alt={album.name}
                    class="w-full h-full object-cover relative z-10 transition-transform duration-500 ease-out group-hover:scale-105 group-hover:rotate-2"
                  />
                {:else}
                  <div class="flex flex-col items-center justify-center text-on-surface-variant relative z-10">
                    <Disc3 class="h-9 w-9 text-tertiary/80 transition-transform duration-700 group-hover:rotate-90" />
                  </div>
                {/if}
                <span
                  class="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-full text-[10px] tabular-nums font-bold {idx < 3
                    ? 'bg-tertiary-container text-on-tertiary-container'
                    : 'bg-surface-container-lowest/90 text-on-surface'}"
                >
                  #{idx + 1}
                </span>
              </div>

              <div class="space-y-0.5 min-w-0">
                <h5 class="type-title-medium text-xs sm:text-sm text-on-surface truncate leading-tight group-hover:text-primary transition-colors">
                  {album.name}
                </h5>
                <p class="type-body-medium text-[11px] text-on-surface-variant truncate">
                  {album.artist}
                </p>
              </div>
            </div>

            <div class="mt-3 pt-2.5 border-t border-outline-variant/25 w-full flex items-center justify-between gap-2 text-[11px] tabular-nums text-on-surface-variant">
              <span class="shrink-0">{formatHours(album.ms)}h</span>
              <span class="font-bold text-on-surface truncate">{formatNumber(album.plays)} plays</span>
            </div>
          </button>
        {/each}
      </div>

      {#if allAlbums.length > INITIAL_VISIBLE}
        <div class="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {#if !isShowingAll}
            <Button
              variant="tonal"
              size="sm"
              onclick={showMoreAlbums}
            >
              <ChevronDown class="h-3.5 w-3.5" />
              <span>
                Show More (+{Math.min(LOAD_MORE_STEP, allAlbums.length - displayedAlbums.length)})
              </span>
            </Button>
          {/if}
          {#if isExpanded}
            <Button
              variant="outlined"
              size="sm"
              onclick={collapseAlbums}
            >
              <ChevronUp class="h-3.5 w-3.5" />
              <span>Show Less</span>
            </Button>
          {/if}
        </div>
      {/if}
    {:else}
      <div class="h-36 flex items-center justify-center text-xs text-on-surface-variant">
        No album records found for this period.
      </div>
    {/if}
  </div>
</M3Card>
</div>
