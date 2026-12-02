<script lang="ts">
  import { Flame, Globe, Loader2, Sparkles } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Badge, GlassCard } from '$lib/components/ui';
  import type { LiveTelemetryResponse } from '$lib/types';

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

<GlassCard padding="lg" class="border border-white/10 shadow-xl overflow-hidden h-full">
  <div class="pb-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold flex items-center gap-2 text-foreground">
        <Globe class="h-4 w-4 text-accent" />
        <span>Mainstream vs. Obscurity Matrix</span>
        {#if isLoading}
          <Loader2 class="h-3 w-3 animate-spin text-muted-foreground ml-1" />
        {/if}
      </h3>
      <p class="text-[11px] font-mono text-muted-foreground mt-0.5">
        Global Spotify popularity score distribution (0-100%) calculated on server.
      </p>
    </div>

    <Badge variant="primary" class="self-start sm:self-auto px-2 py-0.5">
      Avg Popularity: {avgPopularity}%
    </Badge>
  </div>

  <div class="pt-5 space-y-4">
    <!-- Highlight Capsules -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {#if topMainstream}
        <div class="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Flame class="h-3 w-3 text-accent" /> Global Giant
          </span>
          <p class="text-xs sm:text-sm font-mono font-bold text-accent truncate">
            {topMainstream.name} ({topMainstream.popularity}%)
          </p>
          <span class="text-[9px] font-mono text-muted-foreground">
            {(topMainstream.followers || 0).toLocaleString()} followers
          </span>
        </div>
      {/if}

      {#if topUnderground}
        <div class="p-3 rounded-xl bg-black/30 border border-white/5 space-y-1">
          <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1">
            <Sparkles class="h-3 w-3 text-secondary" /> Niche Discovery
          </span>
          <p class="text-xs sm:text-sm font-mono font-bold text-secondary truncate">
            {topUnderground.name} ({topUnderground.popularity}%)
          </p>
          <span class="text-[9px] font-mono text-muted-foreground">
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
              stroke="rgba(235, 219, 178, 0.06)"
              stroke-width="1"
            />
            <text
              x={xPos}
              y={chartData.length * 22 + 16}
              text-anchor="middle"
              fill="rgba(235, 219, 178, 0.45)"
              font-size="9"
              font-family="ui-monospace, monospace"
            >
              {tick}%
            </text>
          {/each}

          {#each chartData as entry, idx (`${entry.name}-${idx}`)}
            {@const y = idx * 22 + 4}
            {@const barW = Math.max(4, (entry.popularity / 100) * 265)}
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
                fill="rgba(235, 219, 178, 0.8)"
                font-size="9.5"
                font-family="ui-monospace, monospace"
              >
                {entry.name.length > 15 ? `${entry.name.slice(0, 14)}…` : entry.name}
              </text>
              <rect
                x={128}
                y={y + 2}
                width={265}
                height={12}
                rx={3}
                fill="rgba(255, 255, 255, 0.04)"
              />
              <rect
                x={128}
                y={y + 2}
                width={barW}
                height={12}
                rx={3}
                fill={entry.color || '#fabd2f'}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.45}
              />
              <text
                x={128 + barW + 5}
                y={y + 9}
                dominant-baseline="middle"
                fill="rgba(235, 219, 178, 0.7)"
                font-size="8.5"
                font-family="ui-monospace, monospace"
              >
                {entry.popularity}%
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && chartData[hoveredIdx]}
          <div
            class="mt-1 px-2.5 py-1 rounded-lg bg-black/80 border border-white/10 text-[10px] font-mono text-foreground flex items-center justify-between"
          >
            <span class="font-bold text-primary truncate">{chartData[hoveredIdx].name}</span>
            <span>
              {chartData[hoveredIdx].popularity}% Popularity •{' '}
              {(chartData[hoveredIdx].followers || 0).toLocaleString()} followers
            </span>
          </div>
        {/if}
      {:else if !isLoading}
        <div class="py-10 text-center text-xs font-mono text-muted-foreground">
          No popularity matrix telemetry available yet.
        </div>
      {/if}
    </div>
  </div>
</GlassCard>
