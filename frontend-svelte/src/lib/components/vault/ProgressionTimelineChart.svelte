<script lang="ts">
  import { Activity } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import type { ProgressionPoint } from '$lib/types';

  interface Props {
    points: ProgressionPoint[];
    title?: string;
    subtitle?: string;
    strokeColor?: string;
    gradientId?: string;
    emptyText?: string;
  }

  let {
    points = [],
    title = 'Monthly Progression',
    subtitle = 'Monthly stream frequency curve',
    strokeColor = '#6de09f',
    gradientId = 'diveGrad',
    emptyText = 'No playback timeline recorded yet.'
  }: Props = $props();

  let hoveredIdx = $state<number | null>(null);

  const SVG_W = 580;
  const SVG_H = 180;
  const PAD_L = 38;
  const PAD_R = 14;
  const PAD_T = 16;
  const PAD_B = 28;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  let maxPlays = $derived(Math.max(1, ...points.map((p) => p.plays || 0)));

  let coords = $derived.by(() => {
    const n = points.length;
    return points.map((p, idx) => {
      const x = n <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (n - 1)) * PLOT_W;
      const y = PAD_T + PLOT_H - ((p.plays || 0) / maxPlays) * PLOT_H;
      return { ...p, idx, x, y };
    });
  });

  let linePath = $derived(
    coords.length === 0
      ? ''
      : coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
  );

  let areaPath = $derived.by(() => {
    if (coords.length === 0) return '';
    const first = coords[0];
    const last = coords[coords.length - 1];
    const baseY = (PAD_T + PLOT_H).toFixed(1);
    return `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
  });

  let labelStep = $derived(Math.max(1, Math.ceil(coords.length / 7)));
</script>

<div class="rounded-[20px] bg-[#272c28] border border-[#404942]/40 overflow-hidden">
  <div class="px-4 py-3 border-b border-[#404942]/40 flex flex-wrap items-center justify-between gap-2">
    <div>
      <h4 class="text-sm font-bold tracking-tight text-[#e2e3df] flex items-center gap-2">
        <Activity class="h-4 w-4" style="color: {strokeColor}" />
        <span>{title}</span>
      </h4>
      <p class="text-[11px] text-[#c0c9c0] mt-0.5">{subtitle}</p>
    </div>
    {#if hoveredIdx !== null && coords[hoveredIdx]}
      <span
        class="text-[11px] font-mono tabular-nums font-bold px-3 py-1 rounded-full bg-[#323733] border border-[#404942]/50"
        style="color: {strokeColor}"
      >
        {coords[hoveredIdx].month}: {formatNumber(coords[hoveredIdx].plays)} plays ({coords[hoveredIdx].hours}h)
      </span>
    {/if}
  </div>

  <div class="p-3 sm:p-4 bg-[#1d211e]">
    {#if coords.length === 0}
      <div class="h-36 flex items-center justify-center text-xs text-[#8a938b]">
        {emptyText}
      </div>
    {:else}
      <svg
        viewBox="0 0 {SVG_W} {SVG_H}"
        class="w-full h-[180px] select-none"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stop-color={strokeColor} stop-opacity="0.4" />
            <stop offset="95%" stop-color={strokeColor} stop-opacity="0" />
          </linearGradient>
        </defs>

        {#each [0, 0.5, 1] as ratio (ratio)}
          {@const yPos = PAD_T + PLOT_H - ratio * PLOT_H}
          <line
            x1={PAD_L}
            y1={yPos}
            x2={SVG_W - PAD_R}
            y2={yPos}
            stroke="#404942"
            stroke-opacity="0.45"
            stroke-dasharray="3 3"
          />
          <text
            x={PAD_L - 6}
            y={yPos}
            text-anchor="end"
            dominant-baseline="middle"
            fill="#8a938b"
            font-size="8.5"
            font-family="ui-monospace, monospace"
          >
            {formatNumber(Math.round(maxPlays * ratio))}
          </text>
        {/each}

        <path d={areaPath} fill="url(#{gradientId})" />
        <path d={linePath} fill="none" stroke={strokeColor} stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />

        {#each coords as pt (pt.month)}
          {@const isHovered = hoveredIdx === pt.idx}
          <g
            class="cursor-pointer"
            role="button"
            tabindex="0"
            aria-label="{pt.month}: {pt.plays} plays"
            onmouseenter={() => (hoveredIdx = pt.idx)}
            onmouseleave={() => (hoveredIdx = null)}
            onfocus={() => (hoveredIdx = pt.idx)}
            onblur={() => (hoveredIdx = null)}
          >
            <circle
              cx={pt.x}
              cy={pt.y}
              r={isHovered ? 4.5 : 2.5}
              fill={strokeColor}
              stroke="#191d1a"
              stroke-width="1.2"
            />
            <rect
              x={pt.x - 8}
              y={PAD_T}
              width={16}
              height={PLOT_H}
              fill="transparent"
            />
            {#if pt.idx % labelStep === 0}
              <text
                x={pt.x}
                y={SVG_H - 8}
                text-anchor="middle"
                fill="#8a938b"
                font-size="8.5"
                font-family="ui-monospace, monospace"
              >
                {pt.month}
              </text>
            {/if}
          </g>
        {/each}
      </svg>
    {/if}
  </div>
</div>
