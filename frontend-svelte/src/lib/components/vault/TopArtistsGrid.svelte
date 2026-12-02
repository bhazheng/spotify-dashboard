<script lang="ts">
  import { Clock, Disc3, User } from 'lucide-svelte';
  import { apiFetch } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { GlassCard, Pill, Skeleton } from '$lib/components/ui';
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
</script>

<GlassCard
  padding="sm"
  class="h-full relative overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="pb-3 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
    <div class="flex items-center gap-2.5">
      <div class="rounded-2xl p-2 bg-[#00522f] text-[#8afdb9]">
        <User class="h-4 w-4" />
      </div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">Top Artists</h3>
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
        {showAll ? `${Math.min(limit, artists.length)}/${artists.length}` : `Top ${Math.min(10, artists.length)}/${artists.length}`}
      </span>

      {#if artists.length > 10}
        <Pill
          active={showAll}
          class="rounded-full {showAll
            ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
            : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df]'}"
          onclick={toggleShowAll}
        >
          {showAll ? 'Show Less' : `Show All (${artists.length})`}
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
        <span class="w-9 shrink-0">Photo</span>
        <span class="flex-1 min-w-0">Artist</span>
        <span class="w-16 text-right shrink-0">Plays</span>
        <span class="w-14 text-right shrink-0 hidden sm:inline-block">Hours</span>
      </div>

      {#if loading && artists.length === 0}
        <div class="space-y-2 pt-2">
          {#each Array.from({ length: 10 }) as _, i (i)}
            <Skeleton class="h-12 w-full rounded-2xl" />
          {/each}
        </div>
      {:else if displayedArtists.length === 0}
        <div class="py-16 text-center text-xs text-[#8a938b]">
          No artist playback records found for this filter.
        </div>
      {:else}
        {#each displayedArtists as artist, idx (`${artist.name}:::${idx}`)}
          {@const imgSrc = artist.imageUrl || resolvedImages[artist.name]}
          <button
            type="button"
            use:observeVisible={{ name: artist.name, idx, hasImg: Boolean(imgSrc) }}
            onclick={() => onselect?.(artist.name)}
            class="flex items-center gap-3 py-2 px-2.5 rounded-2xl hover:bg-[#272c28] group cursor-pointer transition-colors text-left w-full"
          >
            <span class="w-6 h-6 rounded-full bg-[#272c28] group-hover:bg-[#00522f] text-[#c0c9c0] group-hover:text-[#8afdb9] flex items-center justify-center font-mono tabular-nums text-[11px] font-bold shrink-0 transition-colors">
              {idx + 1}
            </span>

            <div class="w-9 h-9 rounded-full shrink-0 overflow-hidden bg-[#272c28] border border-[#404942]/45 flex items-center justify-center">
              {#if imgSrc}
                <img src={imgSrc} alt={artist.name} class="w-full h-full object-cover" />
              {:else}
                <User class="h-4 w-4 text-[#8a938b]" />
              {/if}
            </div>

            <div class="flex-1 min-w-0">
              <span class="text-xs sm:text-sm font-semibold text-[#e2e3df] group-hover:text-[#6de09f] truncate block leading-tight transition-colors">
                {artist.name}
              </span>
              {#if artist.genres && artist.genres.length > 0}
                <span class="text-[11px] text-[#8a938b] truncate block capitalize">
                  {artist.genres.slice(0, 2).join(' • ')}
                </span>
              {/if}
            </div>

            <span class="w-16 text-right font-mono tabular-nums text-xs font-bold text-[#6de09f] shrink-0">
              {formatNumber(artist.plays)}
            </span>
            <span class="w-14 text-right font-mono tabular-nums text-[11px] text-[#c0c9c0] shrink-0 hidden sm:inline-block">
              {formatHours(artist.ms)}h
            </span>
          </button>
        {/each}

        {#if showAll && limit < artists.length}
          <div class="py-3 text-center text-xs text-[#8a938b] animate-pulse">
            Scroll down to load more artists...
          </div>
        {/if}
      {/if}
    </div>
  </div>
</GlassCard>
