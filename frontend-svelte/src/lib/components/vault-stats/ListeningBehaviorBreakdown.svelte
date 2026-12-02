<script lang="ts">
  import { Activity, CheckCircle2, FastForward, Laptop } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { BehaviorAnalytics, DateRangeFilter } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { resolveM3EColor } from './m3e-palette';

  interface Props {
    data?: BehaviorAnalytics | null;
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

  let hoveredReason = $state<number | null>(null);
  let hoveredPlatform = $state<number | null>(null);

  let internalData = $state<BehaviorAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let reasonData = $derived(effectiveData?.reasonData ?? []);
  let platformData = $derived(effectiveData?.platformData ?? []);
  let completionRate = $derived(effectiveData?.completionRate ?? 0);

  interface DonutSegment {
    name: string;
    value: number;
    color: string;
    pct: number;
    dashArray: string;
    dashOffset: number;
  }

  const RADIUS = 44;
  const CIRC = 2 * Math.PI * RADIUS;

  function buildDonutSegments(items: Array<{ name: string; value: number; color: string }>): DonutSegment[] {
    const total = items.reduce((acc, item) => acc + Math.max(0, item.value), 0);
    if (total <= 0) return [];
    let offset = 0;
    return items.map((item, idx) => {
      const val = Math.max(0, item.value);
      const frac = val / total;
      const len = frac * CIRC;
      const seg: DonutSegment = {
        name: item.name,
        value: val,
        color: resolveM3EColor(item.color, idx, item.name),
        pct: Math.round(frac * 100),
        dashArray: `${Math.max(0, len - 1.5)} ${CIRC}`,
        dashOffset: -offset
      };
      offset += len;
      return seg;
    });
  }

  let reasonSegments = $derived(buildDonutSegments(reasonData));
  let platformSegments = $derived(buildDonutSegments(platformData));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<BehaviorAnalytics>('behavior', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load behavior data';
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
      <div class="rounded-2xl p-2.5 bg-[#f2a2e8]/15 text-[#f2a2e8] shrink-0">
        <Activity class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df]">
          Listening Behavior &amp; Ecosystem
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Completion vs skip habits and hardware breakdown.
        </p>
      </div>
    </div>

    <Badge
      variant="outline"
      class="rounded-full px-3 py-1 text-[11px] font-semibold bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30"
    >
      <CheckCircle2 class="h-3 w-3" />
      <span>{completionRate.toFixed(1)}% Completed</span>
    </Badge>
  </div>

  <div class="p-4 sm:p-5 flex-1 flex flex-col justify-center">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Behavior Breakdown Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/behavior"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Skeleton class="h-44 w-full rounded-[20px]" />
        <Skeleton class="h-44 w-full rounded-[20px]" />
      </div>
    {:else if reasonSegments.length > 0 || platformSegments.length > 0}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <!-- Donut 1: End Reasons -->
        <div class="flex flex-col items-center space-y-3 p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35">
          <span class="text-xs font-semibold text-[#c0c9c0] flex items-center gap-1.5">
            <FastForward class="h-3.5 w-3.5 text-[#ffb4ab]" />
            <span>End Reasons (Skip Rate)</span>
          </span>

          <div class="relative w-32 h-32 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Track end reasons distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="#323733" stroke-width="14" />
              {#each reasonSegments as seg, idx (seg.name)}
                <circle
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width={hoveredReason === idx ? 16 : 14}
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                  class="cursor-pointer transition-all duration-150"
                  role="button"
                  tabindex="0"
                  aria-label="{seg.name}: {seg.pct}%"
                  onmouseenter={() => (hoveredReason = idx)}
                  onmouseleave={() => (hoveredReason = null)}
                  onfocus={() => (hoveredReason = idx)}
                  onblur={() => (hoveredReason = null)}
                />
              {/each}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              {#if hoveredReason !== null && reasonSegments[hoveredReason]}
                <span class="text-sm font-bold tabular-nums text-[#e2e3df]">{reasonSegments[hoveredReason].pct}%</span>
                <span class="text-[9px] text-[#c0c9c0] max-w-[68px] truncate">
                  {reasonSegments[hoveredReason].name}
                </span>
              {:else}
                <span class="text-sm font-bold tabular-nums text-[#6de09f]">{completionRate.toFixed(0)}%</span>
                <span class="text-[9px] text-[#c0c9c0]">Done</span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1.5 text-[11px]">
            {#each reasonSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-full transition-colors {hoveredReason === idx ? 'bg-[#323733] text-[#e2e3df]' : 'text-[#c0c9c0]'}">
                <span class="flex items-center gap-1.5 truncate">
                  <span class="w-2 h-2 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate">{seg.name}</span>
                </span>
                <span class="font-mono tabular-nums font-bold shrink-0 text-[#e2e3df]">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </div>

        <!-- Donut 2: Platform Distribution -->
        <div class="flex flex-col items-center space-y-3 p-4 rounded-[20px] bg-[#272c28] border border-[#404942]/35">
          <span class="text-xs font-semibold text-[#c0c9c0] flex items-center gap-1.5">
            <Laptop class="h-3.5 w-3.5 text-[#b7c4ff]" />
            <span>Hardware &amp; Platform</span>
          </span>

          <div class="relative w-32 h-32 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Listening platform distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="#323733" stroke-width="14" />
              {#each platformSegments as seg, idx (seg.name)}
                <circle
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width={hoveredPlatform === idx ? 16 : 14}
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                  class="cursor-pointer transition-all duration-150"
                  role="button"
                  tabindex="0"
                  aria-label="{seg.name}: {seg.pct}%"
                  onmouseenter={() => (hoveredPlatform = idx)}
                  onmouseleave={() => (hoveredPlatform = null)}
                  onfocus={() => (hoveredPlatform = idx)}
                  onblur={() => (hoveredPlatform = null)}
                />
              {/each}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              {#if hoveredPlatform !== null && platformSegments[hoveredPlatform]}
                <span class="text-sm font-bold tabular-nums text-[#e2e3df]">{platformSegments[hoveredPlatform].pct}%</span>
                <span class="text-[9px] text-[#c0c9c0] max-w-[68px] truncate">
                  {platformSegments[hoveredPlatform].name}
                </span>
              {:else if platformSegments[0]}
                <span class="text-sm font-bold tabular-nums text-[#b7c4ff]">{platformSegments[0].pct}%</span>
                <span class="text-[9px] text-[#c0c9c0] max-w-[68px] truncate">
                  {platformSegments[0].name}
                </span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1.5 text-[11px]">
            {#each platformSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-full transition-colors {hoveredPlatform === idx ? 'bg-[#323733] text-[#e2e3df]' : 'text-[#c0c9c0]'}">
                <span class="flex items-center gap-1.5 truncate">
                  <span class="w-2 h-2 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate">{seg.name}</span>
                </span>
                <span class="font-mono tabular-nums font-bold shrink-0 text-[#e2e3df]">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </div>
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-[#8a938b]">
        No behavioral telemetry available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
