<script lang="ts">
  import { untrack } from 'svelte';
  import { runStaggeredQueue } from '$lib/api/client';
  import { Badge, M3Card, M3LoadingIndicator, M3WavyProgress } from '$lib/components/ui';
  import type {
    AlbumSummary,
    AnalyticsMetricType,
    BehaviorAnalytics,
    CalendarAnalytics,
    DateRangeFilter,
    DiscoveryAnalytics,
    DurationSpectrumAnalytics,
    GoldenHourAnalytics,
    SessionsAnalytics,
    TopGenresAnalytics,
    VelocityPoint
  } from '$lib/types';
  import {
    buildAnalyticsCacheKey,
    clearAnalyticsCache,
    fetchChartMetric,
    getCachedAnalytics,
    getClientTzOffset,
    type ChartState
  } from './analytics-cache';
  import TopAlbumsGallery from './TopAlbumsGallery.svelte';
  import TopGenresSpectrum from './TopGenresSpectrum.svelte';
  import MonthlyVelocityBarometer from './MonthlyVelocityBarometer.svelte';
  import CalendarStreakHeatmap from './CalendarStreakHeatmap.svelte';
  import DiscoveryVsComfortZone from './DiscoveryVsComfortZone.svelte';
  import TrackDurationSpectrum from './TrackDurationSpectrum.svelte';
  import ListeningSessionAnalyzer from './ListeningSessionAnalyzer.svelte';
  import CircularGoldenHourClock from './CircularGoldenHourClock.svelte';
  import ListeningBehaviorBreakdown from './ListeningBehaviorBreakdown.svelte';

  interface Props {
    dateRange?: DateRangeFilter | null;
    userId?: string;
    ready?: boolean;
    refreshKey?: number;
    staggerDelayMs?: number;
    onSelectAlbum?: (album: { name: string; artist: string }) => void;
    onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let {
    dateRange = null,
    userId = undefined,
    ready = true,
    refreshKey = 0,
    staggerDelayMs = 160,
    onSelectAlbum,
    onSelectTrack
  }: Props = $props();

  const CHART_ORDER: Array<Exclude<AnalyticsMetricType, 'all'>> = [
    'albums',
    'genres',
    'velocity',
    'calendar',
    'discovery',
    'duration',
    'sessions',
    'golden-hour',
    'behavior'
  ];

  function createEmptyState<T>(): ChartState<T> {
    return { data: null, loading: true, error: null };
  }

  let albumsState = $state<ChartState<AlbumSummary[]>>(createEmptyState());
  let genresState = $state<ChartState<TopGenresAnalytics>>(createEmptyState());
  let velocityState = $state<ChartState<VelocityPoint[]>>(createEmptyState());
  let calendarState = $state<ChartState<CalendarAnalytics>>(createEmptyState());
  let discoveryState = $state<ChartState<DiscoveryAnalytics>>(createEmptyState());
  let durationState = $state<ChartState<DurationSpectrumAnalytics>>(createEmptyState());
  let sessionsState = $state<ChartState<SessionsAnalytics>>(createEmptyState());
  let goldenHourState = $state<ChartState<GoldenHourAnalytics>>(createEmptyState());
  let behaviorState = $state<ChartState<BehaviorAnalytics>>(createEmptyState());

  let loadedCount = $state(0);
  let lastRefreshKey = 0;

  function applyChartState<T>(
    chart: Exclude<AnalyticsMetricType, 'all'>,
    next: ChartState<T>
  ) {
    switch (chart) {
      case 'albums':
        albumsState = next as ChartState<AlbumSummary[]>;
        break;
      case 'genres':
        genresState = next as ChartState<TopGenresAnalytics>;
        break;
      case 'velocity':
        velocityState = next as ChartState<VelocityPoint[]>;
        break;
      case 'calendar':
        calendarState = next as ChartState<CalendarAnalytics>;
        break;
      case 'discovery':
        discoveryState = next as ChartState<DiscoveryAnalytics>;
        break;
      case 'duration':
        durationState = next as ChartState<DurationSpectrumAnalytics>;
        break;
      case 'sessions':
        sessionsState = next as ChartState<SessionsAnalytics>;
        break;
      case 'golden-hour':
        goldenHourState = next as ChartState<GoldenHourAnalytics>;
        break;
      case 'behavior':
        behaviorState = next as ChartState<BehaviorAnalytics>;
        break;
    }
  }

  async function retryChart(chart: Exclude<AnalyticsMetricType, 'all'>) {
    applyChartState(chart, { data: null, loading: true, error: null });
    try {
      const tzOffset = getClientTzOffset();
      const result = await fetchChartMetric(chart, { userId, dateRange, tzOffset });
      applyChartState(chart, { data: result, loading: false, error: null });
    } catch (err) {
      applyChartState(chart, {
        data: null,
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load chart metric'
      });
    }
  }

  $effect(() => {
    const currentReady = ready;
    const currentUser = userId;
    const start = dateRange?.start ?? 0;
    const end = dateRange?.end ?? 0;
    const currentRefresh = refreshKey;

    if (!currentReady) return;

    if (currentRefresh !== lastRefreshKey) {
      lastRefreshKey = currentRefresh;
      clearAnalyticsCache();
    }

    const controller = new AbortController();
    const tzOffset = getClientTzOffset();
    const activeRange = start > 0 || end > 0 ? { start, end } : null;

    untrack(() => {
      let initialLoaded = 0;

      // Hydrate any cached charts immediately, queue uncached charts sequentially
      const uncachedCharts: Array<Exclude<AnalyticsMetricType, 'all'>> = [];

      for (const chart of CHART_ORDER) {
        const key = buildAnalyticsCacheKey(chart, currentUser, activeRange, tzOffset);
        const cached = getCachedAnalytics(key);
        if (cached !== null) {
          applyChartState(chart, { data: cached, loading: false, error: null });
          initialLoaded++;
        } else {
          applyChartState(chart, { data: null, loading: true, error: null });
          uncachedCharts.push(chart);
        }
      }
      loadedCount = initialLoaded;

      if (uncachedCharts.length > 0) {
        // Staggered waves of 3 concurrent charts (protects Cloudflare isolates while 3x faster than serial)
        const WAVE_SIZE = 3;
        const waves: Array<() => Promise<boolean[]>> = [];
        for (let i = 0; i < uncachedCharts.length; i += WAVE_SIZE) {
          const batch = uncachedCharts.slice(i, i + WAVE_SIZE);
          waves.push(() =>
            Promise.all(
              batch.map(async (chart) => {
                try {
                  const result = await fetchChartMetric(chart, {
                    userId: currentUser,
                    dateRange: activeRange,
                    tzOffset
                  });
                  if (!controller.signal.aborted) {
                    applyChartState(chart, { data: result, loading: false, error: null });
                    loadedCount++;
                  }
                  return true;
                } catch (err) {
                  if (!controller.signal.aborted) {
                    applyChartState(chart, {
                      data: null,
                      loading: false,
                      error: err instanceof Error ? err.message : 'Failed to fetch chart data'
                    });
                    loadedCount++;
                  }
                  return false;
                }
              })
            )
          );
        }

        const delay = Math.min(120, Math.max(40, Math.round(staggerDelayMs / 2)));
        void runStaggeredQueue(waves, delay, undefined, controller.signal);
      }
    });

    return () => {
      controller.abort();
    };
  });
</script>

<div class="space-y-6 pt-2">
  {#if loadedCount < CHART_ORDER.length}
    <M3Card variant="filled" radius="xl" padding="sm" class="bg-surface-container-low space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 text-xs text-on-surface-variant">
          <M3LoadingIndicator size="sm" contained={false} />
          <span>Loading your listening charts</span>
        </div>
        <Badge variant="secondary" class="tabular-nums text-[11px] px-3 py-1">
          {loadedCount} of {CHART_ORDER.length} ready
        </Badge>
      </div>
      <M3WavyProgress value={loadedCount} max={CHART_ORDER.length} height={10} />
    </M3Card>
  {/if}

  <!-- 1: Top Albums Vinyl Gallery -->
  <TopAlbumsGallery
    data={albumsState.data}
    loading={albumsState.loading}
    error={albumsState.error}
    onRetry={() => retryChart('albums')}
    {onSelectAlbum}
  />

  <!-- 2: Top Genres & Sound Spectrum -->
  <TopGenresSpectrum
    data={genresState.data}
    loading={genresState.loading}
    error={genresState.error}
    onRetry={() => retryChart('genres')}
  />

  <!-- 3: Monthly Velocity & Peak Barometer -->
  <MonthlyVelocityBarometer
    data={velocityState.data}
    loading={velocityState.loading}
    error={velocityState.error}
    onRetry={() => retryChart('velocity')}
  />

  <!-- 4: 365-Day Daily Activity Matrix -->
  <CalendarStreakHeatmap
    data={calendarState.data}
    loading={calendarState.loading}
    error={calendarState.error}
    onRetry={() => retryChart('calendar')}
  />

  <!-- 5: Discovery vs Comfort Zone Timeline -->
  <DiscoveryVsComfortZone
    data={discoveryState.data}
    loading={discoveryState.loading}
    error={discoveryState.error}
    onRetry={() => retryChart('discovery')}
  />

  <!-- 6: Deep Statistical Metrics Grid -->
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <TrackDurationSpectrum
      data={durationState.data}
      loading={durationState.loading}
      error={durationState.error}
      onRetry={() => retryChart('duration')}
    />

    <ListeningSessionAnalyzer
      data={sessionsState.data}
      loading={sessionsState.loading}
      error={sessionsState.error}
      onRetry={() => retryChart('sessions')}
    />

    <CircularGoldenHourClock
      data={goldenHourState.data}
      loading={goldenHourState.loading}
      error={goldenHourState.error}
      onRetry={() => retryChart('golden-hour')}
    />
  </div>

  <!-- 7: Full-Width Listening Behavior, Skip Depth & Top 10 Leaderboards -->
  <ListeningBehaviorBreakdown
    data={behaviorState.data}
    loading={behaviorState.loading}
    error={behaviorState.error}
    onRetry={() => retryChart('behavior')}
    {onSelectTrack}
  />
</div>
