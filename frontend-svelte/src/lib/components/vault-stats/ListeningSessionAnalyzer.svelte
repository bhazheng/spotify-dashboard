<script lang="ts">
  import { Coffee, Flame } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { DateRangeFilter, SessionsAnalytics } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { M3E_SESSION_PALETTE, resolveM3EColor, roundedTopBarPath } from './m3e-palette';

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

<GlassCard
  padding="none"
  class="overflow-hidden h-full flex flex-col justify-between rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-wrap items-center justify-between gap-2.5">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#00522f] text-[#8afdb9] shrink-0">
        <Coffee class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Listening Session &amp; Binge Analyzer
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Continuous playback session lengths and binge duration distribution.
        </p>
      </div>
    </div>

    {#if longestMarathon}
      <Badge
        variant="primary"
        class="rounded-full bg-[#7d2d0a] text-[#ffdbce] border-[#ffb599]/30 px-3 py-1 text-[11px] font-semibold"
      >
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
      <Skeleton class="h-48 w-full rounded-[20px]" />
    {:else if sessionCategories.length > 0}
      <!-- Session Depth Histogram (SVG Vertical Bars) -->
      <div class="space-y-3.5">
        <div class="p-3 rounded-[20px] bg-[#1d211e] border border-[#404942]/35">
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
                stroke="#404942"
                stroke-opacity="0.45"
                stroke-dasharray="3 3"
              />
              <text
                x={28}
                y={yPos}
                text-anchor="end"
                dominant-baseline="middle"
                fill="#8a938b"
                font-size="8.5"
                font-family="ui-monospace, monospace"
              >
                {Math.round(maxCount * ratio)}
              </text>
            {/each}

            {#each sessionCategories as cat, idx (cat.name)}
              {@const slotW = 370 / Math.max(1, sessionCategories.length)}
              {@const barW = Math.min(48, slotW * 0.6)}
              {@const barH = Math.max(6, (cat.count / maxCount) * 102)}
              {@const x = 36 + idx * slotW + (slotW - barW) / 2}
              {@const y = 16 + 102 - barH}
              {@const barColor = resolveM3EColor(cat.color, idx, cat.name, M3E_SESSION_PALETTE)}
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
                <path
                  d={roundedTopBarPath(x, y, barW, barH, 8)}
                  fill={barColor}
                  opacity={hoveredIdx === null || hoveredIdx === idx ? 0.95 : 0.4}
                />
                <text
                  x={x + barW / 2}
                  y={y - 6}
                  text-anchor="middle"
                  fill="#e2e3df"
                  font-size="9"
                  font-family="ui-monospace, monospace"
                  font-weight="bold"
                >
                  {formatNumber(cat.count)}
                </text>
                <text
                  x={x + barW / 2}
                  y={136}
                  text-anchor="middle"
                  fill="#c0c9c0"
                  font-size="9"
                >
                  {cat.name.split(' ')[0]}
                </text>
              </g>
            {/each}
          </svg>
        </div>

        <!-- Category Breakdown List -->
        <div class="space-y-2 text-xs">
          {#each sessionCategories as cat, idx (cat.name)}
            {@const dotColor = resolveM3EColor(cat.color, idx, cat.name, M3E_SESSION_PALETTE)}
            <div
              class="flex items-center justify-between text-xs px-3.5 py-2.5 rounded-2xl border transition-colors {hoveredIdx === idx
                ? 'bg-[#323733] border-[#6de09f]/50'
                : 'bg-[#272c28] border-[#404942]/35'}"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={dotColor}></span>
                <span class="text-[#c0c9c0] font-medium truncate">{cat.name}</span>
              </div>
              <div class="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                <span class="text-[11px] text-[#8a938b]">{cat.hours}h</span>
                <span class="font-bold text-[#e2e3df]">{formatNumber(cat.count)} sessions</span>
              </div>
            </div>
          {/each}
        </div>
      </div>

      <!-- Quick Metrics Bar -->
      <div class="grid grid-cols-2 gap-3 pt-3 border-t border-[#404942]/35 text-xs">
        <div class="p-3.5 rounded-[20px] bg-[#272c28] border border-[#404942]/35">
          <span class="text-[#c0c9c0] text-[11px] block">Total Discrete Sessions</span>
          <strong class="text-[#e2e3df] text-base font-bold tracking-tight tabular-nums">{formatNumber(totalSessions)}</strong>
        </div>
        <div class="p-3.5 rounded-[20px] bg-[#272c28] border border-[#404942]/35">
          <span class="text-[#c0c9c0] text-[11px] block">Average Session Duration</span>
          <strong class="text-[#6de09f] text-base font-bold tracking-tight tabular-nums">{avgSessionMins} minutes</strong>
        </div>
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-[#8a938b]">
        No listening session data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
