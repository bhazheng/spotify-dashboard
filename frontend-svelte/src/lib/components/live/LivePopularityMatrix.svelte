<script lang="ts">
  import { untrack } from 'svelte';
  import { Flame, Globe, Sparkles } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Badge, M3Card, M3LoadingIndicator, M3Shape } from '$lib/components/ui';
  import type { LiveTelemetryResponse } from '$lib/types';

  const M3_CHART_COLORS = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ];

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
    const isAuthenticated = authStore.authenticated;
    if (!isAuthenticated) return;
    untrack(() => {
      void loadMatrix();
    });
  });

  let matrix = $derived(telemetry?.matrix);
  let chartData = $derived(matrix?.chartData || []);
  let topMainstream = $derived(matrix?.topMainstream || null);
  let topUnderground = $derived(matrix?.topUnderground || null);
  let avgPopularity = $derived(matrix?.avgPopularity || 0);
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="overflow-hidden h-full flex flex-col justify-between gap-5">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3.5">
      <M3Shape shape="clover4" size={44} tone="tertiary">
        <Globe class="h-5 w-5" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Mainstream vs. Niche Matrix
        </h3>
        <p class="type-body-medium text-on-surface-variant text-xs mt-0.5">
          Global Spotify popularity score across top artists
        </p>
      </div>
    </div>

    <Badge variant="tertiary" class="self-start sm:self-auto px-3 py-1">
      <span>Avg</span>
      <span class="font-mono tabular-nums">{avgPopularity}%</span>
    </Badge>
  </div>

  <div class="space-y-4">
    <!-- Highlight Capsules -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {#if topMainstream}
        <div class="p-4 rounded-[20px] bg-tertiary-container/65 text-on-tertiary-container space-y-1">
          <span class="type-label-medium uppercase tracking-wider flex items-center gap-1.5 opacity-80">
            <Flame class="h-3.5 w-3.5" /> Global Giant
          </span>
          <p class="type-title-medium truncate">
            {topMainstream.name}
            <span class="font-mono tabular-nums text-xs opacity-85">({topMainstream.popularity}%)</span>
          </p>
          <span class="text-xs opacity-80 block">
            <span class="font-mono tabular-nums">{(topMainstream.followers || 0).toLocaleString()}</span> followers
          </span>
        </div>
      {/if}

      {#if topUnderground}
        <div class="p-4 rounded-[20px] bg-secondary-container/65 text-on-secondary-container space-y-1">
          <span class="type-label-medium uppercase tracking-wider flex items-center gap-1.5 opacity-80">
            <Sparkles class="h-3.5 w-3.5" /> Niche Discovery
          </span>
          <p class="type-title-medium truncate">
            {topUnderground.name}
            <span class="font-mono tabular-nums text-xs opacity-85">({topUnderground.popularity}%)</span>
          </p>
          <span class="text-xs opacity-80 block">
            <span class="font-mono tabular-nums">{(topUnderground.followers || 0).toLocaleString()}</span> followers
          </span>
        </div>
      {/if}
    </div>

    <!-- Responsive SVG Horizontal Popularity Matrix -->
    <div class="w-full min-w-0 relative">
      {#if isLoading}
        <div class="py-12 flex items-center justify-center">
          <M3LoadingIndicator size="md" label="Mapping artist popularity..." />
        </div>
      {:else if chartData.length > 0}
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
              stroke="var(--md-sys-color-outline-variant)"
              stroke-opacity="0.4"
              stroke-width="1"
            />
            <text
              x={xPos}
              y={chartData.length * 22 + 16}
              text-anchor="middle"
              fill="var(--md-sys-color-on-surface-variant)"
              opacity="0.75"
              font-size="9"
              font-family="var(--font-mono)"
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
                fill="var(--md-sys-color-on-surface)"
                font-size="9.5"
                font-family="var(--font-sans)"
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
                fill="var(--md-sys-color-surface-container-highest)"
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
                fill="var(--md-sys-color-on-surface-variant)"
                font-size="8.5"
                font-family="var(--font-mono)"
              >
                {entry.popularity}%
              </text>
            </g>
          {/each}
        </svg>

        {#if hoveredIdx !== null && chartData[hoveredIdx]}
          <div
            class="mt-2 px-4 py-2 rounded-full bg-surface-container-highest text-xs font-sans text-on-surface flex items-center justify-between gap-2"
          >
            <span class="font-semibold text-primary truncate">{chartData[hoveredIdx].name}</span>
            <span class="text-on-surface-variant shrink-0">
              <span class="font-mono tabular-nums">{chartData[hoveredIdx].popularity}%</span> popularity •
              <span class="font-mono tabular-nums">{(chartData[hoveredIdx].followers || 0).toLocaleString()}</span> followers
            </span>
          </div>
        {/if}
      {:else}
        <div class="py-10 text-center type-body-medium text-on-surface-variant">
          No popularity matrix telemetry available yet.
        </div>
      {/if}
    </div>
  </div>
</M3Card>
