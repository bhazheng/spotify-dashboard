<script lang="ts">
  import { Activity, CheckCircle2, FastForward, Laptop } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { BehaviorAnalytics, DateRangeFilter } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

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
    return items.map((item) => {
      const val = Math.max(0, item.value);
      const frac = val / total;
      const len = frac * CIRC;
      const seg: DonutSegment = {
        name: item.name,
        value: val,
        color: item.color || '#fabd2f',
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

<GlassCard padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <div class="p-4 sm:p-5 pb-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-2">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold text-accent flex items-center gap-2">
        <Activity class="h-4 w-4" />
        <span>Listening Behavior &amp; Ecosystem</span>
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        Completion vs skip habits and hardware breakdown.
      </p>
    </div>

    <Badge variant="outline" class="px-2.5 py-1 text-[10px] text-[#b8bb26] border-[#b8bb26]/30 bg-[#b8bb26]/10">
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
        <Skeleton class="h-44 w-full rounded-xl" />
        <Skeleton class="h-44 w-full rounded-xl" />
      </div>
    {:else if reasonSegments.length > 0 || platformSegments.length > 0}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <!-- Donut 1: End Reasons -->
        <div class="flex flex-col items-center space-y-3 p-3 rounded-xl bg-black/25 border border-white/5">
          <span class="text-[10px] font-mono font-bold text-muted-foreground flex items-center gap-1.5">
            <FastForward class="h-3.5 w-3.5 text-destructive" />
            <span>End Reasons (Skip Rate)</span>
          </span>

          <div class="relative w-32 h-32 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Track end reasons distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="14" />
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
                <span class="text-xs font-mono font-bold text-foreground">{reasonSegments[hoveredReason].pct}%</span>
                <span class="text-[8px] font-mono text-muted-foreground max-w-[64px] truncate">
                  {reasonSegments[hoveredReason].name}
                </span>
              {:else}
                <span class="text-xs font-mono font-bold text-[#b8bb26]">{completionRate.toFixed(0)}%</span>
                <span class="text-[8px] font-mono text-muted-foreground">Done</span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1 text-[10px] font-mono">
            {#each reasonSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 {hoveredReason === idx ? 'text-foreground' : 'text-muted-foreground'}">
                <span class="flex items-center gap-1.5 truncate">
                  <span class="w-2 h-2 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate">{seg.name}</span>
                </span>
                <span class="font-bold shrink-0">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </div>

        <!-- Donut 2: Platform Distribution -->
        <div class="flex flex-col items-center space-y-3 p-3 rounded-xl bg-black/25 border border-white/5">
          <span class="text-[10px] font-mono font-bold text-muted-foreground flex items-center gap-1.5">
            <Laptop class="h-3.5 w-3.5 text-secondary" />
            <span>Hardware &amp; Platform</span>
          </span>

          <div class="relative w-32 h-32 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Listening platform distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="14" />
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
                <span class="text-xs font-mono font-bold text-foreground">{platformSegments[hoveredPlatform].pct}%</span>
                <span class="text-[8px] font-mono text-muted-foreground max-w-[64px] truncate">
                  {platformSegments[hoveredPlatform].name}
                </span>
              {:else if platformSegments[0]}
                <span class="text-xs font-mono font-bold text-secondary">{platformSegments[0].pct}%</span>
                <span class="text-[8px] font-mono text-muted-foreground max-w-[64px] truncate">
                  {platformSegments[0].name}
                </span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1 text-[10px] font-mono">
            {#each platformSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 {hoveredPlatform === idx ? 'text-foreground' : 'text-muted-foreground'}">
                <span class="flex items-center gap-1.5 truncate">
                  <span class="w-2 h-2 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate">{seg.name}</span>
                </span>
                <span class="font-bold shrink-0">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </div>
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No behavioral telemetry available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
