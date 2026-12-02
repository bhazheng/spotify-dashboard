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
        return '#b8bb26';
      case 'PEAK':
        return '#fabd2f';
      case 'DECAYING':
        return '#fb4934';
      case 'DORMANT_LEGEND':
        return '#d3869b';
      default:
        return '#83a598';
    }
  }

  function statusBadgeVariant(
    status: LifecycleStatus
  ): 'primary' | 'secondary' | 'accent' | 'destructive' | 'outline' {
    switch (status) {
      case 'SURGING':
        return 'secondary';
      case 'PEAK':
        return 'primary';
      case 'DECAYING':
        return 'destructive';
      case 'DORMANT_LEGEND':
        return 'accent';
      default:
        return 'outline';
    }
  }
</script>

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-primary flex items-center gap-2 flex-wrap">
        <Flame class="h-5 w-5 text-primary shrink-0" />
        <span>Obsession Lifecycle &amp; Burnout Predictor</span>
        <Badge variant="primary" class="text-[8px]">Exponential Half-Life Decay</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Half-life decay analysis modeling track hyper-fixation, peak velocity, and burnout curves.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      {#each STAGE_FILTERS as stage (stage.id)}
        <Pill active={filterStage === stage.id} onclick={() => (filterStage = stage.id)}>
          {stage.label}
        </Pill>
      {/each}
    </div>
  </div>

  <div class="p-4 sm:p-6 space-y-6">
    {#if lifecycles.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Flame class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">
          No obsession lifecycles modeled yet.
        </p>
        <p class="text-[10px] font-mono text-muted-foreground/70">
          Requires tracks with at least 10 logged plays to compute decay momentum.
        </p>
      </div>
    {:else if filtered.length === 0}
      <div class="py-10 text-center text-xs font-mono text-muted-foreground">
        No tracks currently in the {filterStage.replace(/_/g, ' ')} phase.
      </div>
    {:else}
      <!-- Interactive SVG Lifecycle Curve for Active Track -->
      {#if activeTrack}
        {@const activeColor = statusColor(activeTrack.status)}
        <div class="p-4 sm:p-5 rounded-xl bg-black/30 border border-white/8 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <TrendingUp class="h-4 w-4 text-primary shrink-0" />
                <span class="font-mono text-sm font-bold text-foreground truncate">
                  {activeTrack.trackName}
                </span>
                <Badge variant={statusBadgeVariant(activeTrack.status)}>
                  {activeTrack.status.replace(/_/g, ' ')}
                </Badge>
              </div>
              <p class="text-[11px] font-mono text-muted-foreground mt-0.5 truncate">
                {activeTrack.artistName} • First: {activeTrack.firstPlayed} • Last: {activeTrack.lastPlayed}
              </p>
            </div>

            <div class="flex items-center gap-3 text-[10px] font-mono text-muted-foreground shrink-0">
              <span class="px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
                Half-Life: <strong class="text-foreground">{activeTrack.halfLifeDays}d</strong>
              </span>
              <span class="px-2.5 py-1 rounded-md bg-white/5 border border-white/10">
                Decay: <strong class="text-primary">{activeTrack.decayRate}%</strong>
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
                  stroke="rgba(235, 219, 178, 0.08)"
                  stroke-dasharray="3 3"
                />
                <text
                  x={PAD_L - 6}
                  y={gy + 3}
                  text-anchor="end"
                  fill="rgba(235, 219, 178, 0.45)"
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
                  fill={isPeak ? '#fabd2f' : activeColor}
                  stroke="#282828"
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
                    fill={isPeak ? '#fabd2f' : 'rgba(235, 219, 178, 0.5)'}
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
              <div class="mt-1 px-3 py-1.5 rounded-lg bg-black/85 border border-white/10 text-[10px] font-mono flex items-center justify-between">
                <span class="text-primary font-bold flex items-center gap-1.5">
                  <Calendar class="h-3 w-3" /> {hovered.month}
                </span>
                <span class="text-foreground">
                  <strong>{hovered.plays}</strong> streams
                  {#if hovered.month === activeTrack.peakMonth}
                    <span class="text-[#fabd2f] ml-1">(Peak Obsession)</span>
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
            class={`p-3.5 rounded-xl border space-y-3 transition-all cursor-pointer ${
              isSelected
                ? 'bg-primary/10 border-primary/50'
                : 'bg-black/25 border-white/5 hover:border-primary/30 hover:bg-white/5'
            }`}
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <h4 class="font-mono text-xs sm:text-sm font-bold text-foreground truncate">
                  {item.trackName}
                </h4>
                <p class="font-mono text-[10px] text-muted-foreground truncate">
                  {item.artistName}
                </p>
              </div>
              <Badge variant={statusBadgeVariant(item.status)}>
                {item.status.replace(/_/g, ' ')}
              </Badge>
            </div>

            <div class="grid grid-cols-3 gap-2 text-center text-[9px] font-mono py-1.5 rounded-lg bg-black/30 border border-white/5">
              <div>
                <span class="text-muted-foreground block text-[8px]">TOTAL</span>
                <strong class="text-foreground">{item.totalPlays} plays</strong>
              </div>
              <div>
                <span class="text-muted-foreground block text-[8px]">PEAK MO</span>
                <strong class="text-foreground">{item.peakMonth}</strong>
              </div>
              <div>
                <span class="text-muted-foreground block text-[8px]">HALF-LIFE</span>
                <strong class="text-foreground inline-flex items-center gap-0.5">
                  <Clock class="h-2.5 w-2.5 text-primary" />
                  {item.halfLifeDays}d
                </strong>
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="flex justify-between text-[9px] font-mono">
                <span class="text-muted-foreground">Decay Momentum</span>
                <span class="text-primary font-bold">{item.decayRate}%</span>
              </div>
              <ProgressBar value={item.decayRate} max={100} heightClass="h-1.5" colorClass="bg-primary" />
            </div>

            {#if onSelectTrack}
              <div class="flex justify-end pt-0.5">
                <button
                  type="button"
                  onclick={(e) => {
                    e.stopPropagation();
                    onSelectTrack?.({ name: item.trackName, artist: item.artistName, uri: item.uri });
                  }}
                  class="text-[9px] font-mono text-primary hover:underline cursor-pointer"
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
