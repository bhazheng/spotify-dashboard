<script lang="ts">
  import { Activity, AlertTriangle, FastForward, ShieldCheck } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    Badge,
    M3ButtonGroup,
    M3Card,
    M3ListGroup,
    M3ListItem,
    M3Shape,
    ProgressBar,
    type M3ButtonGroupOption
  } from '$lib/components/ui';
  import type { SkipInsights } from '$lib/types';

  interface Props {
    data: SkipInsights | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let activeTab = $state<string>('skipped');
  let hoveredSlotIdx = $state<number | null>(null);

  let tabOptions = $derived<M3ButtonGroupOption[]>([
    {
      value: 'skipped',
      label: `Rapid-Skip (${data?.topSkippedArtists.length ?? 0})`
    },
    {
      value: 'completed',
      label: `High-Retention (${data?.topCompletedArtists.length ?? 0})`
    }
  ]);

  const SVG_W = 540;
  const SVG_H = 195;
  const PAD_L = 38;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 34;

  const SLOT_ORDER = [
    'Morning (05:00 - 12:00)',
    'Afternoon (12:00 - 17:00)',
    'Evening (17:00 - 22:00)',
    'Late Night (22:00 - 05:00)'
  ];

  let orderedSlots = $derived.by(() => {
    const raw = data?.timeOfDayRisk ?? [];
    return [...raw].sort((a, b) => {
      const ia = SLOT_ORDER.indexOf(a.timeSlot);
      const ib = SLOT_ORDER.indexOf(b.timeSlot);
      if (ia === -1 && ib === -1) return a.timeSlot.localeCompare(b.timeSlot);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  });

  let maxRisk = $derived(
    Math.max(50, data?.personalizedThreshold ?? 0, ...orderedSlots.map((s) => s.skipRate))
  );

  let slotGeometry = $derived(
    orderedSlots.map((slot, idx) => {
      const innerW = SVG_W - PAD_L - PAD_R;
      const innerH = SVG_H - PAD_T - PAD_B;
      const step = innerW / Math.max(1, orderedSlots.length);
      const barW = Math.min(54, step * 0.48);
      const cx = PAD_L + step * idx + step / 2;
      const barH = (slot.skipRate / maxRisk) * innerH;
      const y = PAD_T + innerH - barH;
      const color =
        slot.skipRate > 40
          ? 'var(--md-sys-color-error)'
          : slot.skipRate > 20
            ? 'var(--chart-4)'
            : 'var(--chart-1)';
      const shortLabel = slot.timeSlot.split(' (')[0];
      return { ...slot, cx, x: cx - barW / 2, y, barW, barH, color, shortLabel };
    })
  );

  let fatigueCurvePath = $derived(
    slotGeometry.length < 2
      ? ''
      : slotGeometry
          .map((s, i) => `${i === 0 ? 'M' : 'L'} ${s.cx.toFixed(1)} ${s.y.toFixed(1)}`)
          .join(' ')
  );

  let thresholdY = $derived(
    PAD_T +
      (SVG_H - PAD_T - PAD_B) *
        (1 - Math.min(1, (data?.personalizedThreshold ?? 30) / maxRisk))
  );

  function riskBadgeVariant(level: string): 'destructive' | 'tertiary' | 'primary' {
    if (level === 'HIGH') return 'destructive';
    if (level === 'MODERATE') return 'tertiary';
    return 'primary';
  }
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Skip &amp; Fatigue Insights
        </h3>
        <Badge variant="tertiary">Completion Loyalty</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Profiles listen-through loyalty, skip probability drivers, and time-of-day fatigue patterns.
      </p>
    </div>

    {#if data}
      <div class="flex items-center gap-2 tabular-nums text-xs text-on-surface-variant flex-wrap shrink-0">
        <span class="bg-surface-container-high px-3 py-1.5 rounded-full">
          Evaluated: <strong class="text-on-surface">{formatNumber(data.totalAnalyzed)} plays</strong>
        </span>
        <span class="bg-surface-container-high px-3 py-1.5 rounded-full">
          Threshold: <strong class="text-chart-4">{data.personalizedThreshold}%</strong>
        </span>
        <Badge variant="primary">
          {Math.max(0, 100 - data.overallSkipRate)}% Loyal Completion
        </Badge>
      </div>
    {/if}
  </div>

  {#if !data}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="cookie9" size={56} tone="surface">
        <FastForward class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">
        No skip classification telemetry available yet.
      </p>
      <p class="type-body-medium text-on-surface-variant">
        Ingest streaming history to profile skip fatigue and artist completion loyalty.
      </p>
    </M3Card>
  {:else}
    <!-- Fatigue Probability Drivers -->
    <div class="space-y-3">
      <h4 class="type-label-large text-on-surface-variant uppercase tracking-wider flex items-center gap-2">
        <AlertTriangle class="h-4 w-4 text-tertiary" />
        <span>Skip Probability Drivers</span>
      </h4>

      {#if data.fatigueRecommendations.length === 0}
        <M3Card
          variant="tonal-primary"
          radius="xl"
          padding="sm"
          class="flex items-center gap-3"
        >
          <ShieldCheck class="h-5 w-5 shrink-0" />
          <p class="type-body-medium">
            No artists exceed your <strong class="tabular-nums">{data.personalizedThreshold}%</strong> personalized fatigue threshold.
          </p>
        </M3Card>
      {:else}
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {#each data.fatigueRecommendations.slice(0, 3) as rec (rec.artist)}
            <M3Card
              variant="filled"
              radius="xl"
              padding="md"
              interactive
              class="bg-surface-container-high hover:bg-surface-container-highest"
            >
              <button
                type="button"
                onclick={() => onSelectArtist?.(rec.artist)}
                class="w-full text-left space-y-3 cursor-pointer"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="type-title-medium text-on-surface truncate">
                    {rec.artist}
                  </span>
                  <Badge variant={riskBadgeVariant(rec.riskLevel)}>
                    {rec.riskLevel}
                  </Badge>
                </div>

                <p class="type-body-medium text-on-surface-variant text-xs leading-relaxed">
                  {rec.advice}
                </p>

                <div class="space-y-1.5 pt-1">
                  <div class="flex justify-between type-label-medium tabular-nums">
                    <span class="text-on-surface-variant">Skip Risk</span>
                    <span class="text-error font-bold">{rec.skipRate}%</span>
                  </div>
                  <ProgressBar
                    value={rec.skipRate}
                    max={100}
                    heightClass="h-2"
                    class="bg-surface-container-lowest"
                    colorClass={rec.riskLevel === 'HIGH' ? 'bg-error' : 'bg-tertiary'}
                  />
                </div>
              </button>
            </M3Card>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Circadian Fatigue Curve SVG -->
    <M3Card
      variant="filled"
      radius="xl"
      padding="md"
      class="bg-surface-container-high space-y-3"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span class="type-label-large text-on-surface-variant uppercase tracking-wider flex items-center gap-2">
          <Activity class="h-4 w-4 text-primary" />
          <span>Circadian Skip Fatigue Curve</span>
        </span>
        <span class="type-label-medium tabular-nums text-on-surface-variant">
          Dashed threshold: <strong class="text-chart-4">{data.personalizedThreshold}%</strong>
        </span>
      </div>

      {#if slotGeometry.length > 0}
        <div class="rounded-[20px] bg-surface-container-lowest p-3 sm:p-4 space-y-2">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            class="w-full h-44 select-none"
            role="img"
            aria-label="Skip rate percentage across time of day slots"
          >
            <!-- Y Grid -->
            {#each [0, 25, 50, 75, 100] as tick (tick)}
              {#if tick <= maxRisk}
                {@const gy = PAD_T + (SVG_H - PAD_T - PAD_B) * (1 - tick / maxRisk)}
                <line
                  x1={PAD_L}
                  y1={gy}
                  x2={SVG_W - PAD_R}
                  y2={gy}
                  stroke="var(--md-sys-color-outline-variant)"
                  stroke-opacity="0.4"
                />
                <text
                  x={PAD_L - 8}
                  y={gy + 3}
                  text-anchor="end"
                  fill="var(--md-sys-color-on-surface-variant)"
                  font-size="9"
                  font-family="var(--font-sans)"
                >
                  {tick}%
                </text>
              {/if}
            {/each}

            <!-- Personalized Threshold Line -->
            <line
              x1={PAD_L}
              y1={thresholdY}
              x2={SVG_W - PAD_R}
              y2={thresholdY}
              stroke="var(--chart-4)"
              stroke-dasharray="4 4"
              stroke-opacity="0.8"
              stroke-width="1.5"
            />

            <!-- Bars -->
            {#each slotGeometry as slot, idx (slot.timeSlot)}
              <g
                class="cursor-pointer"
                role="button"
                tabindex="0"
                aria-label={`${slot.timeSlot}: ${slot.skipRate}% skip rate`}
                onmouseenter={() => (hoveredSlotIdx = idx)}
                onmouseleave={() => (hoveredSlotIdx = null)}
                onfocus={() => (hoveredSlotIdx = idx)}
                onblur={() => (hoveredSlotIdx = null)}
              >
                <rect
                  x={slot.x}
                  y={slot.y}
                  width={slot.barW}
                  height={Math.max(6, slot.barH)}
                  rx={10}
                  fill={slot.color}
                  opacity={hoveredSlotIdx === null || hoveredSlotIdx === idx ? 0.9 : 0.45}
                />
                <text
                  x={slot.cx}
                  y={slot.y - 6}
                  text-anchor="middle"
                  fill={slot.color}
                  font-size="9.5"
                  font-family="var(--font-sans)"
                  font-weight="700"
                >
                  {slot.skipRate}%
                </text>
                <text
                  x={slot.cx}
                  y={SVG_H - 10}
                  text-anchor="middle"
                  fill="var(--md-sys-color-on-surface-variant)"
                  font-size="9.5"
                  font-family="var(--font-sans)"
                >
                  {slot.shortLabel}
                </text>
              </g>
            {/each}

            <!-- Fatigue Trend Curve -->
            {#if fatigueCurvePath}
              <path
                d={fatigueCurvePath}
                fill="none"
                stroke="var(--md-sys-color-on-surface)"
                stroke-opacity="0.75"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              {#each slotGeometry as slot (slot.timeSlot)}
                <circle
                  cx={slot.cx}
                  cy={slot.y}
                  r="3.5"
                  fill="var(--md-sys-color-on-surface)"
                  stroke="var(--md-sys-color-surface-container-lowest)"
                  stroke-width="1.5"
                />
              {/each}
            {/if}
          </svg>

          {#if hoveredSlotIdx !== null && slotGeometry[hoveredSlotIdx]}
            {@const hs = slotGeometry[hoveredSlotIdx]}
            <div class="px-3.5 py-2 rounded-[14px] bg-surface-container text-xs tabular-nums flex items-center justify-between">
              <span class="text-on-surface font-semibold">{hs.timeSlot}</span>
              <span class="text-primary font-bold">{hs.skipRate}% skip rate</span>
            </div>
          {/if}
        </div>
      {/if}
    </M3Card>

    <!-- Rapid-Skip vs High-Retention Artists Segmented List -->
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <M3ButtonGroup
          options={tabOptions}
          bind:value={activeTab}
          size="md"
          variant="tonal"
          ariaLabel="Artist retention view"
          class="tabular-nums"
        />
      </div>

      {#if activeTab === 'skipped'}
        <M3ListGroup gap="tight">
          {#each data.topSkippedArtists as art, idx (`${art.artist}-${idx}`)}
            <M3ListItem
              onclick={() => onSelectArtist?.(art.artist)}
              class="bg-surface-container-high hover:bg-surface-container-highest"
            >
              {#snippet leading()}
                <div class="flex items-center gap-3">
                  <span class="type-label-medium tabular-nums text-on-surface-variant w-5 text-center">
                    #{idx + 1}
                  </span>
                  {#if art.imageUrl}
                    <img
                      src={art.imageUrl}
                      alt={art.artist}
                      class="h-9 w-9 rounded-full object-cover bg-surface-container-lowest shrink-0"
                    />
                  {:else}
                    <M3Shape shape="cookie9" size={36} tone="surface">
                      <span class="type-label-medium text-error font-bold">
                        {art.artist.slice(0, 2).toUpperCase()}
                      </span>
                    </M3Shape>
                  {/if}
                </div>
              {/snippet}

              <p class="type-title-medium text-on-surface truncate">{art.artist}</p>

              {#snippet trailing()}
                <div class="flex items-center gap-2.5 shrink-0">
                  <span class="type-label-medium tabular-nums text-on-surface-variant">
                    {art.totalPlays} plays
                  </span>
                  <Badge variant="destructive" class="tabular-nums">
                    {art.skipRate}% skip
                  </Badge>
                </div>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      {:else}
        <M3ListGroup gap="tight">
          {#each data.topCompletedArtists as art, idx (`${art.artist}-${idx}`)}
            <M3ListItem
              onclick={() => onSelectArtist?.(art.artist)}
              class="bg-surface-container-high hover:bg-surface-container-highest"
            >
              {#snippet leading()}
                <div class="flex items-center gap-3">
                  <span class="type-label-medium tabular-nums text-on-surface-variant w-5 text-center">
                    #{idx + 1}
                  </span>
                  {#if art.imageUrl}
                    <img
                      src={art.imageUrl}
                      alt={art.artist}
                      class="h-9 w-9 rounded-full object-cover bg-surface-container-lowest shrink-0"
                    />
                  {:else}
                    <M3Shape shape="cookie9" size={36} tone="primary">
                      <span class="type-label-medium font-bold">
                        {art.artist.slice(0, 2).toUpperCase()}
                      </span>
                    </M3Shape>
                  {/if}
                </div>
              {/snippet}

              <p class="type-title-medium text-on-surface truncate">{art.artist}</p>

              {#snippet trailing()}
                <div class="flex items-center gap-2.5 shrink-0">
                  <span class="type-label-medium tabular-nums text-on-surface-variant">
                    {art.totalPlays} plays
                  </span>
                  <Badge variant="primary" class="tabular-nums">
                    {art.completionRate}% kept
                  </Badge>
                </div>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      {/if}
    </div>
  {/if}
</M3Card>
