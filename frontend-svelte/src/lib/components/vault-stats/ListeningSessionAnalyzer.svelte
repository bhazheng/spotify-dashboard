<script lang="ts">
  import { Coffee, Flame } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, SessionsAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

  interface Props {
    data?: SessionsAnalytics | null;
    loading?: boolean;
    error?: string | null;
    dateRange?: DateRangeFilter | null;
    userId?: string;
    autoFetch?: boolean;
    onRetry?: () => void;
  }

  let {
    data = undefined,
    loading = undefined,
    error = undefined,
    dateRange = null,
    userId = undefined,
    autoFetch = false,
    onRetry
  }: Props = $props();

  let hoveredIdx = $state<number | null>(null);

  let internalData = $state<SessionsAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let sessionCategories = $derived(effectiveData?.sessionCategories ?? []);
  let totalSessions = $derived(effectiveData?.totalSessions ?? 0);
  let avgSessionMins = $derived(effectiveData?.avgSessionMins ?? 0);
  let longestMarathon = $derived(effectiveData?.longestMarathon ?? null);

  let maxCount = $derived(Math.max(1, ...sessionCategories.map((c) => c.count)));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<SessionsAnalytics>('sessions', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load sessions';
    } finally {
      internalLoading = false;
    }
  }

  $effect(() => {
    if (autoFetch && data === undefined) {
      void userId;
      void dateRange?.start;
      void dateRange?.end;
      loadStandalone();
    }
  });

  function handleRetry() {
    if (onRetry) {
      onRetry();
    } else if (autoFetch) {
      loadStandalone();
    }
  }
</script>

<GlassCard padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <div class="p-4 sm:p-5 pb-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold text-primary flex items-center gap-2">
        <Coffee class="h-4 w-4" />
        <span>Listening Session &amp; Binge Analyzer</span>
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        Continuous playback session lengths and binge duration distribution.
      </p>
    </div>

    {#if longestMarathon}
      <Badge variant="primary" class="px-2.5 py-1 text-[10px]">
        <Flame class="h-3.5 w-3.5" />
        <span>Marathon: {longestMarathon.duration} ({longestMarathon.trackCount} tracks)</span>
      </Badge>
    {/if}
  </div>

  <div class="p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Session Analyzer Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/sessions"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <Skeleton class="h-48 w-full rounded-xl" />
    {:else if sessionCategories.length > 0}
      <!-- Session Depth Histogram (SVG Vertical Bars) -->
      <div class="space-y-3">
        <svg
          viewBox="0 0 420 155"
          class="w-full h-[155px] select-none"
          role="img"
          aria-label="Listening session depth histogram"
        >
          {#each [0, 0.5, 1] as ratio (ratio)}
            {@const yPos = 16 + (1 - ratio) * 102}
            <line
              x1={34}
              y1={yPos}
              x2={408}
              y2={yPos}
              stroke="rgba(235, 219, 178, 0.06)"
              stroke-dasharray="3 3"
            />
            <text
              x={28}
              y={yPos}
              text-anchor="end"
              dominant-baseline="middle"
              fill="rgba(235, 219, 178, 0.45)"
              font-size="8.5"
              font-family="ui-monospace, monospace"
            >
              {Math.round(maxCount * ratio)}
            </text>
          {/each}

          {#each sessionCategories as cat, idx (cat.name)}
            {@const slotW = 370 / Math.max(1, sessionCategories.length)}
            {@const barW = Math.min(48, slotW * 0.6)}
            {@const barH = Math.max(3, (cat.count / maxCount) * 102)}
            {@const x = 36 + idx * slotW + (slotW - barW) / 2}
            {@const y = 16 + 102 - barH}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label="{cat.name}: {cat.count} sessions"
              onmouseenter={() => (hoveredIdx = idx)}
              onmouseleave={() => (hoveredIdx = null)}
              onfocus={() => (hoveredIdx = idx)}
              onblur={() => (hoveredIdx = null)}
            >
              <rect
                {x}
                {y}
                width={barW}
                height={barH}
                rx={4}
                fill={cat.color || '#fabd2f'}
                opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.45}
              />
              <text
                x={x + barW / 2}
                y={y - 5}
                text-anchor="middle"
                fill="rgba(235, 219, 178, 0.85)"
                font-size="8.5"
                font-family="ui-monospace, monospace"
                font-weight="bold"
              >
                {formatNumber(cat.count)}
              </text>
              <text
                x={x + barW / 2}
                y={136}
                text-anchor="middle"
                fill="rgba(235, 219, 178, 0.65)"
                font-size="8.5"
                font-family="ui-monospace, monospace"
              >
                {cat.name.split(' ')[0]}
              </text>
            </g>
          {/each}
        </svg>

        <!-- Category Breakdown List -->
        <div class="space-y-1.5 text-xs font-mono">
          {#each sessionCategories as cat, idx (cat.name)}
            <div
              class="flex items-center justify-between text-[11px] p-2 rounded-lg bg-black/25 border transition-colors {hoveredIdx === idx
                ? 'border-primary/40 bg-white/5'
                : 'border-white/5'}"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={cat.color}></span>
                <span class="text-muted-foreground truncate">{cat.name}</span>
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <span class="text-[10px] text-muted-foreground">{cat.hours}h</span>
                <span class="font-bold text-foreground">{formatNumber(cat.count)} sessions</span>
              </div>
            </div>
          {/each}
        </div>
      </div>

      <!-- Quick Metrics Bar -->
      <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/5 text-[10px] font-mono">
        <div class="p-2.5 rounded-lg bg-black/25 border border-white/5">
          <span class="text-muted-foreground text-[9px] block">Total Discrete Sessions</span>
          <strong class="text-foreground text-xs">{formatNumber(totalSessions)}</strong>
        </div>
        <div class="p-2.5 rounded-lg bg-black/25 border border-white/5">
          <span class="text-muted-foreground text-[9px] block">Average Session Duration</span>
          <strong class="text-foreground text-xs">{avgSessionMins} minutes</strong>
        </div>
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No listening session data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
