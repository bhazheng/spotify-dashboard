<script lang="ts">
  import { Clock, Disc3, User } from 'lucide-svelte';
  import { apiFetch } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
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
  import type { ArtistSummary } from '$lib/types';

  interface Props {
    artists?: ArtistSummary[];
    loading?: boolean;
    sortBy?: 'plays' | 'ms';
    onsortchange?: (sort: 'plays' | 'ms') => void;
    onselect?: (artistName: string) => void;
  }

  let {
    artists = [],
    loading = false,
    sortBy = 'ms',
    onsortchange,
    onselect
  }: Props = $props();

  let showAll = $state(false);
  let limit = $state(10);
  let resolvedImages = $state<Record<string, string>>({});
  const requestedArtists = new Set<string>();

  let displayedArtists = $derived(artists.slice(0, showAll ? limit : 10));

  const sortOptions: M3ButtonGroupOption[] = [
    { value: 'ms', label: 'Time', icon: Clock as unknown as M3ButtonGroupOption['icon'] },
    { value: 'plays', label: 'Plays', icon: Disc3 as unknown as M3ButtonGroupOption['icon'] }
  ];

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
      limit = Math.min(limit + 50, artists.length);
    }
  }

  async function fetchArtistImage(artistName: string, idx: number) {
    if (resolvedImages[artistName] || requestedArtists.has(artistName)) return;
    requestedArtists.add(artistName);

    // Defer artwork lookups slightly so analytics charts get full browser connection priority
    const delay = idx < 10 ? 900 + idx * 180 : 1200 + Math.min(idx * 80, 2400);
    await new Promise((r) => setTimeout(r, delay));

    try {
      const data = await apiFetch<{ imageUrl?: string } | null>(
        `/api/spotify/artist-image?artist=${encodeURIComponent(artistName)}`,
        { accessToken: authStore.accessToken }
      );
      if (data?.imageUrl) {
        resolvedImages = { ...resolvedImages, [artistName]: data.imageUrl };
      }
    } catch {
      // silent fallback
    }
  }

  function observeVisible(node: HTMLElement, params: { name: string; idx: number; hasImg: boolean }) {
    if (params.hasImg) return;
    if (params.idx < 10) {
      void fetchArtistImage(params.name, params.idx);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void fetchArtistImage(params.name, params.idx);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(node);

    return {
      destroy() {
        observer.disconnect();
      }
    };
  }

  function rankPillClass(idx: number): string {
    if (idx === 0) return 'bg-primary-container text-on-primary-container';
    if (idx === 1) return 'bg-secondary-container text-on-secondary-container';
    if (idx === 2) return 'bg-tertiary-container text-on-tertiary-container';
    return 'bg-surface-container-high text-on-surface-variant';
  }
</script>

<M3Card variant="filled" radius="xl" padding="sm" class="h-full bg-surface-container-low relative overflow-hidden">
  <div class="pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
    <div class="flex items-center gap-2.5">
      <M3Shape shape="cookie7" size={38} tone="primary">
        <User class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">Top Artists</h3>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between sm:justify-end gap-2">
      {#if onsortchange}
        <M3ButtonGroup
          options={sortOptions}
          value={sortBy}
          onchange={(val) => onsortchange(val as 'plays' | 'ms')}
          size="sm"
          ariaLabel="Sort top artists"
        />
      {/if}

      <span class="text-[11px] tabular-nums text-on-surface-variant px-1">
        {showAll ? `${Math.min(limit, artists.length)}/${artists.length}` : `Top ${Math.min(10, artists.length)}/${artists.length}`}
      </span>

      {#if artists.length > 10}
        <M3Chip
          selected={showAll}
          showCheck={false}
          onclick={toggleShowAll}
        >
          {showAll ? 'Show Less' : `Show All (${artists.length})`}
        </M3Chip>
      {/if}
    </div>
  </div>

  <div
    onscroll={handleScroll}
    class="flex flex-col h-[500px] overflow-y-auto pr-1.5 custom-scrollbar"
  >
    {#if loading && artists.length === 0}
      <div class="space-y-2 pt-1">
        {#each Array.from({ length: 10 }) as _, i (i)}
          <Skeleton class="h-14 w-full rounded-2xl" />
        {/each}
      </div>
    {:else if displayedArtists.length === 0}
      <div class="py-16 text-center text-xs text-on-surface-variant">
        No artist playback records found for this filter.
      </div>
    {:else}
      <M3ListGroup gap="tight">
        {#each displayedArtists as artist, idx (`${artist.name}:::${idx}`)}
          {@const imgSrc = artist.imageUrl || resolvedImages[artist.name]}
          {@const isTopThree = idx < 3}
          <M3ListItem
            onclick={() => onselect?.(artist.name)}
            class="py-2.5 px-3.5 group"
          >
            {#snippet leading()}
              <div
                use:observeVisible={{ name: artist.name, idx, hasImg: Boolean(imgSrc) }}
                class="flex items-center gap-3 shrink-0"
              >
                <span
                  class="w-7 h-7 rounded-full flex items-center justify-center tabular-nums text-[11px] font-bold shrink-0 {rankPillClass(idx)}"
                >
                  {idx + 1}
                </span>

                {#if isTopThree}
                  <M3Shape
                    shape={idx === 0 ? 'cookie7' : 'squircle'}
                    src={imgSrc}
                    alt={artist.name}
                    size={40}
                    tone={idx === 0 ? 'primary' : idx === 1 ? 'secondary' : 'tertiary'}
                  >
                    <User class="h-4 w-4" />
                  </M3Shape>
                {:else}
                  <div class="w-10 h-10 rounded-full shrink-0 overflow-hidden bg-surface-container-high flex items-center justify-center">
                    {#if imgSrc}
                      <img src={imgSrc} alt={artist.name} class="w-full h-full object-cover" />
                    {:else}
                      <User class="h-4 w-4 text-on-surface-variant" />
                    {/if}
                  </div>
                {/if}
              </div>
            {/snippet}

            <div class="min-w-0">
              <span class="type-title-medium text-xs sm:text-sm text-on-surface group-hover:text-primary truncate block leading-tight transition-colors">
                {artist.name}
              </span>
              {#if artist.genres && artist.genres.length > 0}
                <span class="type-body-medium text-[11px] text-on-surface-variant truncate block capitalize mt-0.5">
                  {artist.genres.slice(0, 2).join(' • ')}
                </span>
              {/if}
            </div>

            {#snippet trailing()}
              <div class="flex items-center gap-3 tabular-nums shrink-0">
                <span class="text-xs font-bold text-primary">
                  {formatNumber(artist.plays)}
                </span>
                <span class="text-[11px] text-on-surface-variant hidden sm:inline-block w-12 text-right">
                  {formatHours(artist.ms)}h
                </span>
              </div>
            {/snippet}
          </M3ListItem>
        {/each}
      </M3ListGroup>

      {#if showAll && limit < artists.length}
        <div class="py-3 text-center text-xs text-on-surface-variant animate-pulse">
          Scroll down to load more artists...
        </div>
      {/if}
    {/if}
  </div>
</M3Card>
