<script lang="ts">
  import { untrack } from 'svelte';
  import { Activity, Compass, Heart, Music, Sparkles, Zap } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import {
    ApiErrorCard,
    Badge,
    M3ButtonGroup,
    M3Card,
    M3LoadingIndicator,
    M3Shape,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
  import type { LiveTelemetryResponse, TimeRange } from '$lib/types';

  const TIME_RANGES: M3ButtonGroupOption[] = [
    { value: 'short_term', label: '4 Weeks' },
    { value: 'medium_term', label: '6 Months' },
    { value: 'long_term', label: 'All Time' }
  ];

  const CENTER = 160;
  const RADIUS = 98;
  const RINGS = [20, 40, 60, 80, 100];

  let timeRange = $state<TimeRange>('medium_term');
  let telemetry = $state<LiveTelemetryResponse | null>(null);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);
  let hoveredIdx = $state<number | null>(null);

  async function loadTelemetry(range: TimeRange) {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      telemetry = await spotifyApi.getTelemetry(range, authStore.accessToken);
    } catch (err) {
      if (err instanceof ApiError) {
        errorObj = {
          statusCode: err.statusCode,
          error: (err.details.error as string) || 'Telemetry Computation Failed',
          message: err.message
        };
      } else {
        errorObj = {
          statusCode: 500,
          error: 'Telemetry Computation Failed',
          message: err instanceof Error ? err.message : 'Unknown error'
        };
      }
    } finally {
      isLoading = false;
    }
  }

  $effect(() => {
    const activeRange = timeRange;
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadTelemetry(activeRange);
    });
  });

  let radarData = $derived(telemetry?.radarData || []);
  let dominantVector = $derived(telemetry?.dominantVector || null);
  let acousticDNA = $derived(telemetry?.acousticDNA || null);

  function polarPoint(index: number, total: number, pct: number): { x: number; y: number } {
    const angle = (Math.PI * 2 * index) / Math.max(1, total) - Math.PI / 2;
    const r = (pct / 100) * RADIUS;
    return {
      x: CENTER + Math.cos(angle) * r,
      y: CENTER + Math.sin(angle) * r
    };
  }

  let polygonPoints = $derived(
    radarData
      .map((d, idx) => {
        const pt = polarPoint(idx, radarData.length, d.value);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ')
  );
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="overflow-hidden h-full flex flex-col justify-between gap-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="softBurst" size={44} tone="primary">
        <Activity class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Live Audio Taste Radar
        </h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          6-point acoustic character polygon modeled in real time
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      {#if dominantVector}
        <Badge variant="primary" class="hidden md:inline-flex px-3 py-1">
          <Sparkles class="h-3 w-3" />
          <span>{dominantVector.subject}</span>
          <span class="font-mono tabular-nums">{dominantVector.value}%</span>
        </Badge>
      {/if}
      <M3ButtonGroup
        options={TIME_RANGES}
        value={timeRange}
        onchange={(v) => (timeRange = v as TimeRange)}
        size="sm"
        variant="tonal"
        ariaLabel="Taste radar time range"
      />
    </div>
  </div>

  <div>
    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error={errorObj.error}
        message={errorObj.message}
        endpoint={`/api/spotify/telemetry?time_range=${timeRange}`}
        onRetry={() => loadTelemetry(timeRange)}
      />
    {:else}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <!-- SVG Radar Polygon Visualizer -->
        <div class="lg:col-span-7 h-[280px] w-full min-w-0 flex items-center justify-center relative">
          {#if isLoading}
            <M3LoadingIndicator size="md" label="Modeling acoustic radar..." />
          {:else if radarData.length > 0}
            <svg viewBox="0 0 320 320" class="w-full h-full max-h-[280px] select-none" role="img" aria-label="6-point acoustic radar chart">
              <!-- Concentric Grid Polygons -->
              {#each RINGS as ring (ring)}
                {@const ringPoints = radarData
                  .map((_, i) => {
                    const p = polarPoint(i, radarData.length, ring);
                    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                  })
                  .join(' ')}
                <polygon
                  points={ringPoints}
                  fill="none"
                  stroke="var(--md-sys-color-outline-variant)"
                  stroke-opacity="0.45"
                  stroke-width="1"
                />
              {/each}

              <!-- Radial Axis Lines & Labels -->
              {#each radarData as datum, idx (datum.subject)}
                {@const outer = polarPoint(idx, radarData.length, 100)}
                {@const labelPt = polarPoint(idx, radarData.length, 124)}
                <line
                  x1={CENTER}
                  y1={CENTER}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="var(--md-sys-color-outline-variant)"
                  stroke-opacity="0.45"
                  stroke-width="1"
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  text-anchor={labelPt.x < CENTER - 10 ? 'end' : labelPt.x > CENTER + 10 ? 'start' : 'middle'}
                  dominant-baseline="middle"
                  fill={hoveredIdx === idx ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface-variant)'}
                  font-size="10.5"
                  font-family="var(--font-heading)"
                  font-weight="600"
                >
                  {datum.subject}
                </text>
              {/each}

              <!-- Acoustic Data Polygon -->
              <polygon
                points={polygonPoints}
                fill="var(--chart-1)"
                fill-opacity="0.26"
                stroke="var(--chart-1)"
                stroke-width="2.4"
                stroke-linejoin="round"
              />

              <!-- Interactive Data Vertices -->
              {#each radarData as datum, idx (datum.subject)}
                {@const pt = polarPoint(idx, radarData.length, datum.value)}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? 6.5 : 4.5}
                  fill="var(--chart-1)"
                  stroke="var(--md-sys-color-surface-container)"
                  stroke-width="2.5"
                  class="cursor-pointer transition-all duration-200"
                  role="button"
                  tabindex="0"
                  aria-label="{datum.subject}: {datum.value}%"
                  onmouseenter={() => (hoveredIdx = idx)}
                  onmouseleave={() => (hoveredIdx = null)}
                  onfocus={() => (hoveredIdx = idx)}
                  onblur={() => (hoveredIdx = null)}
                />
              {/each}
            </svg>

            {#if hoveredIdx !== null && radarData[hoveredIdx]}
              <div
                class="absolute bottom-2 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-surface-container-highest text-xs font-sans text-on-surface pointer-events-none shadow-lg flex items-center gap-1.5"
              >
                <span class="font-medium">{radarData[hoveredIdx].subject}</span>
                <strong class="font-mono tabular-nums text-primary">{radarData[hoveredIdx].value}%</strong>
              </div>
            {/if}
          {:else}
            <div class="type-body-medium text-on-surface-variant text-center max-w-xs">
              No playback recorded for this timeframe. Stream a few tracks to build your acoustic radar.
            </div>
          {/if}
        </div>

        <!-- Telemetry Metric Cards -->
        <div class="lg:col-span-5 space-y-3">
          <h4 class="type-label-medium text-on-surface-variant uppercase tracking-wider">
            Acoustic Profile Index
          </h4>

          {#if acousticDNA}
            <div class="grid grid-cols-2 gap-3">
              <div class="p-4 rounded-[20px] bg-surface-container-high space-y-1.5">
                <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
                  <Zap class="h-3.5 w-3.5" style="color: var(--chart-1)" /> Energy
                </span>
                <p class="text-xl font-mono tabular-nums font-bold" style="color: var(--chart-1)">
                  {acousticDNA.energyScore}%
                </p>
              </div>

              <div class="p-4 rounded-[20px] bg-surface-container-high space-y-1.5">
                <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
                  <Music class="h-3.5 w-3.5" style="color: var(--chart-2)" /> Danceability
                </span>
                <p class="text-xl font-mono tabular-nums font-bold" style="color: var(--chart-2)">
                  {acousticDNA.danceabilityScore}%
                </p>
              </div>

              <div class="p-4 rounded-[20px] bg-surface-container-high space-y-1.5">
                <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
                  <Heart class="h-3.5 w-3.5" style="color: var(--chart-3)" /> Positivity
                </span>
                <p class="text-xl font-mono tabular-nums font-bold" style="color: var(--chart-3)">
                  {acousticDNA.valenceScore}%
                </p>
              </div>

              <div class="p-4 rounded-[20px] bg-surface-container-high space-y-1.5">
                <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
                  <Compass class="h-3.5 w-3.5" style="color: var(--chart-5)" /> Mainstream
                </span>
                <p class="text-xl font-mono tabular-nums font-bold" style="color: var(--chart-5)">
                  {acousticDNA.popularityScore}%
                </p>
              </div>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</M3Card>
