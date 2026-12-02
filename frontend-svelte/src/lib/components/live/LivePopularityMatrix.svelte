<script lang="ts">
  import { Flame, Globe, Loader2, Sparkles } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Badge, GlassCard } from '$lib/components/ui';
  import type { LiveTelemetryResponse } from '$lib/types';

  const M3_CHART_COLORS = ['#6de09f', '#b7c4ff', '#ffb599', '#ffd97d', '#f2a2e8', '#7ad4f0'];

  let telemetry = $state<LiveTelemetryResponse | null>(null);
  let isLoading = $state(true);
  let hoveredIdx = $state<number | null>(null);

  async function loadMatrix() {
    if (!authStore.authenticated) return;
    isLoading = true;
    try {
      telemetry = await spotifyApi.getTelemetry('medium_term', authStore.accessToken);
    } catch {
      telemetry = null;
    } finally {
      isLoading = false;
    }
  }

  $effect(() => {
    void authStore.authenticated;
    loadMatrix();
  });

  let matrix = $derived(telemetry?.matrix);
  let chartData = $derived(matrix?.chartData || []);
  let topMainstream = $derived(matrix?.topMainstream || null);
  let topUnderground = $derived(matrix?.topUnderground || null);
  let avgPopularity = $derived(matrix?.avgPopularity || 0);
</script>

<GlassCard padding="lg" class="overflow-hidden h-full">
  <div class="pb-4 border-b border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <div class="h-10 w-10 rounded-2xl bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0">
        <Globe class="h-4.5 w-4.5" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-heading font-bold tracking-[-0.025em] flex items-center gap-2 text-on-surface">
          <span>Mainstream vs. Obscurity Matrix</span>
          {#if isLoading}
            <Loader2 class="h-3.5 w-3.5 animate-spin text-on-surface-variant" />
          {/if}
        </h3>
        <p class="text-xs font-sans text-on-surface-variant mt-0.5">
          Global Spotify popularity score distribution (0–100%) calculated on server.
        </p>
      </div>
    </div>

    <Badge variant="primary" class="self-start sm:self-auto px-3 py-1 font-mono tabular-nums">
      Avg Popularity: {avgPopularity}%
    </Badge>
  </div>

  <div class="pt-5 space-y-4">
    <!-- Highlight Capsules -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {#if topMainstream}
        <div class="p-3.5 rounded-2xl bg-surface-container-high/80 border border-outline-variant/30 space-y-1">
          <span class="text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
            <Flame class="h-3.5 w-3.5 text-tertiary" /> Global Giant
          </span>
          <p class="text-sm font-heading font-bold text-tertiary truncate">
            {topMainstream.name} <span class="font-mono tabular-nums text-xs">({topMainstream.popularity}%)</span>
          </p>
          <span class="text-[11px] font-mono tabular-nums text-on-surface-variant block">
            {(topMainstream.followers || 0).toLocaleString()} followers
          </span>
        </div>
      {/if}

      {#if topUnderground}
        <div class="p-3.5 rounded-2xl bg-surface-container-high/80 border border-outline-variant/30 space-y-1">
          <span class="text-[11px] font-sans font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles class="h-3.5 w-3.5 text-secondary" /> Niche Discovery
          </span>
          <p class="text-sm font-heading font-bold text-secondary truncate">
            {topUnderground.name} <span class="font-mono tabular-nums text-xs">({topUnderground.popularity}%)</span>
          </p>
          <span class="text-[11px] font-mono tabular-nums text-on-surface-variant block">
            {(topUnderground.followers || 0).toLocaleString()} followers
          </span>
        </div>
      {/if}
    </div>

    <!-- Responsive SVG Horizontal Popularity Matrix -->
    <div class="w-full min-w-0 relative">
      {#if chartData.length > 0}
        <svg
          viewBox="0 0 420 {Math.max(180, chartData.length * 22 + 24)}"
          class="w-full h-auto max-h-[220px] select-none"
          role="img"
          aria-label="Artist popularity distribution bar chart"
        >
          {#each [0, 25, 50, 75, 100] as tick (tick)}
            {@const xPos = 128 + (tick / 100) * 265}
            <line
              x1={xPos}
              y1={4}
              x2={xPos}
              y2={chartData.length * 22}
              stroke="rgba(192, 201, 192, 0.14)"
              stroke-width="1"
            />
            <text
              x={xPos}
              y={chartData.length * 22 + 16}
              text-anchor="middle"
              fill="#c0c9c0"
              opacity="0.7"
              font-size="9"
              font-family="JetBrains Mono, ui-monospace, monospace"
            >
              {tick}%
            </text>
          {/each}

          {#each chartData as entry, idx (`${entry.name}-${idx}`)}
            {@const y = idx * 22 + 4}
            {@const barW = Math.max(6, (entry.popularity / 100) * 265)}
            {@const barColor = M3_CHART_COLORS[idx % M3_CHART_COLORS.length]}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label="{entry.name}: {entry.popularity}% popularity"
              onmouseenter={() => (hoveredIdx = idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = idx)}
              onblur={() => (hoveredIdx = null)}
            >
              <text
                x={120}
                y={y + 10}
                text-anchor="end"
                dominant-baseline="middle"
                fill="#e2e3df"
                font-size="9.5"
                font-family="Plus Jakarta Sans, sans-serif"
                font-weight="600"
              >
                {entry.name.length > 15 ? `${entry.name.slice(0, 14)}…` : entry.name}
              </text>
              <rect
                x={128}
                y={y + 2}
                width={265}
                height={12}
                rx={6}
                fill="rgba(192, 201, 192, 0.08)"
              />
              <rect
                x={128}
                y={y + 2}
                width={barW}
                height={12}
                rx={6}
                fill={barColor}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.4}
              />
              <text
                x={128 + barW + 6}
                y={y + 9}
                dominant-baseline="middle"
                fill="#c0c9c0"
                font-size="8.5"
                font-family="JetBrains Mono, ui-monospace, monospace"
              >
                {entry.popularity}%
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && chartData[hoveredIdx]}
          <div
            class="mt-2 px-3 py-1.5 rounded-full bg-surface-container-highest border border-outline-variant/50 text-[11px] font-sans text-on-surface flex items-center justify-between"
          >
            <span class="font-bold text-primary truncate">{chartData[hoveredIdx].name}</span>
            <span class="font-mono tabular-nums text-on-surface-variant">
              {chartData[hoveredIdx].popularity}% Popularity •{' '}
              {(chartData[hoveredIdx].followers || 0).toLocaleString()} followers
            </span>
          </div>
        {/if}
      {:else if !isLoading}
        <div class="py-10 text-center text-xs font-sans text-on-surface-variant">
          No popularity matrix telemetry available yet.
        </div>
      {/if}
    </div>
  </div>
</GlassCard>
