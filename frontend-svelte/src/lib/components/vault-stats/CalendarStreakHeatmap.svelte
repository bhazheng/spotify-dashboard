<script lang="ts">
  import { Calendar, Flame, Trophy } from 'lucide-svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, M3Card, M3Shape, Skeleton } from '$lib/components/ui';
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

  // Compute exact starting week column for each calendar month so labels align 1:1 with grid columns
  let monthMarkers = $derived.by(() => {
    const seen = new Set<number>();
    const markers: Array<{ label: string; colStart: number }> = [];
    weeks.forEach((weekDays, weekIdx) => {
      const firstReal = weekDays.find((d) => !d.dateStr.startsWith('pad-') && d.dateStr.length >= 7);
      if (!firstReal) return;
      const monthIdx = Number(firstReal.dateStr.slice(5, 7)) - 1;
      if (monthIdx >= 0 && monthIdx < 12 && !seen.has(monthIdx)) {
        seen.add(monthIdx);
        markers.push({ label: MONTH_LABELS[monthIdx], colStart: weekIdx + 1 });
      }
    });
    return markers;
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

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="clover4" size={42} tone="primary">
        <Calendar class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface flex items-center gap-2">
          <span>365-Day Activity &amp; Streak Matrix</span>
          {#if displayYear}
            <span class="text-xs tabular-nums text-on-surface-variant font-medium">({displayYear})</span>
          {/if}
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Daily listening density and long-term consistency streaks.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Badge variant="primary" class="px-3 py-1 text-[11px] tabular-nums">
        <Flame class="h-3.5 w-3.5" />
        <span>Max Streak: {longestStreak} Days</span>
      </Badge>
      {#if busiestDay}
        <Badge variant="secondary" class="px-3 py-1 text-[11px] tabular-nums">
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
        <div class="w-full overflow-x-auto custom-scrollbar p-4 sm:p-5 rounded-[24px] bg-surface-container-lowest">
          <div class="min-w-[740px] w-full space-y-2">
            <!-- Month Labels aligned 1:1 to exact week columns -->
            <div
              class="grid gap-1 text-[10px] tabular-nums text-outline h-4 items-center"
              style:grid-template-columns="repeat({weeks.length}, minmax(0, 1fr))"
            >
              {#each monthMarkers as marker (marker.label)}
                <span
                  class="whitespace-nowrap overflow-visible font-medium"
                  style:grid-column="{marker.colStart} / span 3"
                >
                  {marker.label}
                </span>
              {/each}
            </div>

            <!-- 53-Week Matrix filling full container width cleanly -->
            <div
              class="grid gap-1"
              style:grid-template-columns="repeat({weeks.length}, minmax(0, 1fr))"
            >
              {#each weeks as weekDays, weekIdx (weekIdx)}
                <div class="flex flex-col gap-1">
                  {#each weekDays as d, dIdx (`${weekIdx}-${dIdx}-${d.dateStr}`)}
                    {#if d.dateStr.startsWith('pad-')}
                      <div class="w-full aspect-square rounded-[4px] opacity-0" aria-hidden="true"></div>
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
                        class="w-full aspect-square rounded-[4px] transition-transform duration-150 hover:scale-125 hover:z-20 cursor-pointer"
                      ></button>
                    {/if}
                  {/each}
                </div>
              {/each}
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-on-surface-variant pt-1">
          <div class="flex flex-wrap items-center gap-4">
            <span>
              Active Days: <strong class="text-on-surface tabular-nums">{activeDaysCount}</strong>
              <span class="tabular-nums text-outline">({((activeDaysCount / Math.max(1, totalDaysCount)) * 100).toFixed(0)}%)</span>
            </span>
            <span>
              Rest Days: <strong class="text-on-surface-variant tabular-nums">{Math.max(0, totalDaysCount - activeDaysCount)}</strong>
            </span>
            {#if hoveredDay}
              <span class="px-3 py-1 rounded-full bg-primary-container text-on-primary-container tabular-nums font-semibold text-[11px]">
                {hoveredDay.dateStr}: {formatNumber(hoveredDay.plays)} plays ({formatHours(hoveredDay.ms)}h)
              </span>
            {/if}
          </div>

          <div class="flex items-center gap-1.5 text-[10px] tabular-nums text-outline">
            <span>0h</span>
            {#each M3E_HEATMAP_SCALE as swatch (swatch)}
              <div
                class="w-3 h-3 rounded-[4px]"
                style:background-color={swatch}
              ></div>
            {/each}
            <span>Peak</span>
          </div>
        </div>
      </div>
    {:else}
      <div class="h-32 flex items-center justify-center text-xs text-on-surface-variant">
        No calendar data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
