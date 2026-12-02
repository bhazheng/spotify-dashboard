<script lang="ts">
  import { Coffee, Flame } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    ApiErrorCard,
    Badge,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3Shape,
    Skeleton
  } from '$lib/components/ui';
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

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-wrap items-center justify-between gap-2.5">
    <div class="flex items-start gap-3">
      <M3Shape shape="softBurst" size={42} tone="primary">
        <Coffee class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Listening Sessions &amp; Marathons
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Continuous playback session lengths and deep-listening runs.
        </p>
      </div>
    </div>

    {#if longestMarathon}
      <Badge variant="tertiary" class="px-3 py-1 text-[11px] tabular-nums">
        <Flame class="h-3.5 w-3.5" />
        <span>
          Marathon: {longestMarathon.duration.toLowerCase().includes('track')
            ? longestMarathon.duration
            : `${longestMarathon.duration} (${longestMarathon.trackCount} tracks)`}
        </span>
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
        <div class="p-3 rounded-[24px] bg-surface-container-low">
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
                stroke="var(--md-sys-color-outline-variant)"
                stroke-opacity="0.45"
                stroke-dasharray="3 3"
              />
              <text
                x={28}
                y={yPos}
                text-anchor="end"
                dominant-baseline="middle"
                fill="var(--md-sys-color-outline)"
                font-size="8.5"
                font-family="var(--font-mono)"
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
                  fill="var(--md-sys-color-on-surface)"
                  font-size="9"
                  font-family="var(--font-mono)"
                  font-weight="bold"
                >
                  {formatNumber(cat.count)}
                </text>
                <text
                  x={x + barW / 2}
                  y={136}
                  text-anchor="middle"
                  fill="var(--md-sys-color-on-surface-variant)"
                  font-size="9"
                  font-family="var(--font-sans)"
                >
                  {cat.name.split(' ')[0]}
                </text>
              </g>
            {/each}
          </svg>
        </div>

        <!-- Category Breakdown Segmented List -->
        <M3ListGroup gap="tight">
          {#each sessionCategories as cat, idx (cat.name)}
            {@const dotColor = resolveM3EColor(cat.color, idx, cat.name, M3E_SESSION_PALETTE)}
            <M3ListItem
              active={hoveredIdx === idx}
              class="py-2.5 bg-surface-container-high"
            >
              {#snippet leading()}
                <span class="w-3 h-3 rounded-full shrink-0" style:background-color={dotColor}></span>
              {/snippet}
              <span class="text-xs font-medium truncate block">{cat.name}</span>
              {#snippet trailing()}
                <div class="flex items-center gap-3 tabular-nums text-xs">
                  <span class="text-[11px] opacity-75">{cat.hours}h</span>
                  <span class="font-bold">{formatNumber(cat.count)} sessions</span>
                </div>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </div>

      <!-- Quick Metrics Bar -->
      <div class="grid grid-cols-2 gap-3 text-xs">
        <M3Card variant="elevated" radius="lg" padding="sm">
          <span class="type-label-medium text-on-surface-variant block">Total Sessions</span>
          <strong class="type-title-large text-on-surface tabular-nums mt-0.5 block">{formatNumber(totalSessions)}</strong>
        </M3Card>
        <M3Card variant="tonal-primary" radius="lg" padding="sm">
          <span class="type-label-medium text-on-primary-container/80 block">Average Session</span>
          <strong class="type-title-large text-on-primary-container tabular-nums mt-0.5 block">{avgSessionMins} mins</strong>
        </M3Card>
      </div>
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-on-surface-variant">
        No listening session data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
