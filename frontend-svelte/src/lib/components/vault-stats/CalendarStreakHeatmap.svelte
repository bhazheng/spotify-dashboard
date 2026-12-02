<script lang="ts">
  import { Calendar, Flame, Trophy } from 'lucide-svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { CalendarAnalytics, DateRangeFilter } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { M3E_HEATMAP_SCALE } from './m3e-palette';

  interface Props {
    data?: CalendarAnalytics | null;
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

  const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  let hoveredDay = $state<{ dateStr: string; plays: number; ms: number } | null>(null);

  let internalData = $state<CalendarAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let daysArray = $derived(effectiveData?.daysArray ?? []);
  let longestStreak = $derived(effectiveData?.longestStreak ?? 0);
  let busiestDay = $derived(effectiveData?.busiestDay ?? null);
  let activeDaysCount = $derived(effectiveData?.activeDaysCount ?? 0);
  let totalDaysCount = $derived(effectiveData?.totalDaysCount ?? 0);
  let maxMs = $derived(effectiveData?.maxMs ?? 1);

  let displayYear = $derived.by(() => {
    const firstValidDay = daysArray.find((d) => !d.dateStr.startsWith('pad-'));
    return firstValidDay ? firstValidDay.dateStr.slice(0, 4) : '';
  });

  let weeks = $derived.by(() => {
    const result: Array<Array<{ dateStr: string; plays: number; ms: number }>> = [];
    for (let w = 0; w < 53; w++) {
      const slice = daysArray.slice(w * 7, (w + 1) * 7);
      if (slice.length > 0) result.push(slice);
    }
    return result;
  });

  function getHeatmapStyle(ms: number): string {
    if (ms <= 0) return M3E_HEATMAP_SCALE[0];
    const ratio = ms / (maxMs || 1);
    if (ratio < 0.25) return M3E_HEATMAP_SCALE[1];
    if (ratio < 0.5) return M3E_HEATMAP_SCALE[2];
    if (ratio < 0.78) return M3E_HEATMAP_SCALE[3];
    return M3E_HEATMAP_SCALE[4];
  }

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<CalendarAnalytics>('calendar', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load calendar';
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
  class="overflow-hidden h-full rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none"
>
  <div class="p-5 sm:p-6 pb-4 border-b border-[#404942]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#00522f] text-[#8afdb9] shrink-0">
        <Calendar class="h-4 w-4" />
      </div>
      <div>
        <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2">
          <span>365-Day Daily Activity &amp; Streak Matrix</span>
          {#if displayYear}
            <span class="text-xs font-mono tabular-nums text-[#8a938b] font-medium">({displayYear})</span>
          {/if}
        </h3>
        <p class="text-xs text-[#c0c9c0] mt-0.5">
          Daily listening density and long-term consistency streaks.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Badge
        variant="primary"
        class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/30 px-3 py-1 text-[11px] font-semibold"
      >
        <Flame class="h-3.5 w-3.5" />
        <span>Max Streak: {longestStreak} Days</span>
      </Badge>
      {#if busiestDay}
        <Badge
          variant="outline"
          class="rounded-full bg-[#364379] text-[#dde1ff] border-[#b7c4ff]/30 px-3 py-1 text-[11px] font-semibold"
        >
          <Trophy class="h-3.5 w-3.5" />
          <span>Busiest: {busiestDay.dateStr} ({busiestDay.hours}h)</span>
        </Badge>
      {/if}
    </div>
  </div>

  <div class="p-4 sm:p-6">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Calendar Matrix Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/calendar"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <Skeleton class="h-36 w-full rounded-[20px]" />
    {:else if weeks.length > 0}
      <div class="space-y-4">
        <div class="w-full overflow-x-auto custom-scrollbar p-3.5 rounded-[20px] bg-[#0c0f0d] border border-[#404942]/40">
          <div class="min-w-[720px] space-y-1.5">
            <div class="flex justify-between text-[10px] font-mono text-[#8a938b] px-1">
              {#each MONTH_LABELS as m (m)}
                <span>{m}</span>
              {/each}
            </div>

            <div class="flex gap-1">
              {#each weeks as weekDays, weekIdx (weekIdx)}
                <div class="flex flex-col gap-1">
                  {#each weekDays as d, dIdx (`${weekIdx}-${dIdx}-${d.dateStr}`)}
                    {#if d.dateStr.startsWith('pad-')}
                      <div class="w-3 h-3 rounded-[3px] opacity-0" aria-hidden="true"></div>
                    {:else}
                      <button
                        type="button"
                        aria-label="{d.dateStr}: {d.plays} plays ({formatHours(d.ms)} hours)"
                        title="{d.dateStr}: {d.plays} plays ({formatHours(d.ms)} hours)"
                        onmouseenter={() => (hoveredDay = d)}
                        onmouseleave={() => (hoveredDay = null)}
                        onfocus={() => (hoveredDay = d)}
                        onblur={() => (hoveredDay = null)}
                        style:background-color={getHeatmapStyle(d.ms)}
                        class="w-3 h-3 rounded-[3px] border border-[#404942]/25 transition-all duration-150 hover:scale-150 hover:z-20 cursor-pointer"
                      ></button>
                    {/if}
                  {/each}
                </div>
              {/each}
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-[#c0c9c0] pt-3 border-t border-[#404942]/35">
          <div class="flex flex-wrap items-center gap-4">
            <span>
              Active Days: <strong class="text-[#e2e3df] font-mono tabular-nums">{activeDaysCount}</strong>
              <span class="font-mono tabular-nums text-[#8a938b]">({((activeDaysCount / Math.max(1, totalDaysCount)) * 100).toFixed(0)}%)</span>
            </span>
            <span>
              Rest Days: <strong class="text-[#c0c9c0] font-mono tabular-nums">{Math.max(0, totalDaysCount - activeDaysCount)}</strong>
            </span>
            {#if hoveredDay}
              <span class="px-2.5 py-0.5 rounded-full bg-[#272c28] border border-[#6de09f]/40 text-[#6de09f] font-mono tabular-nums font-semibold text-[11px]">
                {hoveredDay.dateStr}: {formatNumber(hoveredDay.plays)} plays ({formatHours(hoveredDay.ms)}h)
              </span>
            {/if}
          </div>

          <div class="flex items-center gap-1.5 text-[10px] font-mono text-[#8a938b]">
            <span>0h</span>
            {#each M3E_HEATMAP_SCALE as swatch (swatch)}
              <div
                class="w-3 h-3 rounded-[3px] border border-[#404942]/35"
                style:background-color={swatch}
              ></div>
            {/each}
            <span>Peak</span>
          </div>
        </div>
      </div>
    {:else}
      <div class="h-32 flex items-center justify-center text-xs text-[#8a938b]">
        No calendar data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
