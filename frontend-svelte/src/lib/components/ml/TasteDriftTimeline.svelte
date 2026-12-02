<script lang="ts">
  import { Activity, ArrowDownRight, ArrowUpRight, Flame, ShieldCheck, Sparkles } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { Badge, M3Card, M3Shape } from '$lib/components/ui';
  import type { TasteDriftResult } from '$lib/types';

  interface Props {
    data: TasteDriftResult | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let hoveredIdx = $state<number | null>(null);

  let periods = $derived(data?.periods ?? []);
  let pivots = $derived(data?.pivots ?? []);

  const SVG_W = 1040;
  const SVG_H = 260;
  const PAD_L = 48;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 34;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  let points = $derived.by(() => {
    const n = periods.length;
    if (n === 0) return [];
    return periods.map((p, idx) => {
      const x = n === 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (n - 1)) * PLOT_W;
      const yDrift = PAD_T + PLOT_H - (p.driftScore / 100) * PLOT_H;
      const yEntropy = PAD_T + PLOT_H - (p.entropyScore / 100) * PLOT_H;
      return { ...p, idx, x, yDrift, yEntropy };
    });
  });

  let driftLinePath = $derived(
    points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.yDrift.toFixed(1)}`).join(' ')
  );

  let driftAreaPath = $derived.by(() => {
    if (points.length === 0) return '';
    const baseY = (PAD_T + PLOT_H).toFixed(1);
    return `${driftLinePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`;
  });

  let entropyLinePath = $derived(
    points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.yEntropy.toFixed(1)}`).join(' ')
  );

  let labelStep = $derived(Math.max(1, Math.ceil(points.length / 10)));
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Taste Drift &amp; Change-Point Detection
        </h3>
        <Badge variant="tertiary">Jensen-Shannon Divergence</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Measures quarter-over-quarter divergence in your artist distribution to pinpoint exact taste pivots.
      </p>
    </div>

    {#if data && periods.length > 0}
      <Badge variant="primary" class="px-3 py-1 text-xs tabular-nums self-start sm:self-auto">
        <Sparkles class="h-3.5 w-3.5" />
        <span>{pivots.length} Pivots across {periods.length} Quarters</span>
      </Badge>
    {/if}
  </div>

  {#if !data || periods.length < 2}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="sunny" size={56} tone="surface">
        <Activity class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">
        Requires at least 2 active quarters to measure taste drift.
      </p>
      <p class="type-body-medium text-on-surface-variant">
        Select All-Time or a multi-quarter range to detect listening change-points.
      </p>
    </M3Card>
  {:else}
    <!-- Top KPI Strip -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
      <M3Card variant="tonal-primary" radius="xl" padding="md" class="space-y-1">
        <span class="type-label-medium text-on-primary-container/80 flex items-center gap-1.5">
          <ShieldCheck class="h-3.5 w-3.5" />
          <span>Taste Stability</span>
        </span>
        <p class="type-headline-medium text-on-primary-container tabular-nums">
          {data.stabilityScore}%
        </p>
        <p class="text-xs text-on-primary-container/75">
          Inverse of average quarterly JSD shift
        </p>
      </M3Card>

      <M3Card variant="elevated" radius="xl" padding="md" class="space-y-1">
        <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
          <Activity class="h-3.5 w-3.5 text-secondary" />
          <span>Average Quarterly Drift</span>
        </span>
        <p class="type-headline-medium text-on-surface tabular-nums">
          {data.averageDrift}%
        </p>
        <p class="text-xs text-on-surface-variant">
          Baseline artist turnover per quarter
        </p>
      </M3Card>

      <M3Card variant="tonal-tertiary" radius="xl" padding="md" class="space-y-1">
        <span class="type-label-medium text-on-tertiary-container/80 flex items-center gap-1.5">
          <Flame class="h-3.5 w-3.5" />
          <span>Biggest Inflection</span>
        </span>
        <p class="type-headline-medium text-on-tertiary-container tabular-nums">
          {data.mostVolatilePeriod ?? '—'}
        </p>
        <p class="text-xs text-on-tertiary-container/75">
          Highest Jensen-Shannon divergence spike
        </p>
      </M3Card>
    </div>

    <!-- Quarterly Drift & Entropy SVG Chart -->
    <div class="w-full p-4 sm:p-5 rounded-[24px] bg-surface-container-lowest space-y-3">
      <svg
        viewBox="0 0 {SVG_W} {SVG_H}"
        class="w-full h-auto select-none"
        role="img"
        aria-label="Quarterly Jensen-Shannon taste drift timeline"
      >
        <defs>
          <linearGradient id="mlDriftArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stop-color="var(--chart-3)" stop-opacity="0.38" />
            <stop offset="95%" stop-color="var(--chart-3)" stop-opacity="0.02" />
          </linearGradient>
        </defs>

        {#each [0, 25, 50, 75, 100] as tick (tick)}
          {@const yPos = PAD_T + PLOT_H - (tick / 100) * PLOT_H}
          <line
            x1={PAD_L}
            y1={yPos}
            x2={SVG_W - PAD_R}
            y2={yPos}
            stroke="var(--md-sys-color-outline-variant)"
            stroke-opacity="0.38"
            stroke-dasharray="3 3"
          />
          <text
            x={PAD_L - 8}
            y={yPos}
            text-anchor="end"
            dominant-baseline="middle"
            fill="var(--md-sys-color-outline)"
            font-size="9.5"
            font-family="var(--font-mono)"
          >
            {tick}%
          </text>
        {/each}

        <!-- Entropy reference line -->
        {#if entropyLinePath}
          <path
            d={entropyLinePath}
            fill="none"
            stroke="var(--chart-2)"
            stroke-width="1.75"
            stroke-dasharray="5 4"
            stroke-opacity="0.75"
          />
        {/if}

        <!-- JSD Drift Area + Curve -->
        {#if driftAreaPath}
          <path d={driftAreaPath} fill="url(#mlDriftArea)" />
          <path
            d={driftLinePath}
            fill="none"
            stroke="var(--chart-3)"
            stroke-width="2.4"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        {/if}

        <!-- Interactive Quarter Points -->
        {#each points as pt (pt.period)}
          {@const isHovered = hoveredIdx === pt.idx}
          <g
            class="cursor-pointer"
            role="button"
            tabindex="0"
            aria-label="{pt.period}: {pt.driftScore}% drift, {pt.entropyScore}% entropy"
            onmouseenter={() => (hoveredIdx = pt.idx)}
            onmouseleave={() => (hoveredIdx = null)}
            onfocus={() => (hoveredIdx = pt.idx)}
            onblur={() => (hoveredIdx = null)}
          >
            {#if pt.isPivot}
              <line
                x1={pt.x}
                y1={PAD_T}
                x2={pt.x}
                y2={PAD_T + PLOT_H}
                stroke="var(--chart-3)"
                stroke-opacity="0.32"
                stroke-dasharray="2 3"
              />
            {/if}
            <circle
              cx={pt.x}
              cy={pt.yDrift}
              r={isHovered ? 6 : pt.isPivot ? 5 : 3}
              fill={pt.isPivot ? 'var(--chart-3)' : 'var(--chart-1)'}
              stroke="var(--md-sys-color-surface-container-lowest)"
              stroke-width="1.6"
            />
            <rect
              x={pt.x - 10}
              y={PAD_T}
              width="20"
              height={PLOT_H}
              fill="transparent"
            />
            {#if pt.idx % labelStep === 0 || pt.idx === points.length - 1}
              <text
                x={pt.x}
                y={SVG_H - 12}
                text-anchor="middle"
                fill={pt.isPivot ? 'var(--chart-3)' : 'var(--md-sys-color-outline)'}
                font-size="9.5"
                font-family="var(--font-mono)"
                font-weight={pt.isPivot ? '700' : '400'}
              >
                {pt.period}
              </text>
            {/if}
          </g>
        {/each}
      </svg>

      <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant/20 text-xs">
        <div class="flex flex-wrap items-center gap-4">
          <span class="flex items-center gap-1.5 text-on-surface-variant">
            <span class="w-2.5 h-2.5 rounded-full" style:background-color="var(--chart-3)"></span>
            <span>JSD Taste Drift (%)</span>
          </span>
          <span class="flex items-center gap-1.5 text-on-surface-variant">
            <span class="w-2.5 h-2.5 rounded-full" style:background-color="var(--chart-2)"></span>
            <span>Shannon Entropy (%)</span>
          </span>
        </div>

        {#if hoveredIdx !== null && points[hoveredIdx]}
          {@const active = points[hoveredIdx]}
          <span class="tabular-nums text-on-surface font-semibold">
            {active.period} • Drift {active.driftScore}% • Entropy {active.entropyScore}% • Top: {active.topArtist} ({formatNumber(active.plays)} plays)
          </span>
        {/if}
      </div>
    </div>

    <!-- Detected Change-Point Pivot Cards -->
    {#if pivots.length > 0}
      <div class="space-y-3">
        <h4 class="type-title-medium text-on-surface px-0.5">
          Detected Change-Point Pivots
        </h4>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {#each pivots as pivot (pivot.period)}
            <M3Card variant="elevated" radius="xl" padding="md" class="space-y-3.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[11px] tabular-nums text-on-surface-variant">
                    {pivot.previousPeriod} → {pivot.period}
                  </span>
                  <h5 class="type-title-medium text-on-surface mt-0.5">
                    {pivot.period} Taste Pivot
                  </h5>
                </div>
                <Badge variant="tertiary" class="tabular-nums">
                  {pivot.driftScore}% Drift • Z={pivot.zScore}
                </Badge>
              </div>

              <p class="type-body-medium text-xs text-on-surface-variant">
                {pivot.summary}
              </p>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div class="rounded-[16px] bg-surface-container p-3 space-y-1.5">
                  <span class="text-[11px] font-semibold text-error flex items-center gap-1">
                    <ArrowDownRight class="h-3.5 w-3.5" />
                    <span>Fading Rotation</span>
                  </span>
                  {#each pivot.exitingArtists as art (art.name)}
                    <button
                      type="button"
                      onclick={() => onSelectArtist?.(art.name)}
                      class="w-full flex items-center justify-between gap-2 text-xs text-on-surface hover:text-primary transition-colors cursor-pointer"
                    >
                      <span class="truncate">{art.name}</span>
                      <span class="tabular-nums text-error font-semibold shrink-0">{art.delta}%</span>
                    </button>
                  {/each}
                </div>

                <div class="rounded-[16px] bg-surface-container p-3 space-y-1.5">
                  <span class="text-[11px] font-semibold text-primary flex items-center gap-1">
                    <ArrowUpRight class="h-3.5 w-3.5" />
                    <span>Rising Rotation</span>
                  </span>
                  {#each pivot.risingArtists as art (art.name)}
                    <button
                      type="button"
                      onclick={() => onSelectArtist?.(art.name)}
                      class="w-full flex items-center justify-between gap-2 text-xs text-on-surface hover:text-primary transition-colors cursor-pointer"
                    >
                      <span class="truncate">{art.name}</span>
                      <span class="tabular-nums text-primary font-semibold shrink-0">+{art.delta}%</span>
                    </button>
                  {/each}
                </div>
              </div>
            </M3Card>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</M3Card>
