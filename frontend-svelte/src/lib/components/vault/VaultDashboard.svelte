<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import {
    BrainCircuit,
    Calendar,
    CalendarDays,
    Clock,
    Database,
    Disc3,
    HardDrive,
    Loader2,
    LogIn,
    Radio,
    ShieldCheck,
    Trophy,
    UploadCloud
  } from 'lucide-svelte';
  import { ApiError, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { cn } from '$lib/utils/cn';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, Button, GlassCard, Pill, Skeleton } from '$lib/components/ui';
  import { ProgressiveVaultAnalytics, clearAnalyticsCache } from '$lib/components/vault-stats';
  import type {
    ArtistSummary,
    DateRangeFilter,
    EnrichedTrackPayload,
    TrackSummary,
    VaultStats
  } from '$lib/types';
  import VaultUploader from './VaultUploader.svelte';
  import VaultEnrichmentEngine from './VaultEnrichmentEngine.svelte';
  import TopArtistsGrid from './TopArtistsGrid.svelte';
  import TopTracksGrid from './TopTracksGrid.svelte';
  import ArtistDeepDiveDrawer from './ArtistDeepDiveDrawer.svelte';
  import AlbumDeepDiveDrawer from './AlbumDeepDiveDrawer.svelte';
  import TrackDeepDiveDrawer from './TrackDeepDiveDrawer.svelte';

  interface Props {
    mlHub?: Snippet<
      [
        {
          userId: string;
          dateRange: DateRangeFilter;
          onSelectTrack: (track: { name: string; artist: string; uri?: string }) => void;
          onSelectArtist: (artistName: string) => void;
        }
      ]
    >;
    class?: string;
  }

  let { mlHub, class: className = '' }: Props = $props();

  const VAULT_STORAGE_KEY = 'spotify_vault_cached_session';

  let stats = $state<VaultStats | null>(null);
  let topArtists = $state<ArtistSummary[]>([]);
  let topTracks = $state<TrackSummary[]>([]);
  let availableYears = $state<number[]>([]);

  let loadingKpi = $state(true);
  let loadingArtists = $state(false);
  let loadingTracks = $state(false);
  let chartsReady = $state(false);
  let refreshKey = $state(0);

  let dateRange = $state<DateRangeFilter | null>(null);
  let customStart = $state('');
  let customEnd = $state('');
  let sortBy = $state<'plays' | 'ms'>('ms');
  let showArchiveManager = $state(false);

  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);

  let selectedArtist = $state<string | null>(null);
  let selectedAlbum = $state<{ name: string; artist: string; id?: string } | null>(null);
  let selectedTrack = $state<{ name: string; artist: string; uri?: string } | null>(null);

  let effectiveUserId = $derived(authStore.user?.id || authStore.user?.email || '');

  function computeYears(firstDate?: string, lastDate?: string): number[] {
    const nowYear = new Date().getFullYear();
    const startYr = firstDate && firstDate !== 'Unknown' ? new Date(firstDate).getFullYear() : nowYear;
    const endYr = lastDate && lastDate !== 'Unknown' ? new Date(lastDate).getFullYear() : nowYear;
    const minY = Math.min(startYr, endYr);
    const maxY = Math.max(startYr, endYr);
    const years: number[] = [];
    for (let y = maxY; y >= minY; y--) {
      if (!Number.isNaN(y) && y >= 2000) years.push(y);
    }
    return years.length > 0 ? years : [nowYear];
  }

  function saveLocalCache(newStats: VaultStats | null, uid: string) {
    if (typeof window === 'undefined') return;
    if (newStats && newStats.totalPlays > 0 && uid) {
      try {
        localStorage.setItem(`${VAULT_STORAGE_KEY}_${uid}`, JSON.stringify(newStats));
      } catch {
        // ignore storage quota errors
      }
    } else {
      if (uid) localStorage.removeItem(`${VAULT_STORAGE_KEY}_${uid}`);
      localStorage.removeItem(VAULT_STORAGE_KEY);
    }
  }

  function hydrateLocalCache(uid: string) {
    if (typeof window === 'undefined' || !uid) return;
    try {
      const raw =
        localStorage.getItem(`${VAULT_STORAGE_KEY}_${uid}`) ||
        localStorage.getItem(VAULT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VaultStats;
        if (parsed && parsed.totalPlays > 0) {
          stats = parsed;
          if (Array.isArray(parsed.topArtists)) topArtists = parsed.topArtists;
          if (Array.isArray(parsed.topTracks)) topTracks = parsed.topTracks;
          availableYears = computeYears(parsed.firstPlayDate, parsed.lastPlayDate);
          loadingKpi = false;
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }

  async function sleep(ms: number, signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) return false;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });
    return !signal?.aborted;
  }

  async function runSequentialWaterfall(
    uid: string,
    range: DateRangeFilter | null,
    sort: 'plays' | 'ms',
    signal: AbortSignal
  ) {
    const start = range?.start ? range.start : undefined;
    const end = range?.end ? range.end : undefined;

    errorObj = null;
    chartsReady = false;
    if (!stats) loadingKpi = true;
    loadingArtists = true;
    loadingTracks = true;

    try {
      // Stage 1: Summary KPI
      const summary = await vaultApi.getStats({ userId: uid || undefined, start, end });
      if (signal.aborted) return;

      if (!summary || summary.totalPlays === 0) {
        stats = summary && summary.totalPlays === 0 && range ? { ...summary, isDataInDatabase: true } : null;
        if (!range) {
          saveLocalCache(null, uid);
          topArtists = [];
          topTracks = [];
          availableYears = [];
        } else {
          topArtists = [];
          topTracks = [];
        }
        loadingKpi = false;
        loadingArtists = false;
        loadingTracks = false;
        return;
      }

      const fullStats: VaultStats = {
        ...summary,
        isDataInDatabase: true,
        storageTarget: 'cloudflare-d1-r2'
      };
      stats = fullStats;
      if (!range) {
        availableYears = computeYears(fullStats.firstPlayDate, fullStats.lastPlayDate);
        saveLocalCache(fullStats, uid);
      }
      if (Array.isArray(fullStats.topArtists) && fullStats.topArtists.length > 0 && topArtists.length === 0) {
        topArtists = fullStats.topArtists;
      }
      if (Array.isArray(fullStats.topTracks) && fullStats.topTracks.length > 0 && topTracks.length === 0) {
        topTracks = fullStats.topTracks;
      }
      loadingKpi = false;

      // Stage 2: Top Artists & Top Tracks in parallel (40ms micro-delay)
      if (!(await sleep(40, signal))) return;
      const [artistsRes, tracksRes] = await Promise.all([
        vaultApi.getTopArtists({
          userId: uid || undefined,
          start,
          end,
          sortBy: sort,
          limit: 100
        }),
        vaultApi.getTopTracks({
          userId: uid || undefined,
          start,
          end,
          sortBy: sort,
          limit: 100
        })
      ]);
      if (signal.aborted) return;
      if (Array.isArray(artistsRes)) {
        topArtists = artistsRes;
      }
      if (Array.isArray(tracksRes)) {
        topTracks = tracksRes;
      }
      loadingArtists = false;
      loadingTracks = false;

      // Stage 3: Staged Progressive Charts (40ms micro-delay)
      if (!(await sleep(40, signal))) return;
      chartsReady = true;
    } catch (err) {
      if (signal.aborted) return;
      errorObj = {
        statusCode: err instanceof ApiError ? err.statusCode : 500,
        error: 'Vault Query Failed',
        message: err instanceof Error ? err.message : 'Unable to query Cloudflare D1 vault.'
      };
    } finally {
      if (!signal.aborted) {
        loadingKpi = false;
        loadingArtists = false;
        loadingTracks = false;
      }
    }
  }

  $effect(() => {
    const isAuth = authStore.authenticated;
    const isAuthLoading = authStore.loading;
    const uid = effectiveUserId;
    const range = dateRange;
    const sort = sortBy;
    const currentRefresh = refreshKey;
    void currentRefresh;

    if (isAuthLoading || !isAuth) return;

    const controller = new AbortController();
    untrack(() => {
      if (!stats && uid) {
        hydrateLocalCache(uid);
      }
      void runSequentialWaterfall(uid, range, sort, controller.signal);
    });

    return () => {
      controller.abort();
    };
  });

  function selectAllTime() {
    dateRange = null;
    customStart = '';
    customEnd = '';
  }

  function selectYear(year: number) {
    const start = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
    const end = new Date(year, 11, 31, 23, 59, 59, 999).getTime();
    dateRange = { start, end };
  }

  function applyCustomDateRange() {
    if (!customStart || !customEnd) return;
    const start = new Date(`${customStart}T00:00:00`).getTime();
    const end = new Date(`${customEnd}T23:59:59.999`).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
      dateRange = { start, end };
    }
  }

  function handleUploadComplete(newStats: VaultStats) {
    stats = newStats;
    topArtists = newStats.topArtists || [];
    topTracks = newStats.topTracks || [];
    availableYears = computeYears(newStats.firstPlayDate, newStats.lastPlayDate);
    saveLocalCache(newStats, effectiveUserId);
    showArchiveManager = false;
    clearAnalyticsCache();
    refreshKey += 1;
  }

  function handleVaultReset() {
    stats = null;
    topArtists = [];
    topTracks = [];
    availableYears = [];
    dateRange = null;
    customStart = '';
    customEnd = '';
    chartsReady = false;
    showArchiveManager = false;
    saveLocalCache(null, effectiveUserId);
    clearAnalyticsCache();
  }

  function handleSyncComplete() {
    clearAnalyticsCache();
    refreshKey += 1;
  }

  function handleEnrichComplete(enriched: EnrichedTrackPayload[]) {
    if (enriched.length === 0) return;
    const byId = new Map(enriched.map((e) => [e.id, e]));
    topTracks = topTracks.map((t) => {
      const hit = t.uri ? byId.get(t.uri) : undefined;
      if (!hit) return t;
      return {
        ...t,
        albumImageUrl: hit.albumImageUrl || t.albumImageUrl,
        audioPreviewUrl: hit.audioPreviewUrl || t.audioPreviewUrl
      };
    });
  }

  function formatDateCapsule(raw?: string): string {
    if (!raw || raw === 'Unknown') return 'Unknown';
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
    return parsed.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }
