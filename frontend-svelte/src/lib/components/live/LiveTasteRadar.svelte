<script lang="ts">
  import { Activity, Compass, Heart, Loader2, Music, Sparkles, Zap } from 'lucide-svelte';
  import { ApiError, spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { ApiErrorCard, Badge, GlassCard, Tabs } from '$lib/components/ui';
  import type { LiveTelemetryResponse, TimeRange } from '$lib/types';

  const TIME_RANGES: Array<{ id: TimeRange; label: string }> = [
    { id: 'short_term', label: '4 Weeks' },
    { id: 'medium_term', label: '6 Months' },
    { id: 'long_term', label: 'All Time' }
  ];

  const CENTER = 160;
  const RADIUS = 98;
  const RINGS = [20, 40, 60, 80, 100];

  let timeRange = $state<TimeRange>('medium_term');
  let telemetry = $state<LiveTelemetryResponse | null>(null);
  let isLoading = $state(true);
  let errorObj = $state<{ statusCode: number; error: string; message: string } | null>(null);
  let hoveredIdx = $state<number | null>(null);

  async function loadTelemetry() {
    if (!authStore.authenticated) return;
    isLoading = true;
    errorObj = null;
    try {
      telemetry = await spotifyApi.getTelemetry(timeRange, authStore.accessToken);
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
    void timeRange;
    void authStore.authenticated;
    loadTelemetry();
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

<GlassCard padding="lg" class="overflow-hidden h-full">
  <div class="pb-4 border-b border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
        <Activity class="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
          <span>Live Audio Taste Radar &amp; Telemetry</span>
          {#if isLoading}
            <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
          {/if}
        </h3>
        <p class="text-xs font-sans text-on-surface-variant mt-0.5">
          6-Point acoustic character polygon modeled on server in real-time.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2.5">
      {#if dominantVector}
        <Badge variant="primary" class="hidden md:inline-flex px-3 py-1 font-mono tabular-nums">
          <Sparkles class="h-3 w-3" />
          Dominant: {dominantVector.subject} ({dominantVector.value}%)
        </Badge>
      {/if}
      <Tabs
        items={TIME_RANGES}
        value={timeRange}
        onchange={(v) => (timeRange = v as TimeRange)}
      />
    </div>
  </div>

  <div class="pt-6">
    {#if errorObj}
      <ApiErrorCard
        statusCode={errorObj.statusCode}
        error={errorObj.error}
        message={errorObj.message}
        endpoint={`/api/spotify/telemetry?time_range=${timeRange}`}
        onRetry={loadTelemetry}
      />
    {:else}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <!-- SVG Radar Polygon Visualizer -->
        <div class="lg:col-span-7 h-[280px] w-full min-w-0 flex items-center justify-center relative">
          {#if isLoading}
            <div class="flex flex-col items-center justify-center gap-2.5 text-xs font-sans text-on-surface-variant animate-pulse">
              <Loader2 class="h-6 w-6 animate-spin text-primary" />
              <span>Computing server acoustic polygon telemetry...</span>
            </div>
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
                  stroke="rgba(192, 201, 192, 0.16)"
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
                  stroke="rgba(192, 201, 192, 0.16)"
                  stroke-width="1"
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  text-anchor={labelPt.x < CENTER - 10 ? 'end' : labelPt.x > CENTER + 10 ? 'start' : 'middle'}
                  dominant-baseline="middle"
                  fill="#6de09f"
                  font-size="10"
                  font-family="Plus Jakarta Sans, sans-serif"
                  font-weight="700"
                >
                  {datum.subject}
                </text>
              {/each}

              <!-- Acoustic Data Polygon -->
              <polygon
                points={polygonPoints}
                fill="#6de09f"
                fill-opacity="0.28"
                stroke="#6de09f"
                stroke-width="2.2"
                stroke-linejoin="round"
              />

              <!-- Interactive Data Vertices -->
              {#each radarData as datum, idx (datum.subject)}
                {@const pt = polarPoint(idx, radarData.length, datum.value)}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? 6 : 4}
                  fill="#6de09f"
                  stroke="#1d211e"
                  stroke-width="2"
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
                class="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-surface-container-highest border border-primary/40 text-xs font-sans text-on-surface pointer-events-none shadow-lg"
              >
                {radarData[hoveredIdx].subject}: <strong class="font-mono tabular-nums text-primary">{radarData[hoveredIdx].value}%</strong>
              </div>
            {/if}
          {:else}
            <div class="text-xs font-sans text-on-surface-variant text-center">
              No playback recorded for this timeframe. Stream a few tracks to build your acoustic radar.
            </div>
          {/if}
        </div>

        <!-- Telemetry Metric Cards -->
        <div class="lg:col-span-5 space-y-3">
          <h4 class="text-xs font-sans font-bold text-on-surface-variant uppercase tracking-wider">
            Server Acoustic Profile Index
          </h4>

          {#if acousticDNA}
            <div class="grid grid-cols-2 gap-3">
              <div class="p-3.5 rounded-2xl bg-surface-container-high/80 border border-outline-variant/30 space-y-1">
                <span class="text-[11px] font-sans text-on-surface-variant flex items-center gap-1.5">
                  <Zap class="h-3.5 w-3.5 text-primary" /> Energy Index
                </span>
                <p class="text-lg font-mono tabular-nums font-bold text-primary">
                  {acousticDNA.energyScore}%
                </p>
              </div>

              <div class="p-3.5 rounded-2xl bg-surface-container-high/80 border border-outline-variant/30 space-y-1">
                <span class="text-[11px] font-sans text-on-surface-variant flex items-center gap-1.5">
                  <Music class="h-3.5 w-3.5 text-secondary" /> Danceability
                </span>
                <p class="text-lg font-mono tabular-nums font-bold text-secondary">
                  {acousticDNA.danceabilityScore}%
                </p>
              </div>

              <div class="p-3.5 rounded-2xl bg-surface-container-high/80 border border-outline-variant/30 space-y-1">
                <span class="text-[11px] font-sans text-on-surface-variant flex items-center gap-1.5">
                  <Heart class="h-3.5 w-3.5 text-tertiary" /> Positivity
                </span>
                <p class="text-lg font-mono tabular-nums font-bold text-tertiary">
                  {acousticDNA.valenceScore}%
                </p>
              </div>

              <div class="p-3.5 rounded-2xl bg-surface-container-high/80 border border-outline-variant/30 space-y-1">
                <span class="text-[11px] font-sans text-on-surface-variant flex items-center gap-1.5">
                  <Compass class="h-3.5 w-3.5 text-chart-5" /> Mainstream Pop
                </span>
                <p class="text-lg font-mono tabular-nums font-bold text-chart-5">
                  {acousticDNA.popularityScore}%
                </p>
              </div>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</GlassCard>
