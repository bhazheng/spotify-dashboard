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

<GlassCard padding="lg" class="border border-white/10 shadow-xl overflow-hidden h-full">
  <div class="pb-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-foreground">
        <Activity class="h-4 w-4 text-primary" />
        <span>Live Audio Taste Radar &amp; Telemetry</span>
        {#if isLoading}
          <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
        {/if}
      </h3>
      <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
        6-Point Acoustic character polygon modeled on server in real-time.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if dominantVector}
        <Badge variant="primary" class="hidden md:inline-flex px-2 py-0.5">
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
            <div class="flex flex-col items-center justify-center gap-2 text-xs font-mono text-muted-foreground animate-pulse">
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
                  stroke="rgba(235, 219, 178, 0.1)"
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
                  stroke="rgba(235, 219, 178, 0.1)"
                  stroke-width="1"
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  text-anchor={labelPt.x < CENTER - 10 ? 'end' : labelPt.x > CENTER + 10 ? 'start' : 'middle'}
                  dominant-baseline="middle"
                  fill="#fabd2f"
                  font-size="9.5"
                  font-family="ui-monospace, monospace"
                  font-weight="bold"
                >
                  {datum.subject}
                </text>
              {/each}

              <!-- Acoustic Data Polygon -->
              <polygon
                points={polygonPoints}
                fill="#fabd2f"
                fill-opacity="0.32"
                stroke="#fabd2f"
                stroke-width="2"
                stroke-linejoin="round"
              />

              <!-- Interactive Data Vertices -->
              {#each radarData as datum, idx (datum.subject)}
                {@const pt = polarPoint(idx, radarData.length, datum.value)}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? 5.5 : 3.5}
                  fill="#fabd2f"
                  stroke="#282828"
                  stroke-width="1.5"
                  class="cursor-pointer transition-all"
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
                class="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-black/85 border border-primary/30 text-[11px] font-mono text-primary pointer-events-none shadow-lg"
              >
                {radarData[hoveredIdx].subject}: <strong>{radarData[hoveredIdx].value}%</strong>
              </div>
            {/if}
          {:else}
            <div class="text-xs font-mono text-muted-foreground text-center">
              No playback recorded for this timeframe. Stream a few tracks to build your acoustic radar.
            </div>
          {/if}
        </div>

        <!-- Telemetry Metric Cards -->
        <div class="lg:col-span-5 space-y-3">
          <h4 class="text-xs font-mono text-muted-foreground uppercase tracking-wider">
            Server Acoustic Profile Index:
          </h4>

          {#if acousticDNA}
            <div class="grid grid-cols-2 gap-2.5">
              <div class="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Zap class="h-3 w-3 text-primary" /> Energy Index
                </span>
                <p class="text-base font-mono font-bold text-primary">
                  {acousticDNA.energyScore}%
                </p>
              </div>

              <div class="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Music class="h-3 w-3 text-secondary" /> Danceability
                </span>
                <p class="text-base font-mono font-bold text-secondary">
                  {acousticDNA.danceabilityScore}%
                </p>
              </div>

              <div class="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Heart class="h-3 w-3 text-accent" /> Positivity
                </span>
                <p class="text-base font-mono font-bold text-accent">
                  {acousticDNA.valenceScore}%
                </p>
              </div>

              <div class="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
                <span class="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                  <Compass class="h-3 w-3 text-[#d3869b]" /> Mainstream Pop
                </span>
                <p class="text-base font-mono font-bold text-[#d3869b]">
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
