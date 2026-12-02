<script lang="ts">
  import { Activity, AlertTriangle, FastForward, ShieldCheck } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { Badge, GlassCard, Pill, ProgressBar } from '$lib/components/ui';
  import type { SkipInsights } from '$lib/types';

  interface Props {
    data: SkipInsights | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let activeTab = $state<'skipped' | 'completed'>('skipped');
  let hoveredSlotIdx = $state<number | null>(null);

  const SVG_W = 540;
  const SVG_H = 195;
  const PAD_L = 38;
  const PAD_R = 20;
  const PAD_T = 20;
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
        slot.skipRate > 40 ? '#fb4934' : slot.skipRate > 20 ? '#fabd2f' : '#b8bb26';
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

  function riskBadgeVariant(level: string): 'destructive' | 'primary' | 'secondary' {
    if (level === 'HIGH') return 'destructive';
    if (level === 'MODERATE') return 'primary';
    return 'secondary';
  }
</script>

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-primary flex items-center gap-2 flex-wrap">
        <FastForward class="h-5 w-5 text-primary shrink-0" />
        <span>Deep Skip &amp; Fatigue Classifier</span>
        <Badge variant="primary" class="text-[8px]">Supervised Multi-Class</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Classifies listen-through loyalty, skip probability drivers, and time-of-day fatigue curves.
      </p>
    </div>

    {#if data}
      <div class="flex items-center gap-2 font-mono text-[10px] text-muted-foreground flex-wrap">
        <span class="bg-black/35 px-2.5 py-1 rounded-lg border border-white/5">
          Evaluated: <strong class="text-foreground">{formatNumber(data.totalAnalyzed)} plays</strong>
        </span>
        <span class="bg-black/35 px-2.5 py-1 rounded-lg border border-white/5">
          Threshold: <strong class="text-primary">{data.personalizedThreshold}%</strong>
        </span>
        <Badge variant="secondary" class="text-[9px]">
          {Math.max(0, 100 - data.overallSkipRate)}% Loyal Completion
        </Badge>
      </div>
    {/if}
  </div>

  <div class="p-4 sm:p-6 space-y-6">
    {#if !data}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <FastForward class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">
          No skip classification telemetry available yet.
        </p>
        <p class="text-[10px] font-mono text-muted-foreground/70">
          Ingest streaming logs to profile skip fatigue and artist completion loyalty.
        </p>
      </div>
    {:else}
      <!-- Fatigue Probability Drivers -->
      <div class="space-y-2.5">
        <h4 class="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <AlertTriangle class="h-3.5 w-3.5 text-accent" />
          <span>Skip Probability Drivers &amp; Fatigue Warnings</span>
        </h4>

        {#if data.fatigueRecommendations.length === 0}
          <div class="p-4 rounded-xl bg-black/25 border border-white/5 text-xs font-mono text-muted-foreground flex items-center gap-2">
            <ShieldCheck class="h-4 w-4 text-[#b8bb26] shrink-0" />
            <span>No artists exceed your {data.personalizedThreshold}% personalized fatigue threshold.</span>
          </div>
        {:else}
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            {#each data.fatigueRecommendations.slice(0, 3) as rec (rec.artist)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(rec.artist)}
                class="p-3.5 rounded-xl bg-black/25 border border-white/5 hover:border-primary/35 hover:bg-white/5 transition-all space-y-2 text-left cursor-pointer"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-xs font-bold text-foreground truncate">
                    {rec.artist}
                  </span>
                  <Badge variant={riskBadgeVariant(rec.riskLevel)}>
                    {rec.riskLevel} FATIGUE
                  </Badge>
                </div>
                <p class="text-[10px] font-mono text-muted-foreground leading-relaxed">
                  {rec.advice}
                </p>
                <div class="space-y-1 pt-1">
                  <div class="flex justify-between text-[9px] font-mono">
                    <span class="text-muted-foreground">Skip Risk</span>
                    <span class="text-destructive font-bold">{rec.skipRate}%</span>
                  </div>
                  <ProgressBar
                    value={rec.skipRate}
                    max={100}
                    heightClass="h-1.5"
                    colorClass={rec.riskLevel === 'HIGH' ? 'bg-destructive' : 'bg-primary'}
                  />
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Circadian Fatigue Curve SVG -->
      <div class="p-4 rounded-xl bg-black/25 border border-white/5 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span class="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Activity class="h-3.5 w-3.5 text-primary" />
            <span>Circadian Skip Fatigue Curve</span>
          </span>
          <span class="text-[10px] font-mono text-muted-foreground">
            Dashed threshold: <strong class="text-primary">{data.personalizedThreshold}%</strong>
          </span>
        </div>

        {#if slotGeometry.length > 0}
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
                  stroke="rgba(235, 219, 178, 0.06)"
                />
                <text
                  x={PAD_L - 6}
                  y={gy + 3}
                  text-anchor="end"
                  fill="rgba(235, 219, 178, 0.45)"
                  font-size="8.5"
                  font-family="ui-monospace, monospace"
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
              stroke="#fabd2f"
              stroke-dasharray="4 4"
              stroke-opacity="0.7"
              stroke-width="1.2"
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
                  height={Math.max(4, slot.barH)}
                  rx={5}
                  fill={slot.color}
                  opacity={hoveredSlotIdx === null || hoveredSlotIdx === idx ? 0.88 : 0.45}
                />
                <text
                  x={slot.cx}
                  y={slot.y - 6}
                  text-anchor="middle"
                  fill={slot.color}
                  font-size="9"
                  font-family="ui-monospace, monospace"
                  font-weight="bold"
                >
                  {slot.skipRate}%
                </text>
                <text
                  x={slot.cx}
                  y={SVG_H - 12}
                  text-anchor="middle"
                  fill="rgba(235, 219, 178, 0.65)"
                  font-size="9.5"
                  font-family="ui-monospace, monospace"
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
                stroke="#ebdbb2"
                stroke-opacity="0.65"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              {#each slotGeometry as slot (slot.timeSlot)}
                <circle
                  cx={slot.cx}
                  cy={slot.y}
                  r="3.2"
                  fill="#ebdbb2"
                  stroke="#282828"
                  stroke-width="1.2"
                />
              {/each}
            {/if}
          </svg>

          {#if hoveredSlotIdx !== null && slotGeometry[hoveredSlotIdx]}
            {@const hs = slotGeometry[hoveredSlotIdx]}
            <div class="px-3 py-1.5 rounded-lg bg-black/80 border border-white/10 text-[10px] font-mono flex items-center justify-between">
              <span class="text-foreground font-bold">{hs.timeSlot}</span>
              <span class="text-primary font-bold">{hs.skipRate}% skip rate</span>
            </div>
          {/if}
        {/if}
      </div>

      <!-- Rapid-Skip vs High-Retention Artists -->
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-2 border-b border-white/5 pb-3">
          <Pill active={activeTab === 'skipped'} size="md" onclick={() => (activeTab = 'skipped')}>
            Rapid-Skip Artists ({data.topSkippedArtists.length})
          </Pill>
          <Pill active={activeTab === 'completed'} size="md" onclick={() => (activeTab = 'completed')}>
            High-Retention Loyalty ({data.topCompletedArtists.length})
          </Pill>
        </div>

        {#if activeTab === 'skipped'}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            {#each data.topSkippedArtists as art, idx (`${art.artist}-${idx}`)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(art.artist)}
                class="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/5 text-xs font-mono hover:bg-white/5 hover:border-destructive/40 transition-all group cursor-pointer text-left"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <span class="text-muted-foreground w-5 text-center shrink-0">#{idx + 1}</span>
                  <div class="h-8 w-8 rounded-full bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center font-bold text-[10px] text-destructive">
                    {#if art.imageUrl}
                      <img src={art.imageUrl} alt={art.artist} class="h-full w-full object-cover" />
                    {:else}
                      {art.artist.slice(0, 2).toUpperCase()}
                    {/if}
                  </div>
                  <span class="font-bold text-foreground truncate group-hover:text-destructive transition-colors">
                    {art.artist}
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0 ml-2">
                  <span class="text-[10px] text-muted-foreground">{art.totalPlays} plays</span>
                  <Badge variant="destructive">{art.skipRate}% skip</Badge>
                </div>
              </button>
            {/each}
          </div>
        {:else}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            {#each data.topCompletedArtists as art, idx (`${art.artist}-${idx}`)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(art.artist)}
                class="flex items-center justify-between p-3 rounded-xl bg-black/25 border border-white/5 text-xs font-mono hover:bg-white/5 hover:border-secondary/40 transition-all group cursor-pointer text-left"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <span class="text-muted-foreground w-5 text-center shrink-0">#{idx + 1}</span>
                  <div class="h-8 w-8 rounded-full bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center font-bold text-[10px] text-secondary">
                    {#if art.imageUrl}
                      <img src={art.imageUrl} alt={art.artist} class="h-full w-full object-cover" />
                    {:else}
                      {art.artist.slice(0, 2).toUpperCase()}
                    {/if}
                  </div>
                  <span class="font-bold text-foreground truncate group-hover:text-secondary transition-colors">
                    {art.artist}
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0 ml-2">
                  <span class="text-[10px] text-muted-foreground">{art.totalPlays} plays</span>
                  <Badge variant="secondary">{art.completionRate}% kept</Badge>
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
</GlassCard>
