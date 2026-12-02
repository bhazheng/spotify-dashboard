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
        slot.skipRate > 40 ? '#ffb4ab' : slot.skipRate > 20 ? '#ffd97d' : '#6de09f';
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

  function riskBadgeClasses(level: string): string {
    if (level === 'HIGH') return 'bg-[#93000a] text-[#ffdad6] border-[#ffb4ab]/40';
    if (level === 'MODERATE') return 'bg-[#ffd97d]/20 text-[#ffd97d] border-[#ffd97d]/45';
    return 'bg-[#00522f] text-[#8afdb9] border-[#6de09f]/40';
  }
</script>

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <FastForward class="h-5 w-5 text-[#ffb599] shrink-0" />
        <span>Deep Skip &amp; Fatigue Classifier</span>
        <Badge
          variant="outline"
          class="rounded-full bg-[#72351c] text-[#ffdbce] border-[#ffb599]/35 text-[10px] px-2.5 py-0.5"
        >
          Supervised Multi-Class
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Classifies listen-through loyalty, skip probability drivers, and time-of-day fatigue curves.
      </p>
    </div>

    {#if data}
      <div class="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[#c0c9c0] flex-wrap">
        <span class="bg-[#272c28] px-3 py-1 rounded-full border border-[#404942]/40">
          Evaluated: <strong class="text-[#e2e3df]">{formatNumber(data.totalAnalyzed)} plays</strong>
        </span>
        <span class="bg-[#272c28] px-3 py-1 rounded-full border border-[#404942]/40">
          Threshold: <strong class="text-[#ffd97d]">{data.personalizedThreshold}%</strong>
        </span>
        <Badge
          variant="secondary"
          class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/35 text-[10px] px-2.5 py-0.5"
        >
          {Math.max(0, 100 - data.overallSkipRate)}% Loyal Completion
        </Badge>
      </div>
    {/if}
  </div>

  <div class="p-5 sm:p-6 space-y-6">
    {#if !data}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <FastForward class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">
          No skip classification telemetry available yet.
        </p>
        <p class="text-xs text-[#8a938b]">
          Ingest streaming logs to profile skip fatigue and artist completion loyalty.
        </p>
      </div>
    {:else}
      <!-- Fatigue Probability Drivers -->
      <div class="space-y-3">
        <h4 class="text-xs font-bold text-[#8a938b] uppercase tracking-wider flex items-center gap-1.5">
          <AlertTriangle class="h-3.5 w-3.5 text-[#ffb599]" />
          <span>Skip Probability Drivers &amp; Fatigue Warnings</span>
        </h4>

        {#if data.fatigueRecommendations.length === 0}
          <div class="p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 text-xs text-[#c0c9c0] flex items-center gap-2.5">
            <ShieldCheck class="h-4 w-4 text-[#6de09f] shrink-0" />
            <span>No artists exceed your <span class="font-mono tabular-nums text-[#e2e3df]">{data.personalizedThreshold}%</span> personalized fatigue threshold.</span>
          </div>
        {:else}
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            {#each data.fatigueRecommendations.slice(0, 3) as rec (rec.artist)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(rec.artist)}
                class="p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 hover:border-[#6de09f]/45 hover:bg-[#272c28] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] space-y-2.5 text-left cursor-pointer"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs sm:text-sm font-bold tracking-tight text-[#e2e3df] truncate">
                    {rec.artist}
                  </span>
                  <span
                    class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase shrink-0 ${riskBadgeClasses(rec.riskLevel)}`}
                  >
                    {rec.riskLevel} FATIGUE
                  </span>
                </div>
                <p class="text-xs text-[#c0c9c0] leading-relaxed">
                  {rec.advice}
                </p>
                <div class="space-y-1.5 pt-1">
                  <div class="flex justify-between text-[10px] font-mono tabular-nums">
                    <span class="text-[#8a938b]">Skip Risk</span>
                    <span class="text-[#ffb4ab] font-bold">{rec.skipRate}%</span>
                  </div>
                  <ProgressBar
                    value={rec.skipRate}
                    max={100}
                    heightClass="h-1.5"
                    class="bg-[#323733]"
                    colorClass={rec.riskLevel === 'HIGH' ? 'bg-[#ffb4ab]' : 'bg-[#ffd97d]'}
                  />
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Circadian Fatigue Curve SVG -->
      <div class="p-4 sm:p-5 rounded-[24px] bg-[#1d211e] border border-[#404942]/40 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span class="text-xs font-bold text-[#8a938b] uppercase tracking-wider flex items-center gap-1.5">
            <Activity class="h-3.5 w-3.5 text-[#6de09f]" />
            <span>Circadian Skip Fatigue Curve</span>
          </span>
          <span class="text-[11px] font-mono tabular-nums text-[#c0c9c0]">
            Dashed threshold: <strong class="text-[#ffd97d]">{data.personalizedThreshold}%</strong>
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
                  stroke="rgba(192, 201, 192, 0.12)"
                />
                <text
                  x={PAD_L - 6}
                  y={gy + 3}
                  text-anchor="end"
                  fill="#8a938b"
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
              stroke="#ffd97d"
              stroke-dasharray="4 4"
              stroke-opacity="0.75"
              stroke-width="1.3"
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
                  rx={8}
                  fill={slot.color}
                  opacity={hoveredSlotIdx === null || hoveredSlotIdx === idx ? 0.9 : 0.45}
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
                  fill="#c0c9c0"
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
                stroke="#e2e3df"
                stroke-opacity="0.7"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              {#each slotGeometry as slot (slot.timeSlot)}
                <circle
                  cx={slot.cx}
                  cy={slot.y}
                  r="3.2"
                  fill="#e2e3df"
                  stroke="#111412"
                  stroke-width="1.2"
                />
              {/each}
            {/if}
          </svg>

          {#if hoveredSlotIdx !== null && slotGeometry[hoveredSlotIdx]}
            {@const hs = slotGeometry[hoveredSlotIdx]}
            <div class="px-3.5 py-2 rounded-[14px] bg-[#272c28] border border-[#404942]/50 text-xs font-mono tabular-nums flex items-center justify-between">
              <span class="text-[#e2e3df] font-bold">{hs.timeSlot}</span>
              <span class="text-[#6de09f] font-bold">{hs.skipRate}% skip rate</span>
            </div>
          {/if}
        {/if}
      </div>

      <!-- Rapid-Skip vs High-Retention Artists -->
      <div class="space-y-4">
        <div class="flex flex-wrap items-center gap-2 border-b border-[#404942]/40 pb-3">
          <Pill active={activeTab === 'skipped'} size="md" class="rounded-full" onclick={() => (activeTab = 'skipped')}>
            Rapid-Skip Artists (<span class="font-mono tabular-nums">{data.topSkippedArtists.length}</span>)
          </Pill>
          <Pill active={activeTab === 'completed'} size="md" class="rounded-full" onclick={() => (activeTab = 'completed')}>
            High-Retention Loyalty (<span class="font-mono tabular-nums">{data.topCompletedArtists.length}</span>)
          </Pill>
        </div>

        {#if activeTab === 'skipped'}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            {#each data.topSkippedArtists as art, idx (`${art.artist}-${idx}`)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(art.artist)}
                class="flex items-center justify-between p-3.5 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 text-xs hover:bg-[#272c28] hover:border-[#ffb4ab]/45 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group cursor-pointer text-left"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <span class="font-mono tabular-nums text-[#8a938b] w-5 text-center shrink-0">#{idx + 1}</span>
                  <div class="h-8 w-8 rounded-full bg-[#111412] border border-[#404942]/40 shrink-0 overflow-hidden flex items-center justify-center font-bold text-[10px] text-[#ffb4ab]">
                    {#if art.imageUrl}
                      <img src={art.imageUrl} alt={art.artist} class="h-full w-full object-cover" />
                    {:else}
                      {art.artist.slice(0, 2).toUpperCase()}
                    {/if}
                  </div>
                  <span class="font-bold tracking-tight text-[#e2e3df] truncate group-hover:text-[#ffb4ab] transition-colors">
                    {art.artist}
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0 ml-2">
                  <span class="text-[11px] font-mono tabular-nums text-[#8a938b]">{art.totalPlays} plays</span>
                  <Badge
                    variant="destructive"
                    class="rounded-full bg-[#93000a] text-[#ffdad6] border-[#ffb4ab]/40 font-mono tabular-nums text-[10px] px-2.5 py-0.5"
                  >
                    {art.skipRate}% skip
                  </Badge>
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
                class="flex items-center justify-between p-3.5 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 text-xs hover:bg-[#272c28] hover:border-[#6de09f]/45 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group cursor-pointer text-left"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <span class="font-mono tabular-nums text-[#8a938b] w-5 text-center shrink-0">#{idx + 1}</span>
                  <div class="h-8 w-8 rounded-full bg-[#111412] border border-[#404942]/40 shrink-0 overflow-hidden flex items-center justify-center font-bold text-[10px] text-[#6de09f]">
                    {#if art.imageUrl}
                      <img src={art.imageUrl} alt={art.artist} class="h-full w-full object-cover" />
                    {:else}
                      {art.artist.slice(0, 2).toUpperCase()}
                    {/if}
                  </div>
                  <span class="font-bold tracking-tight text-[#e2e3df] truncate group-hover:text-[#6de09f] transition-colors">
                    {art.artist}
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0 ml-2">
                  <span class="text-[11px] font-mono tabular-nums text-[#8a938b]">{art.totalPlays} plays</span>
                  <Badge
                    variant="secondary"
                    class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/40 font-mono tabular-nums text-[10px] px-2.5 py-0.5"
                  >
                    {art.completionRate}% kept
                  </Badge>
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
</GlassCard>