</script>

<div class={cn('space-y-6 sm:space-y-8 pb-24', className)}>
  {#if authStore.loading}
    <div class="h-64 flex flex-col items-center justify-center gap-3">
      <Loader2 class="h-8 w-8 text-[#6de09f] animate-spin" />
      <span class="text-xs font-mono text-[#c0c9c0]">Verifying Spotify session...</span>
    </div>
  {:else if !authStore.authenticated}
    <div class="py-10 sm:py-16 max-w-xl mx-auto">
      <GlassCard
        padding="lg"
        class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none text-center space-y-6"
      >
        <div class="h-16 w-16 mx-auto rounded-[20px] bg-[#00522f] flex items-center justify-center border border-[#6de09f]/30 text-[#8afdb9]">
          <Database class="h-8 w-8" />
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-center gap-2">
            <span class="text-xs text-[#6de09f] font-bold uppercase tracking-wider">
              Lifetime Audio Vault
            </span>
            <Badge variant="outline" class="rounded-full bg-[#272c28] text-[#c0c9c0] border-[#404942]/50">
              Auth Required
            </Badge>
          </div>
          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[#e2e3df]">
            Spotify Audio Vault
          </h1>
          <p class="text-sm text-[#c0c9c0] max-w-md mx-auto leading-relaxed">
            Connect with Spotify to upload, analyze, and sync your lifetime historical streaming archive with Cloudflare D1.
          </p>
        </div>

        <div class="flex flex-wrap justify-center gap-2">
          <Badge variant="primary" class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30 px-3 py-1">
            Cloudflare D1 SQL
          </Badge>
          <Badge variant="secondary" class="rounded-full bg-[#364379] text-[#dde1ff] border-[#b7c4ff]/30 px-3 py-1">
            9 Staggered Charts
          </Badge>
          <Badge variant="accent" class="rounded-full bg-[#7d2d0a] text-[#ffdbce] border-[#ffb599]/30 px-3 py-1">
            9 ML Models
          </Badge>
        </div>

        <div class="pt-2 flex justify-center">
          <Button
            size="lg"
            variant="primary"
            class="rounded-full bg-[#6de09f] text-[#00391f] border-[#6de09f] hover:bg-[#8afdb9] font-bold px-7"
            onclick={() => authStore.login('/vault')}
          >
            <LogIn class="h-4 w-4" />
            <span>Connect Spotify to Access Vault</span>
          </Button>
        </div>

        <div class="flex items-center justify-center gap-2 text-xs text-[#8a938b]">
          <ShieldCheck class="h-4 w-4 text-[#6de09f]" />
          <span>Strict multi-user data isolation per Spotify ID</span>
        </div>
      </GlassCard>
    </div>
  {:else}
    <!-- Vault Header Shell -->
    <GlassCard
      padding="lg"
      class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none flex flex-col md:flex-row md:items-center justify-between gap-4"
    >
      <div class="space-y-1.5">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs text-[#6de09f] font-bold uppercase tracking-wider">
            Lifetime Audio Vault OS
          </span>
          <Badge variant="outline" class="rounded-full bg-[#272c28] text-[#c0c9c0] border-[#404942]/50 text-[10px] px-2.5 py-0.5">
            Cloudflare D1 + R2
          </Badge>
          <Badge variant="primary" class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30 text-[10px] px-2.5 py-0.5">
            <HardDrive class="h-2.5 w-2.5" />
            <span>{stats?.isDataInDatabase ? 'Archive Mounted' : 'Vault Ready'}</span>
          </Badge>
        </div>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[#e2e3df]">
          Extended Audio Intelligence
        </h1>
        <p class="text-xs sm:text-sm text-[#c0c9c0]">
          Full-history archive ingestion, sequential staggered analytics waterfall, and behavioral ML telemetry.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href="/"
          class="px-4 py-2 rounded-full text-xs font-semibold bg-[#272c28] text-[#c0c9c0] border border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df] inline-flex items-center gap-1.5 transition-all"
        >
          <Radio class="h-3.5 w-3.5" />
          <span>Live Deck</span>
        </a>

        {#if stats?.isDataInDatabase}
          <Pill
            active={showArchiveManager}
            size="md"
            class="rounded-full {showArchiveManager
              ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
              : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df]'}"
            onclick={() => (showArchiveManager = !showArchiveManager)}
          >
            <UploadCloud class="h-3.5 w-3.5" />
            <span>{showArchiveManager ? 'Hide Archive Manager' : 'Import / Reset Archive'}</span>
          </Pill>
        {/if}
      </div>
    </GlassCard>

    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error={errorObj.error}
        message={errorObj.message}
        endpoint="/api/vault/stats"
        onRetry={() => (refreshKey += 1)}
      />
    {/if}

    {#if !loadingKpi && !stats?.isDataInDatabase}
      <!-- Empty Vault State: Archive Uploader -->
      <VaultUploader
        userId={effectiveUserId}
        hasExistingData={false}
        onDataParsed={handleUploadComplete}
        onVaultReset={handleVaultReset}
      />
    {:else}
      {#if showArchiveManager}
        <VaultUploader
          userId={effectiveUserId}
          hasExistingData={Boolean(stats?.isDataInDatabase)}
          onDataParsed={handleUploadComplete}
          onVaultReset={handleVaultReset}
        />
      {/if}

      <!-- Date Range Filter Pills & Sort Controls -->
      <GlassCard
        padding="md"
        class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-medium text-[#c0c9c0] flex items-center gap-1.5 mr-1">
            <Calendar class="h-3.5 w-3.5 text-[#6de09f]" />
            <span>Filter:</span>
          </span>

          <Pill
            active={!dateRange}
            class="rounded-full {!dateRange
              ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
              : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df]'}"
            onclick={selectAllTime}
          >
            All Time
          </Pill>

          {#each availableYears as year (year)}
            {@const isYearSelected =
              Boolean(dateRange) &&
              new Date(dateRange!.start).getFullYear() === year &&
              new Date(dateRange!.end).getFullYear() === year}
            <Pill
              active={isYearSelected}
              class="rounded-full font-mono tabular-nums {isYearSelected
                ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
                : 'bg-[#272c28] text-[#c0c9c0] border-[#404942]/40 hover:bg-[#323733] hover:text-[#e2e3df]'}"
              onclick={() => selectYear(year)}
            >
              {year}
            </Pill>
          {/each}
        </div>

        <div class="flex flex-wrap items-center gap-3 justify-between lg:justify-end">
          <div class="flex items-center gap-1.5 bg-[#0c0f0d] border border-[#404942]/40 rounded-full px-2.5 py-1">
            <input
              type="date"
              aria-label="Filter start date"
              bind:value={customStart}
              class="bg-transparent text-[11px] font-mono tabular-nums text-[#e2e3df] focus:outline-none px-1.5 py-0.5 border-r border-[#404942]/40"
            />
            <input
              type="date"
              aria-label="Filter end date"
              bind:value={customEnd}
              class="bg-transparent text-[11px] font-mono tabular-nums text-[#e2e3df] focus:outline-none px-1.5 py-0.5"
            />
            <Button
              size="sm"
              variant="outline"
              class="h-6 px-3 text-[10px] rounded-full bg-[#272c28] text-[#e2e3df] border-[#404942]/50 hover:bg-[#323733]"
              onclick={applyCustomDateRange}
            >
              Apply
            </Button>
          </div>

          <div class="flex items-center gap-1 bg-[#0c0f0d] border border-[#404942]/40 rounded-full p-1">
            <Pill
              active={sortBy === 'ms'}
              class="rounded-full {sortBy === 'ms'
                ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
                : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
              onclick={() => (sortBy = 'ms')}
            >
              <Clock class="h-3 w-3" />
              <span>Hours</span>
            </Pill>
            <Pill
              active={sortBy === 'plays'}
              class="rounded-full {sortBy === 'plays'
                ? 'bg-[#6de09f] text-[#00391f] border-[#6de09f] font-semibold'
                : 'bg-transparent text-[#c0c9c0] border-transparent hover:bg-[#272c28] hover:text-[#e2e3df]'}"
              onclick={() => (sortBy = 'plays')}
            >
              <Disc3 class="h-3 w-3" />
              <span>Plays</span>
            </Pill>
          </div>
        </div>
      </GlassCard>

      <!-- Hero Telemetry Band (4 M3 Expressive KPI Capsules) -->
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4" aria-label="Vault KPI telemetry">
        <GlassCard
          hoverable
          padding="md"
          class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none hover:bg-[#1d211e] hover:border-[#6de09f]/40 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="rounded-2xl p-2.5 bg-[#00522f] text-[#8afdb9] shrink-0">
                <Trophy class="h-4 w-4" />
              </div>
              <span class="text-xs font-semibold text-[#c0c9c0] truncate">Total Streams</span>
            </div>
            <Badge
              variant="outline"
              class="rounded-full bg-[#272c28] text-[#8afdb9] border-[#6de09f]/25 text-[9px] px-2 py-0.5"
            >
              ALL-TIME
            </Badge>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-9 w-28 rounded-full" />
          {:else}
            <div>
              <p class="text-3xl sm:text-4xl font-bold text-[#6de09f] tracking-tight tabular-nums leading-none">
                {formatNumber(stats?.totalPlays ?? 0)}
              </p>
              <span class="text-xs text-[#8a938b] block mt-1.5">
                Verified log events
              </span>
            </div>
          {/if}
        </GlassCard>

        <GlassCard
          hoverable
          padding="md"
          class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none hover:bg-[#1d211e] hover:border-[#b7c4ff]/40 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="rounded-2xl p-2.5 bg-[#364379] text-[#dde1ff] shrink-0">
                <Clock class="h-4 w-4" />
              </div>
              <span class="text-xs font-semibold text-[#c0c9c0] truncate">Time Listened</span>
            </div>
            <Badge
              variant="secondary"
              class="rounded-full bg-[#364379] text-[#dde1ff] border-[#b7c4ff]/30 text-[9px] px-2 py-0.5"
            >
              HOURS
            </Badge>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-9 w-28 rounded-full" />
          {:else}
            <div>
              <p class="text-3xl sm:text-4xl font-bold text-[#b7c4ff] tracking-tight tabular-nums leading-none">
                {formatNumber(Math.floor((stats?.totalMsPlayed ?? 0) / 3600000))}
                <span class="text-base font-semibold text-[#c0c9c0]">hrs</span>
              </p>
              <span class="text-xs font-mono tabular-nums text-[#8a938b] block mt-1.5">
                {formatNumber(Math.floor((stats?.totalMsPlayed ?? 0) / 60000))} total minutes
              </span>
            </div>
          {/if}
        </GlassCard>

        <GlassCard
          hoverable
          padding="md"
          class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none hover:bg-[#1d211e] hover:border-[#ffb599]/40 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="rounded-2xl p-2.5 bg-[#7d2d0a] text-[#ffdbce] shrink-0">
                <CalendarDays class="h-4 w-4" />
              </div>
              <span class="text-xs font-semibold text-[#c0c9c0] truncate">First Logged</span>
            </div>
            <Badge
              variant="accent"
              class="rounded-full bg-[#7d2d0a] text-[#ffdbce] border-[#ffb599]/30 text-[9px] px-2 py-0.5"
            >
              GENESIS
            </Badge>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-8 w-28 rounded-full" />
          {:else}
            <div>
              <p class="text-xl sm:text-2xl font-bold text-[#ffb599] tracking-tight tabular-nums truncate leading-tight">
                {formatDateCapsule(stats?.firstPlayDate)}
              </p>
              <span class="text-xs text-[#8a938b] block mt-1.5">
                Account origin timestamp
              </span>
            </div>
          {/if}
        </GlassCard>

        <GlassCard
          hoverable
          padding="md"
          class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none hover:bg-[#1d211e] hover:border-[#f2a2e8]/40 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="rounded-2xl p-2.5 bg-[#f2a2e8]/15 text-[#f2a2e8] shrink-0">
                <CalendarDays class="h-4 w-4" />
              </div>
              <span class="text-xs font-semibold text-[#c0c9c0] truncate">Latest Play</span>
            </div>
            <Badge
              variant="outline"
              class="rounded-full bg-[#f2a2e8]/15 text-[#f2a2e8] border-[#f2a2e8]/30 text-[9px] px-2 py-0.5"
            >
              RECENT
            </Badge>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-8 w-28 rounded-full" />
          {:else}
            <div>
              <p class="text-xl sm:text-2xl font-bold text-[#f2a2e8] tracking-tight tabular-nums truncate leading-tight">
                {formatDateCapsule(stats?.lastPlayDate)}
              </p>
              <span class="text-xs text-[#8a938b] block mt-1.5">
                Last historical event
              </span>
            </div>
          {/if}
        </GlassCard>
      </section>

      <!-- Background Enrichment & Recent Sync Bar -->
      <VaultEnrichmentEngine
        userId={effectiveUserId}
        tracks={topTracks}
        onSyncComplete={handleSyncComplete}
        onEnrichComplete={handleEnrichComplete}
      />

      <!-- Side-by-side Top Artists & Top Tracks Data Grid Tier -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-6" aria-label="Top artists and tracks">
        <TopArtistsGrid
          artists={topArtists}
          loading={loadingArtists}
          {sortBy}
          onsortchange={(s) => (sortBy = s)}
          onselect={(artistName) => (selectedArtist = artistName)}
        />

        <TopTracksGrid
          tracks={topTracks}
          loading={loadingTracks}
          {sortBy}
          onsortchange={(s) => (sortBy = s)}
          onselect={(track) => (selectedTrack = track)}
        />
      </section>

      <!-- Visual Analytics Suite (Staggered Sequential Queue) -->
      <section aria-label="Visual analytics suite">
        <ProgressiveVaultAnalytics
          {dateRange}
          userId={effectiveUserId}
          ready={chartsReady}
          {refreshKey}
          onSelectAlbum={(album) => (selectedAlbum = album)}
        />
      </section>

      <!-- Behavioral AI Hub Section -->
      <section class="space-y-4 pt-2" aria-label="Behavioral AI Hub">
        {#if mlHub}
          {@render mlHub({
            userId: effectiveUserId,
            dateRange: dateRange ?? { start: 0, end: 0 },
            onSelectTrack: (track) => (selectedTrack = track),
            onSelectArtist: (artistName) => (selectedArtist = artistName)
          })}
        {:else}
          <GlassCard
            padding="lg"
            class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none space-y-2"
          >
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5">
                <span class="rounded-2xl p-2 bg-[#7d2d0a] text-[#ffdbce]">
                  <BrainCircuit class="h-4 w-4" />
                </span>
                <span>Behavioral AI Hub (9 Server-Side ML Models)</span>
              </h2>
              <Badge variant="outline" class="rounded-full bg-[#272c28] text-[#c0c9c0] border-[#404942]/50">
                Slot Ready
              </Badge>
            </div>
            <p class="text-xs sm:text-sm text-[#c0c9c0]">
              Pass the <code class="text-[#6de09f] font-mono">mlHub</code> snippet prop to mount the 9 interactive ML intelligence models here.
            </p>
          </GlassCard>
        {/if}
      </section>
    {/if}
  {/if}
</div>

<!-- Deep Dive Inspection Drawers -->
<ArtistDeepDiveDrawer
  artistName={selectedArtist}
  userId={effectiveUserId}
  {dateRange}
  onclose={() => (selectedArtist = null)}
  onselectTrack={(track) => {
    selectedArtist = null;
    selectedTrack = track;
  }}
  onselectAlbum={(album) => {
    selectedArtist = null;
    selectedAlbum = album;
  }}
/>

<AlbumDeepDiveDrawer
  {selectedAlbum}
  userId={effectiveUserId}
  {dateRange}
  onclose={() => (selectedAlbum = null)}
  onselectTrack={(track) => {
    selectedAlbum = null;
    selectedTrack = track;
  }}
/>

<TrackDeepDiveDrawer
  {selectedTrack}
  userId={effectiveUserId}
  {dateRange}
  onclose={() => (selectedTrack = null)}
/>
