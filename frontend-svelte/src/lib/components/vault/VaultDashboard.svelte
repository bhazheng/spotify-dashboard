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
    LogIn,
    Radio,
    ShieldCheck,
    Sparkles,
    Trophy,
    UploadCloud
  } from 'lucide-svelte';
  import { ApiError, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { cn } from '$lib/utils/cn';
  import { formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    Badge,
    Button,
    M3ButtonGroup,
    M3Card,
    M3Chip,
    M3LoadingIndicator,
    M3Shape,
    M3SplitButton,
    Skeleton,
    type M3ButtonGroupOption,
    type M3SplitButtonItem
  } from '$lib/components/ui';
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

  let enrichmentEngineRef = $state<{
    syncRecent: () => Promise<void>;
    enrichMetadata: () => Promise<void>;
  } | null>(null);

  let effectiveUserId = $derived(authStore.user?.id || authStore.user?.email || '');

  const sortOptions: M3ButtonGroupOption[] = [
    { value: 'ms', label: 'Play Time', icon: Clock as unknown as M3ButtonGroupOption['icon'] },
    { value: 'plays', label: 'Play Count', icon: Disc3 as unknown as M3ButtonGroupOption['icon'] }
  ];

  let archiveMenuItems = $derived<M3SplitButtonItem[]>([
    {
      label: 'Sync Recent Plays',
      description: 'Pull your latest Spotify streams',
      onclick: () => {
        void enrichmentEngineRef?.syncRecent();
      }
    },
    {
      label: 'Enrich Catalog',
      description: 'Fetch missing cover art & previews',
      onclick: () => {
        void enrichmentEngineRef?.enrichMetadata();
      }
    },
    {
      label: 'Refresh Telemetry',
      description: 'Reload vault totals and all 9 charts',
      onclick: () => {
        clearAnalyticsCache();
        refreshKey += 1;
      }
    },
    {
      label: showArchiveManager ? 'Hide Archive Manager' : 'Show Archive Manager',
      description: 'Import Spotify ZIPs or reset your vault',
      onclick: () => {
        showArchiveManager = !showArchiveManager;
      }
    }
  ]);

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
        message: err instanceof Error ? err.message : 'Unable to load your listening vault.'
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
    <div class="h-72 flex items-center justify-center">
      <M3LoadingIndicator size="lg" contained label="Loading your listening vault..." />
    </div>
  {:else if !authStore.authenticated}
    <div class="py-10 sm:py-16 max-w-xl mx-auto">
      <M3Card
        variant="filled"
        radius="2xl"
        padding="lg"
        class="text-center space-y-6"
      >
        <M3Shape shape="softBurst" size={76} tone="primary" class="mx-auto">
          <Database class="h-8 w-8" />
        </M3Shape>

        <div class="space-y-2.5">
          <div class="flex items-center justify-center gap-2">
            <Badge variant="primary" class="px-3 py-1">
              <Sparkles class="h-3 w-3" />
              <span>Personal Music Archive</span>
            </Badge>
            <Badge variant="muted" class="px-3 py-1">
              Sign In Required
            </Badge>
          </div>
          <h1 class="type-headline-large text-on-surface">
            Lifetime Audio Vault
          </h1>
          <p class="type-body-large text-sm sm:text-base text-on-surface-variant max-w-md mx-auto">
            Connect your Spotify account to import your complete listening history, explore interactive charts, and uncover long-term listening patterns.
          </p>
        </div>

        <div class="flex flex-wrap justify-center gap-2">
          <Badge variant="primary" class="px-3.5 py-1">
            Private Cloud Archive
          </Badge>
          <Badge variant="secondary" class="px-3.5 py-1">
            9 Visual Charts
          </Badge>
          <Badge variant="tertiary" class="px-3.5 py-1">
            9 Listening Insights
          </Badge>
        </div>

        <div class="pt-2 flex justify-center">
          <Button
            size="xl"
            variant="filled"
            onclick={() => authStore.login('/vault')}
          >
            <LogIn class="h-5 w-5" />
            <span>Connect Spotify to Access Vault</span>
          </Button>
        </div>

        <div class="flex items-center justify-center gap-2 text-xs text-on-surface-variant">
          <ShieldCheck class="h-4 w-4 text-primary shrink-0" />
          <span>Your listening archive stays private to your Spotify account</span>
        </div>
      </M3Card>
    </div>
  {:else}
    <!-- Editorial Vault Header -->
    <M3Card
      variant="filled"
      radius="2xl"
      padding="lg"
      class="flex flex-col md:flex-row md:items-center justify-between gap-5"
    >
      <div class="space-y-2">
        <div class="flex items-center gap-2 flex-wrap">
          <Badge variant="primary" class="px-3 py-1">
            <HardDrive class="h-3 w-3" />
            <span>{stats?.isDataInDatabase ? 'Archive Ready' : 'Vault Ready'}</span>
          </Badge>
          <Badge variant="secondary" class="px-3 py-1">
            Cloud Archive
          </Badge>
        </div>
        <h1 class="type-display-small text-on-surface">
          Lifetime Vault
        </h1>
        <p class="type-body-medium text-on-surface-variant max-w-2xl">
          Every stream you have ever played, organized into interactive timelines, artist deep dives, and listening insights.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 shrink-0">
        <a
          href="/"
          class="m3-state-layer h-11 px-5 rounded-full active:rounded-[14px] text-sm font-semibold bg-surface-container-high text-on-surface hover:bg-surface-container-highest inline-flex items-center gap-2 transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-95"
        >
          <Radio class="h-4 w-4 text-primary" />
          <span>Live Listening</span>
        </a>

        {#if stats?.isDataInDatabase}
          <M3SplitButton
            label={showArchiveManager ? 'Hide Archive' : 'Import Archive'}
            icon={UploadCloud as unknown as M3ButtonGroupOption['icon']}
            variant="primary"
            size="md"
            onclick={() => (showArchiveManager = !showArchiveManager)}
            items={archiveMenuItems}
          />
        {/if}
      </div>
    </M3Card>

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

      <!-- Expressive Color-Blocked Hero KPI Band -->
      <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Vault KPI telemetry">
        <!-- Card 1: Total Streams -->
        <M3Card
          variant="tonal-primary"
          radius="2xl"
          padding="md"
          class="flex flex-col justify-between gap-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <M3Shape
                shape="softBurst"
                size={44}
                tone="none"
                class="text-primary [&>.m3-shape-fg]:text-on-primary"
              >
                <Trophy class="h-5 w-5" />
              </M3Shape>
              <span class="type-label-large text-on-primary-container/90 truncate">Total Streams</span>
            </div>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-10 w-32 rounded-full bg-on-primary-container/15" />
          {:else}
            <div>
              <p class="type-display-small text-on-primary-container tabular-nums leading-none">
                {formatNumber(stats?.totalPlays ?? 0)}
              </p>
              <span class="type-body-medium text-xs text-on-primary-container/80 block mt-2">
                Verified music plays
              </span>
            </div>
          {/if}
        </M3Card>

        <!-- Card 2: Hours Streamed -->
        <M3Card
          variant="tonal-secondary"
          radius="2xl"
          padding="md"
          class="flex flex-col justify-between gap-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <M3Shape
                shape="cookie9"
                size={44}
                tone="none"
                class="text-secondary [&>.m3-shape-fg]:text-on-secondary"
              >
                <Clock class="h-5 w-5" />
              </M3Shape>
              <span class="type-label-large text-on-secondary-container/90 truncate">Hours Streamed</span>
            </div>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-10 w-32 rounded-full bg-on-secondary-container/15" />
          {:else}
            <div>
              <p class="type-display-small text-on-secondary-container tabular-nums leading-none">
                {formatNumber(Math.floor((stats?.totalMsPlayed ?? 0) / 3600000))}
                <span class="type-title-medium text-on-secondary-container/80">hrs</span>
              </p>
              <span class="type-body-medium text-xs tabular-nums text-on-secondary-container/80 block mt-2">
                {formatNumber(Math.floor((stats?.totalMsPlayed ?? 0) / 60000))} total minutes
              </span>
            </div>
          {/if}
        </M3Card>

        <!-- Card 3: First Logged -->
        <M3Card
          variant="tonal-tertiary"
          radius="2xl"
          padding="md"
          class="flex flex-col justify-between gap-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <M3Shape
                shape="clover4"
                size={44}
                tone="none"
                class="text-tertiary [&>.m3-shape-fg]:text-on-tertiary"
              >
                <CalendarDays class="h-5 w-5" />
              </M3Shape>
              <span class="type-label-large text-on-tertiary-container/90 truncate">First Logged</span>
            </div>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-9 w-32 rounded-full bg-on-tertiary-container/15" />
          {:else}
            <div>
              <p class="type-headline-small text-on-tertiary-container tabular-nums truncate leading-tight">
                {formatDateCapsule(stats?.firstPlayDate)}
              </p>
              <span class="type-body-medium text-xs text-on-tertiary-container/80 block mt-2">
                Earliest saved play
              </span>
            </div>
          {/if}
        </M3Card>

        <!-- Card 4: Latest Play -->
        <M3Card
          variant="elevated"
          radius="2xl"
          padding="md"
          class="flex flex-col justify-between gap-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <M3Shape
                shape="sunny"
                size={44}
                tone="primary"
              >
                <CalendarDays class="h-5 w-5" />
              </M3Shape>
              <span class="type-label-large text-on-surface-variant truncate">Latest Play</span>
            </div>
          </div>
          {#if loadingKpi}
            <Skeleton class="h-9 w-32 rounded-full" />
          {:else}
            <div>
              <p class="type-headline-small text-primary tabular-nums truncate leading-tight">
                {formatDateCapsule(stats?.lastPlayDate)}
              </p>
              <span class="type-body-medium text-xs text-on-surface-variant block mt-2">
                Most recent stream
              </span>
            </div>
          {/if}
        </M3Card>
      </section>

      <!-- Borderless Filter & Sort Bar -->
      <M3Card
        variant="filled"
        radius="xl"
        padding="md"
        class="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5 mr-1">
            <Calendar class="h-3.5 w-3.5 text-primary" />
            <span>Timeframe:</span>
          </span>

          <M3Chip
            selected={!dateRange}
            showCheck={true}
            onclick={selectAllTime}
          >
            All Time
          </M3Chip>

          {#each availableYears as year (year)}
            {@const isYearSelected =
              Boolean(dateRange) &&
              new Date(dateRange!.start).getFullYear() === year &&
              new Date(dateRange!.end).getFullYear() === year}
            <M3Chip
              selected={isYearSelected}
              showCheck={true}
              class="tabular-nums"
              onclick={() => selectYear(year)}
            >
              {year}
            </M3Chip>
          {/each}
        </div>

        <div class="flex flex-wrap items-center gap-3 justify-between lg:justify-end">
          <div class="flex items-center gap-1.5 bg-surface-container-lowest rounded-full px-3 py-1">
            <input
              type="date"
              aria-label="Filter start date"
              bind:value={customStart}
              class="bg-transparent text-xs tabular-nums text-on-surface focus:outline-none px-1.5 py-0.5"
            />
            <span class="text-outline text-xs">–</span>
            <input
              type="date"
              aria-label="Filter end date"
              bind:value={customEnd}
              class="bg-transparent text-xs tabular-nums text-on-surface focus:outline-none px-1.5 py-0.5"
            />
            <Button
              size="xs"
              variant="tonal"
              onclick={applyCustomDateRange}
            >
              Apply
            </Button>
          </div>

          <M3ButtonGroup
            options={sortOptions}
            value={sortBy}
            onchange={(val) => (sortBy = val as 'plays' | 'ms')}
            size="sm"
            variant="primary"
            ariaLabel="Sort vault items"
          />
        </div>
      </M3Card>

      <!-- Background Enrichment & Recent Sync Bar -->
      <VaultEnrichmentEngine
        bind:this={enrichmentEngineRef}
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
          onSelectTrack={(track) => (selectedTrack = track)}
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
          <M3Card
            variant="filled"
            radius="xl"
            padding="lg"
            class="space-y-2"
          >
            <div class="flex items-center justify-between gap-2">
              <h2 class="type-title-large text-on-surface flex items-center gap-3">
                <M3Shape shape="cookie6" size={38} tone="tertiary">
                  <BrainCircuit class="h-4 w-4" />
                </M3Shape>
                <span>Listening Intelligence (5 Models)</span>
              </h2>
              <Badge variant="secondary">
                Ready
              </Badge>
            </div>
            <p class="type-body-medium text-on-surface-variant">
              Connect the <code class="text-primary font-semibold">mlHub</code> slot to display the 9 interactive listening intelligence models.
            </p>
          </M3Card>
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
