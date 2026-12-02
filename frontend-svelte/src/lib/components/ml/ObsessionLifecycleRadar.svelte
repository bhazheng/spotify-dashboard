<script lang="ts">
  import { Calendar, Clock, Flame, TrendingUp } from 'lucide-svelte';
  import { Badge, GlassCard, Pill, ProgressBar } from '$lib/components/ui';
  import type { TrackLifecycle } from '$lib/types';

  type LifecycleStatus = TrackLifecycle['status'];

  interface Props {
    data: TrackLifecycle[] | null;
    onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let { data, onSelectTrack }: Props = $props();

  const STAGE_FILTERS: Array<{ id: string; label: string }> = [
    { id: 'ALL', label: 'All Phases' },
    { id: 'SURGING', label: 'Surging (Honeymoon)' },
    { id: 'PEAK', label: 'Peak' },
    { id: 'DECAYING', label: 'Decaying (Burnout)' },
    { id: 'DORMANT_LEGEND', label: 'Dormant Legend' },
    { id: 'EVERGREEN', label: 'Evergreen' }
  ];

  let filterStage = $state<string>('ALL');
  let selectedTrackKey = $state<string | null>(null);
  let hoveredPointIdx = $state<number | null>(null);

  let lifecycles = $derived(data ?? []);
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
  const SVG_H = 190;
  const PAD_L = 36;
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

  function statusColor(status: LifecycleStatus): string {
    switch (status) {
      case 'SURGING':
        return '#6de09f';
      case 'PEAK':
        return '#ffd97d';
      case 'DECAYING':
        return '#ffb4ab';
      case 'DORMANT_LEGEND':
        return '#f2a2e8';
      default:
        return '#b7c4ff';
    }
  }

  function statusBadgeClasses(status: LifecycleStatus): string {
    switch (status) {
      case 'SURGING':
        return 'bg-[#00522f] text-[#8afdb9] border-[#6de09f]/40';
      case 'PEAK':
        return 'bg-[#ffd97d]/20 text-[#ffd97d] border-[#ffd97d]/45';
      case 'DECAYING':
        return 'bg-[#93000a] text-[#ffdad6] border-[#ffb4ab]/40';
      case 'DORMANT_LEGEND':
        return 'bg-[#f2a2e8]/15 text-[#f2a2e8] border-[#f2a2e8]/40';
      default:
        return 'bg-[#354479] text-[#dce1ff] border-[#b7c4ff]/40';
    }
  }
</script>

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <Flame class="h-5 w-5 text-[#ffd97d] shrink-0" />
        <span>Obsession Lifecycle &amp; Burnout Predictor</span>
        <Badge
          variant="outline"
          class="rounded-full bg-[#272c28] text-[#ffd97d] border-[#ffd97d]/35 text-[10px] px-2.5 py-0.5"
        >
          Exponential Half-Life Decay
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Half-life decay analysis modeling track hyper-fixation, peak velocity, and burnout curves.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      {#each STAGE_FILTERS as stage (stage.id)}
        <Pill active={filterStage === stage.id} class="rounded-full" onclick={() => (filterStage = stage.id)}>
          {stage.label}
        </Pill>
      {/each}
    </div>
  </div>

  <div class="p-5 sm:p-6 space-y-6">
    {#if lifecycles.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Flame class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">
          No obsession lifecycles modeled yet.
        </p>
        <p class="text-xs text-[#8a938b]">
          Requires tracks with at least 10 logged plays to compute decay momentum.
        </p>
      </div>
    {:else if filtered.length === 0}
      <div class="py-10 text-center text-xs text-[#8a938b]">
        No tracks currently in the {filterStage.replace(/_/g, ' ')} phase.
      </div>
    {:else}
      <!-- Interactive SVG Lifecycle Curve for Active Track -->
      {#if activeTrack}
        {@const activeColor = statusColor(activeTrack.status)}
        <div class="p-4 sm:p-5 rounded-[24px] bg-[#1d211e] border border-[#404942]/40 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#404942]/40 pb-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <TrendingUp class="h-4 w-4 text-[#6de09f] shrink-0" />
                <span class="text-sm sm:text-base font-bold tracking-tight text-[#e2e3df] truncate">
                  {activeTrack.trackName}
                </span>
                <span
                  class={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase shrink-0 ${statusBadgeClasses(activeTrack.status)}`}
                >
                  {activeTrack.status.replace(/_/g, ' ')}
                </span>
              </div>
              <p class="text-xs text-[#c0c9c0] mt-0.5 truncate">
                {activeTrack.artistName} • First: <span class="font-mono tabular-nums">{activeTrack.firstPlayed}</span> • Last: <span class="font-mono tabular-nums">{activeTrack.lastPlayed}</span>
              </p>
            </div>

            <div class="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#c0c9c0] shrink-0">
              <span class="px-3 py-1 rounded-full bg-[#272c28] border border-[#404942]/40">
                Half-Life: <strong class="text-[#e2e3df]">{activeTrack.halfLifeDays}d</strong>
              </span>
              <span class="px-3 py-1 rounded-full bg-[#272c28] border border-[#404942]/40">
                Decay: <strong class="text-[#6de09f]">{activeTrack.decayRate}%</strong>
              </span>
            </div>
          </div>

          <div class="relative w-full">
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
                  stroke="rgba(192, 201, 192, 0.14)"
                  stroke-dasharray="3 3"
                />
                <text
                  x={PAD_L - 6}
                  y={gy + 3}
                  text-anchor="end"
                  fill="#8a938b"
                  font-size="9"
                  font-family="ui-monospace, monospace"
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
                  stroke-width="2.5"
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
                  r={isHovered ? 6 : isPeak ? 4.5 : 3.2}
                  fill={isPeak ? '#ffd97d' : activeColor}
                  stroke="#111412"
                  stroke-width="1.5"
                  class="cursor-pointer transition-all"
                  role="button"
                  tabindex="0"
                  aria-label={`${pt.month}: ${pt.plays} plays`}
                  onmouseenter={() => (hoveredPointIdx = idx)}
                  onmouseleave={() => (hoveredPointIdx = null)}
                  onfocus={() => (hoveredPointIdx = idx)}
                  onblur={() => (hoveredPointIdx = null)}
                />

                {#if idx === 0 || idx === chartPoints.length - 1 || isPeak || (chartPoints.length <= 8)}
                  <text
                    x={pt.x}
                    y={SVG_H - 10}
                    text-anchor="middle"
                    fill={isPeak ? '#ffd97d' : '#c0c9c0'}
                    font-size="8.5"
                    font-family="ui-monospace, monospace"
                    font-weight={isPeak ? 'bold' : 'normal'}
                  >
                    {pt.month}
                  </text>
                {/if}
              {/each}
            </svg>

            {#if hoveredPointIdx !== null && chartPoints[hoveredPointIdx]}
              {@const hovered = chartPoints[hoveredPointIdx]}
              <div class="mt-1.5 px-3.5 py-2 rounded-[14px] bg-[#272c28] border border-[#404942]/50 text-xs font-mono tabular-nums flex items-center justify-between">
                <span class="text-[#6de09f] font-bold flex items-center gap-1.5">
                  <Calendar class="h-3.5 w-3.5" /> {hovered.month}
                </span>
                <span class="text-[#e2e3df]">
                  <strong>{hovered.plays}</strong> streams
                  {#if hovered.month === activeTrack.peakMonth}
                    <span class="text-[#ffd97d] ml-1">(Peak Obsession)</span>
                  {/if}
                </span>
              </div>
            {/if}
          </div>
        </div>
      {/if}

      <!-- Track Lifecycle Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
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
            class={`p-4 border space-y-3 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] cursor-pointer ${
              isSelected
                ? 'rounded-[24px] bg-[#00522f]/40 border-[#6de09f]/60'
                : 'rounded-[20px] bg-[#1d211e] border-[#404942]/40 hover:border-[#6de09f]/35 hover:bg-[#272c28]'
            }`}
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <h4 class="text-xs sm:text-sm font-bold tracking-tight text-[#e2e3df] truncate">
                  {item.trackName}
                </h4>
                <p class="text-[11px] text-[#c0c9c0] truncate">
                  {item.artistName}
                </p>
              </div>
              <span
                class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase shrink-0 ${statusBadgeClasses(item.status)}`}
              >
                {item.status.replace(/_/g, ' ')}
              </span>
            </div>

            <div class="grid grid-cols-3 gap-2 text-center text-[10px] font-mono tabular-nums py-2 rounded-[14px] bg-[#272c28] border border-[#404942]/35">
              <div>
                <span class="text-[#8a938b] block text-[9px]">TOTAL</span>
                <strong class="text-[#e2e3df]">{item.totalPlays} plays</strong>
              </div>
              <div>
                <span class="text-[#8a938b] block text-[9px]">PEAK MO</span>
                <strong class="text-[#e2e3df]">{item.peakMonth}</strong>
              </div>
              <div>
                <span class="text-[#8a938b] block text-[9px]">HALF-LIFE</span>
                <strong class="text-[#e2e3df] inline-flex items-center gap-0.5">
                  <Clock class="h-2.5 w-2.5 text-[#ffd97d]" />
                  {item.halfLifeDays}d
                </strong>
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="flex justify-between text-[10px] font-mono tabular-nums">
                <span class="text-[#8a938b]">Decay Momentum</span>
                <span class="text-[#6de09f] font-bold">{item.decayRate}%</span>
              </div>
              <ProgressBar
                value={item.decayRate}
                max={100}
                heightClass="h-1.5"
                class="bg-[#323733]"
                colorClass="bg-[#6de09f]"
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
                  class="text-[11px] font-semibold text-[#6de09f] hover:underline cursor-pointer"
                >
                  Inspect Track Dive
                </button>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</GlassCard>
