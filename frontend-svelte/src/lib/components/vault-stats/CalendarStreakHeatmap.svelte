<script lang="ts">
  import { Calendar, Flame, Trophy } from 'lucide-svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { CalendarAnalytics, DateRangeFilter } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';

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

  function getHeatmapClass(ms: number): string {
    if (ms <= 0) return 'bg-white/[0.02] border-white/5';
    const ratio = ms / (maxMs || 1);
    if (ratio < 0.2) return 'bg-primary/20 border-primary/30';
    if (ratio < 0.45) return 'bg-primary/45 border-primary/50';
    if (ratio < 0.75) return 'bg-primary/75 border-primary/80';
    return 'bg-primary border-primary';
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

<GlassCard padding="none" class="overflow-hidden h-full">
  <div class="p-4 sm:p-5 pb-3 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-sm sm:text-base font-mono font-bold text-primary flex items-center gap-2">
        <Calendar class="h-4 w-4" />
        <span>365-Day Daily Activity &amp; Streak Matrix</span>
        {#if displayYear}
          <span class="text-xs text-muted-foreground font-normal">({displayYear})</span>
        {/if}
      </h3>
      <p class="text-[10px] font-mono text-muted-foreground mt-0.5">
        GitHub-style daily listening density and consistency records.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Badge variant="primary" class="px-2.5 py-1 text-[10px]">
        <Flame class="h-3.5 w-3.5" />
        <span>Max Streak: {longestStreak} Days</span>
      </Badge>
      {#if busiestDay}
        <Badge variant="outline" class="px-2.5 py-1 text-[10px] text-secondary border-secondary/30 bg-secondary/10">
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
      <Skeleton class="h-36 w-full rounded-xl" />
    {:else if weeks.length > 0}
      <div class="space-y-4">
        <div class="w-full overflow-x-auto custom-scrollbar pb-2">
          <div class="min-w-[720px] space-y-1.5">
            <div class="flex justify-between text-[9px] font-mono text-muted-foreground/60 px-1">
              {#each MONTH_LABELS as m (m)}
                <span>{m}</span>
              {/each}
            </div>

            <div class="flex gap-1">
              {#each weeks as weekDays, weekIdx (weekIdx)}
                <div class="flex flex-col gap-1">
                  {#each weekDays as d, dIdx (`${weekIdx}-${dIdx}-${d.dateStr}`)}
                    {#if d.dateStr.startsWith('pad-')}
                      <div class="w-3 h-3 rounded-[2px] opacity-0" aria-hidden="true"></div>
                    {:else}
                      <button
                        type="button"
                        aria-label="{d.dateStr}: {d.plays} plays ({formatHours(d.ms)} hours)"
                        title="{d.dateStr}: {d.plays} plays ({formatHours(d.ms)} hours)"
                        onmouseenter={() => (hoveredDay = d)}
                        onmouseleave={() => (hoveredDay = null)}
                        onfocus={() => (hoveredDay = d)}
                        onblur={() => (hoveredDay = null)}
                        class="w-3 h-3 rounded-[2px] border transition-all duration-150 hover:scale-150 hover:z-20 cursor-pointer {getHeatmapClass(d.ms)}"
                      ></button>
                    {/if}
                  {/each}
                </div>
              {/each}
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-muted-foreground pt-3 border-t border-white/5">
          <div class="flex flex-wrap items-center gap-4">
            <span>
              Active Days: <strong class="text-foreground">{activeDaysCount}</strong> ({((activeDaysCount / Math.max(1, totalDaysCount)) * 100).toFixed(0)}%)
            </span>
            <span>
              Rest Days: <strong class="text-muted-foreground/80">{Math.max(0, totalDaysCount - activeDaysCount)}</strong>
            </span>
            {#if hoveredDay}
              <span class="text-primary font-bold">
                {hoveredDay.dateStr}: {formatNumber(hoveredDay.plays)} plays ({formatHours(hoveredDay.ms)}h)
              </span>
            {/if}
          </div>

          <div class="flex items-center gap-1.5">
            <span>0h</span>
            <div class="w-2.5 h-2.5 rounded-[1px] bg-white/[0.02] border border-white/5"></div>
            <div class="w-2.5 h-2.5 rounded-[1px] bg-primary/20 border border-primary/30"></div>
            <div class="w-2.5 h-2.5 rounded-[1px] bg-primary/50 border border-primary/60"></div>
            <div class="w-2.5 h-2.5 rounded-[1px] bg-primary"></div>
            <span>Peak</span>
          </div>
        </div>
      </div>
    {:else}
      <div class="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground">
        No calendar data available for this range.
      </div>
    {/if}
  </div>
</GlassCard>
