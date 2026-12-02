<script lang="ts">
  import { Calendar, Clock, Flame, TrendingUp } from 'lucide-svelte';
  import {
    Badge,
    M3ButtonGroup,
    M3Card,
    M3Shape,
    ProgressBar,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
  import { cn } from '$lib/utils/cn';
  import type { TrackLifecycle } from '$lib/types';

  type LifecycleStatus = TrackLifecycle['status'];

  interface Props {
    data: TrackLifecycle[] | null;
    onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let { data, onSelectTrack }: Props = $props();

  const STAGE_OPTIONS: M3ButtonGroupOption[] = [
    { value: 'ALL', label: 'All Phases' },
    { value: 'SURGING', label: 'Surging' },
    { value: 'PEAK', label: 'Peak' },
    { value: 'DECAYING', label: 'Decaying' },
    { value: 'DORMANT_LEGEND', label: 'Dormant' },
    { value: 'EVERGREEN', label: 'Evergreen' }
  ];

  let filterStage = $state<string>('ALL');
  let selectedTrackKey = $state<string | null>(null);
  let hoveredPointIdx = $state<number | null>(null);

  let lifecycles = $derived(Array.isArray(data) ? data : []);
  let filtered = $derived(
    filterStage === 'ALL'
      ? lifecycles
      : lifecycles.filter((item) => item.status === filterStage)
  );

  let activeTrack = $derived(
    filtered.find((t) => `${t.trackName}:::${t.artistName}` === selectedTrackKey) ??
      filtered[0] ??
      null
  );

  $effect(() => {
    hoveredPointIdx = null;
  });

  const SVG_W = 560;
  const SVG_H = 195;
  const PAD_L = 38;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 30;

  let timeline = $derived(activeTrack?.monthlyTimeline ?? []);
  let maxPlays = $derived(Math.max(1, ...timeline.map((p) => p.plays)));

  let chartPoints = $derived(
    timeline.map((pt, i) => {
      const innerW = SVG_W - PAD_L - PAD_R;
      const innerH = SVG_H - PAD_T - PAD_B;
      const x =
        timeline.length <= 1
          ? PAD_L + innerW / 2
          : PAD_L + (i / (timeline.length - 1)) * innerW;
      const y = PAD_T + innerH - (pt.plays / maxPlays) * innerH;
      return { ...pt, x, y };
    })
  );

  let linePath = $derived(
    chartPoints.length === 0
      ? ''
      : chartPoints
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ')
  );

  let areaPath = $derived(
    chartPoints.length === 0
      ? ''
      : `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(SVG_H - PAD_B).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(SVG_H - PAD_B).toFixed(1)} Z`
  );

  function statusColorVar(status: LifecycleStatus): string {
    switch (status) {
      case 'SURGING':
        return 'var(--chart-1)';
      case 'PEAK':
        return 'var(--chart-4)';
      case 'DECAYING':
        return 'var(--md-sys-color-error)';
      case 'DORMANT_LEGEND':
        return 'var(--chart-5)';
      default:
        return 'var(--chart-2)';
    }
  }

  function statusBadgeVariant(
    status: LifecycleStatus
  ): 'primary' | 'tertiary' | 'destructive' | 'accent' | 'secondary' {
    switch (status) {
      case 'SURGING':
        return 'primary';
      case 'PEAK':
        return 'tertiary';
      case 'DECAYING':
        return 'destructive';
      case 'DORMANT_LEGEND':
        return 'accent';
      default:
        return 'secondary';
    }
  }
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Obsession Lifecycle &amp; Burnout
        </h3>
        <Badge variant="tertiary">Half-Life Decay</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Models track hyper-fixation surges, peak velocity, and natural fade curves over time.
      </p>
    </div>

    <div class="overflow-x-auto max-w-full pb-0.5 custom-scrollbar">
      <M3ButtonGroup
        options={STAGE_OPTIONS}
        bind:value={filterStage}
        size="sm"
        variant="tonal"
        ariaLabel="Filter obsession phase"
      />
    </div>
  </div>

  {#if lifecycles.length === 0}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="flower" size={56} tone="surface">
        <Flame class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">No obsession lifecycles modeled yet.</p>
      <p class="type-body-medium text-on-surface-variant">
        Requires tracks with at least 10 logged plays to compute decay momentum.
      </p>
    </M3Card>
  {:else if filtered.length === 0}
    <div class="py-10 text-center type-body-medium text-on-surface-variant">
      No tracks currently in the {filterStage.replace(/_/g, ' ').toLowerCase()} phase.
    </div>
  {:else}
    <!-- Interactive SVG Lifecycle Curve for Active Track -->
    {#if activeTrack}
      {@const activeColor = statusColorVar(activeTrack.status)}
      <M3Card
        variant="filled"
        radius="xl"
        padding="md"
        class="bg-surface-container-high space-y-4"
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-2.5 flex-wrap">
              <TrendingUp class="h-4 w-4 text-primary shrink-0" />
              <span class="type-title-large text-on-surface truncate">
                {activeTrack.trackName}
              </span>
              <Badge variant={statusBadgeVariant(activeTrack.status)}>
                {activeTrack.status.replace(/_/g, ' ')}
              </Badge>
            </div>
            <p class="type-body-medium text-on-surface-variant text-xs truncate">
              {activeTrack.artistName} • First: <span class="tabular-nums">{activeTrack.firstPlayed}</span> • Last: <span class="tabular-nums">{activeTrack.lastPlayed}</span>
            </p>
          </div>

          <div class="flex items-center gap-2 type-label-medium tabular-nums shrink-0 flex-wrap">
            <span class="px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant">
              Half-Life: <strong class="text-on-surface">{activeTrack.halfLifeDays}d</strong>
            </span>
            <span class="px-3 py-1.5 rounded-full bg-primary-container text-on-primary-container">
              Decay: <strong>{activeTrack.decayRate}%</strong>
            </span>
          </div>
        </div>

        <div class="relative w-full rounded-[20px] bg-surface-container-lowest p-3 sm:p-4">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            class="w-full h-44 sm:h-48 select-none"
            role="img"
            aria-label={`Monthly obsession decay curve for ${activeTrack.trackName}`}
          >
            <defs>
              <linearGradient id="obsession-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color={activeColor} stop-opacity="0.38" />
                <stop offset="100%" stop-color={activeColor} stop-opacity="0.02" />
              </linearGradient>
            </defs>

            <!-- Horizontal Reference Grid -->
            {#each [0, 0.5, 1] as frac (frac)}
              {@const gy = PAD_T + (SVG_H - PAD_T - PAD_B) * (1 - frac)}
              <line
                x1={PAD_L}
                y1={gy}
                x2={SVG_W - PAD_R}
                y2={gy}
                stroke="var(--md-sys-color-outline-variant)"
                stroke-opacity="0.45"
                stroke-dasharray="3 3"
              />
              <text
                x={PAD_L - 8}
                y={gy + 3}
                text-anchor="end"
                fill="var(--md-sys-color-on-surface-variant)"
                font-size="9.5"
                font-family="var(--font-sans)"
              >
                {Math.round(maxPlays * frac)}
              </text>
            {/each}

            <!-- Area + Trajectory Curve -->
            {#if areaPath}
              <path d={areaPath} fill="url(#obsession-area-grad)" />
            {/if}
            {#if linePath}
              <path
                d={linePath}
                fill="none"
                stroke={activeColor}
                stroke-width="2.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            {/if}

            <!-- Interactive Month Vertices -->
            {#each chartPoints as pt, idx (`${pt.month}-${idx}`)}
              {@const isPeak = pt.month === activeTrack.peakMonth}
              {@const isHovered = hoveredPointIdx === idx}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 6 : isPeak ? 4.8 : 3.4}
                fill={isPeak ? 'var(--chart-4)' : activeColor}
                stroke="var(--md-sys-color-surface-container-lowest)"
                stroke-width="1.8"
                class="cursor-pointer transition-all"
                role="button"
                tabindex="0"
                aria-label={`${pt.month}: ${pt.plays} plays`}
                onmouseenter={() => (hoveredPointIdx = idx)}
                onmouseleave={() => (hoveredPointIdx = null)}
                onfocus={() => (hoveredPointIdx = idx)}
                onblur={() => (hoveredPointIdx = null)}
              />

              {#if idx === 0 || idx === chartPoints.length - 1 || isPeak || chartPoints.length <= 8}
                <text
                  x={pt.x}
                  y={SVG_H - 9}
                  text-anchor="middle"
                  fill={isPeak ? 'var(--chart-4)' : 'var(--md-sys-color-on-surface-variant)'}
                  font-size="9"
                  font-family="var(--font-sans)"
                  font-weight={isPeak ? '700' : '500'}
                >
                  {pt.month}
                </text>
              {/if}
            {/each}
          </svg>

          {#if hoveredPointIdx !== null && chartPoints[hoveredPointIdx]}
            {@const hovered = chartPoints[hoveredPointIdx]}
            <div class="mt-2 px-3.5 py-2 rounded-[14px] bg-surface-container text-xs tabular-nums flex items-center justify-between">
              <span class="text-primary font-semibold flex items-center gap-1.5">
                <Calendar class="h-3.5 w-3.5" /> {hovered.month}
              </span>
              <span class="text-on-surface">
                <strong>{hovered.plays}</strong> streams
                {#if hovered.month === activeTrack.peakMonth}
                  <span class="text-chart-4 font-semibold ml-1.5">(Peak Obsession)</span>
                {/if}
              </span>
            </div>
          {/if}
        </div>
      </M3Card>
    {/if}

    <!-- Track Lifecycle Selector Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
      {#each filtered as item, idx (`${item.trackName}-${item.artistName}-${idx}`)}
        {@const key = `${item.trackName}:::${item.artistName}`}
        {@const isSelected = activeTrack && `${activeTrack.trackName}:::${activeTrack.artistName}` === key}

        <div
          role="button"
          tabindex="0"
          onclick={() => {
            selectedTrackKey = key;
          }}
          onkeydown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              selectedTrackKey = key;
            }
          }}
          class={cn(
            'm3-state-layer p-4 space-y-3 cursor-pointer transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-[0.985]',
            isSelected
              ? 'rounded-[28px] bg-primary-container text-on-primary-container shadow-md'
              : 'rounded-[20px] bg-surface-container-high text-on-surface hover:bg-surface-container-highest hover:rounded-[24px]'
          )}
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <h4 class="type-title-medium truncate">
                {item.trackName}
              </h4>
              <p
                class={cn(
                  'text-xs truncate',
                  isSelected ? 'text-on-primary-container/80' : 'text-on-surface-variant'
                )}
              >
                {item.artistName}
              </p>
            </div>
            <Badge variant={statusBadgeVariant(item.status)}>
              {item.status.replace(/_/g, ' ')}
            </Badge>
          </div>

          <div
            class={cn(
              'grid grid-cols-3 gap-2 text-center text-[11px] tabular-nums py-2.5 px-2 rounded-[14px]',
              isSelected ? 'bg-surface-container-lowest/30' : 'bg-surface-container'
            )}
          >
            <div>
              <span class="opacity-70 block text-[10px]">Total</span>
              <strong>{item.totalPlays}</strong>
            </div>
            <div>
              <span class="opacity-70 block text-[10px]">Peak Mo</span>
              <strong>{item.peakMonth}</strong>
            </div>
            <div>
              <span class="opacity-70 block text-[10px]">Half-Life</span>
              <strong class="inline-flex items-center gap-0.5">
                <Clock class="h-3 w-3 text-chart-4" />
                {item.halfLifeDays}d
              </strong>
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="flex justify-between text-[11px] tabular-nums">
              <span class="opacity-75">Decay Momentum</span>
              <span class="font-bold">{item.decayRate}%</span>
            </div>
            <ProgressBar
              value={item.decayRate}
              max={100}
              heightClass="h-1.5"
              class={isSelected ? 'bg-surface-container-lowest/35' : 'bg-surface-container-highest'}
              colorClass={isSelected ? 'bg-on-primary-container' : 'bg-primary'}
            />
          </div>

          {#if onSelectTrack}
            <div class="flex justify-end pt-0.5">
              <button
                type="button"
                onclick={(e) => {
                  e.stopPropagation();
                  onSelectTrack?.({ name: item.trackName, artist: item.artistName, uri: item.uri });
                }}
                class={cn(
                  'type-label-medium hover:underline cursor-pointer',
                  isSelected ? 'text-on-primary-container' : 'text-primary'
                )}
              >
                Inspect Track Dive
              </button>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</M3Card>
