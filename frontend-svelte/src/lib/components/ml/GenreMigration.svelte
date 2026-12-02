<script lang="ts">
  import { GitMerge, Sparkles } from 'lucide-svelte';
  import { Badge, M3Card, M3Chip, M3Shape, ProgressBar } from '$lib/components/ui';
  import type { EraMigrationNode } from '$lib/types';

  interface Props {
    data: EraMigrationNode[] | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let hoveredArtist = $state<string | null>(null);

  const PALETTE = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ];

  function artistColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return PALETTE[Math.abs(hash) % PALETTE.length];
  }

  let flows = $derived(Array.isArray(data) ? data : []);

  const COL_W = 148;
  const SVG_H = 232;
  const PAD_X = 36;
  const PAD_TOP = 34;
  const ROW_GAP = 38;

  let svgWidth = $derived(Math.max(460, PAD_X * 2 + Math.max(1, flows.length) * COL_W));

  let nodePositions = $derived.by(() => {
    const map = new Map<string, { x: number; y: number; share: number; color: string }>();
    flows.forEach((era, eIdx) => {
      const cx = PAD_X + eIdx * COL_W + COL_W / 2;
      (era.topArtists ?? []).slice(0, 4).forEach((art, aIdx) => {
        const cy = PAD_TOP + 22 + aIdx * ROW_GAP;
        map.set(`${era.year}:::${art.name}`, {
          x: cx,
          y: cy,
          share: art.share,
          color: artistColor(art.name)
        });
      });
    });
    return map;
  });

  let flowLinks = $derived.by(() => {
    const links: Array<{
      id: string;
      artist: string;
      d: string;
      color: string;
      strokeWidth: number;
    }> = [];

    for (let i = 0; i < flows.length - 1; i++) {
      const curr = flows[i];
      const next = flows[i + 1];
      for (const art of (curr.topArtists ?? []).slice(0, 4)) {
        const match = (next.topArtists ?? []).slice(0, 4).find((n) => n.name === art.name);
        if (!match) continue;
        const p1 = nodePositions.get(`${curr.year}:::${art.name}`);
        const p2 = nodePositions.get(`${next.year}:::${match.name}`);
        if (!p1 || !p2) continue;

        const mx = (p1.x + p2.x) / 2;
        const d = `M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}`;
        links.push({
          id: `${curr.year}-${next.year}-${art.name}`,
          artist: art.name,
          d,
          color: p1.color,
          strokeWidth: Math.max(2, Math.min(7, (art.share + match.share) / 14))
        });
      }
    }
    return links;
  });

  let diversityLine = $derived(
    flows.length < 2
      ? ''
      : flows
          .map((era, idx) => {
            const x = PAD_X + idx * COL_W + COL_W / 2;
            const y = SVG_H - 18 - (era.diversityIndex / 100) * 28;
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
  );
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Musical DNA &amp; Era Migration
        </h3>
        <Badge variant="secondary">Era Drift</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Year-to-year drift of your dominant artists and sonic diversity index.
      </p>
    </div>

    {#if flows.length > 0}
      <M3Chip selected variant="filter" size="sm" class="self-start sm:self-auto pointer-events-none">
        <Sparkles class="h-3.5 w-3.5 shrink-0" />
        <span class="tabular-nums">{flows.length} Chronological Eras</span>
      </M3Chip>
    {/if}
  </div>

  {#if flows.length === 0}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="arch" size={56} tone="surface">
        <GitMerge class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">Insufficient era span.</p>
      <p class="type-body-medium text-on-surface-variant max-w-sm">
        Requires multi-year listening history (15+ plays per era) to map migration ribbons.
      </p>
    </M3Card>
  {:else}
    <!-- Interactive SVG Era-to-Era Flow Diagram -->
    <M3Card
      variant="filled"
      radius="xl"
      padding="md"
      class="bg-surface-container-lowest overflow-x-auto custom-scrollbar space-y-3"
    >
      <div class="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
        <span>Hover any artist node to trace cross-era continuity ribbons</span>
        {#if hoveredArtist}
          <span class="text-primary font-semibold">Tracing: {hoveredArtist}</span>
        {/if}
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${SVG_H}`}
        class="w-full min-w-[460px] h-56 select-none"
        role="img"
        aria-label="Era to era artist and soundscape migration flow"
      >
        <!-- Cross-Era Flow Ribbons -->
        {#each flowLinks as link (link.id)}
          {@const highlighted = hoveredArtist === null || hoveredArtist === link.artist}
          <path
            d={link.d}
            fill="none"
            stroke={link.color}
            stroke-width={hoveredArtist === link.artist ? link.strokeWidth + 1.5 : link.strokeWidth}
            stroke-opacity={highlighted ? 0.62 : 0.14}
            stroke-linecap="round"
          />
        {/each}

        <!-- Diversity Trend Footer Line -->
        {#if diversityLine}
          <path
            d={diversityLine}
            fill="none"
            stroke="var(--chart-6)"
            stroke-dasharray="3 3"
            stroke-width="1.6"
            stroke-opacity="0.78"
          />
        {/if}

        <!-- Era Columns & Artist Nodes -->
        {#each flows as era, eIdx (era.year)}
          {@const cx = PAD_X + eIdx * COL_W + COL_W / 2}
          <line
            x1={cx}
            y1={28}
            x2={cx}
            y2={SVG_H - 38}
            stroke="var(--md-sys-color-outline-variant)"
            stroke-opacity="0.4"
            stroke-width="1"
          />
          <rect
            x={cx - 28}
            y={5}
            width={56}
            height={21}
            rx={10.5}
            fill="var(--md-sys-color-primary)"
          />
          <text
            x={cx}
            y={19}
            text-anchor="middle"
            fill="var(--md-sys-color-on-primary)"
            font-size="10"
            font-family="var(--font-sans)"
            font-weight="700"
          >
            {era.year}
          </text>

          {#each (era.topArtists ?? []).slice(0, 4) as art, aIdx (`${era.year}-${art.name}-${aIdx}`)}
            {@const cy = PAD_TOP + 22 + aIdx * ROW_GAP}
            {@const color = artistColor(art.name)}
            {@const isDimmed = hoveredArtist !== null && hoveredArtist !== art.name}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label={`${era.year}: ${art.name} (${art.share}%)`}
              onmouseenter={() => (hoveredArtist = art.name)}
              onmouseleave={() => (hoveredArtist = null)}
              onfocus={() => (hoveredArtist = art.name)}
              onblur={() => (hoveredArtist = null)}
              onclick={() => onSelectArtist?.(art.name)}
              onkeydown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectArtist?.(art.name);
                }
              }}
            >
              <rect
                x={cx - 58}
                y={cy - 13}
                width={116}
                height={26}
                rx={13}
                fill="var(--md-sys-color-surface-container-high)"
                stroke={hoveredArtist === art.name ? color : 'transparent'}
                stroke-width={hoveredArtist === art.name ? 1.8 : 0}
                opacity={isDimmed ? 0.35 : 1}
              />
              <circle cx={cx - 44} cy={cy} r="3.8" fill={color} opacity={isDimmed ? 0.35 : 1} />
              <text
                x={cx - 35}
                y={cy + 3.5}
                fill="var(--md-sys-color-on-surface)"
                font-size="9"
                font-family="var(--font-sans)"
                font-weight="500"
                opacity={isDimmed ? 0.4 : 1}
              >
                {art.name.length > 11 ? `${art.name.slice(0, 10)}…` : art.name}
              </text>
              <text
                x={cx + 50}
                y={cy + 3.5}
                text-anchor="end"
                fill={color}
                font-size="9"
                font-family="var(--font-sans)"
                font-weight="700"
                opacity={isDimmed ? 0.4 : 1}
              >
                {art.share}%
              </text>
            </g>
          {/each}

          <text
            x={cx}
            y={SVG_H - 6}
            text-anchor="middle"
            fill="var(--chart-6)"
            font-size="9"
            font-family="var(--font-sans)"
            font-weight="600"
          >
            Diversity {era.diversityIndex}
          </text>
        {/each}
      </svg>
    </M3Card>

    <!-- Era Breakdown Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {#each flows as flow (flow.year)}
        <M3Card
          variant="filled"
          radius="xl"
          padding="md"
          class="bg-surface-container-high space-y-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <Badge variant="primary" class="tabular-nums">
              Era {flow.year}
            </Badge>
            <span class="type-label-medium text-on-surface-variant truncate">
              {flow.soundDominance}
            </span>
          </div>

          <div class="space-y-2.5">
            {#each flow.topArtists ?? [] as art (`${flow.year}-${art.name}`)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(art.name)}
                class="w-full text-left space-y-1.5 group cursor-pointer"
              >
                <div class="flex justify-between text-xs">
                  <span class="font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                    {art.name}
                  </span>
                  <span class="tabular-nums text-on-surface-variant font-semibold shrink-0 ml-2 text-[11px]">
                    {art.share}% ({art.plays}x)
                  </span>
                </div>
                <ProgressBar
                  value={art.share}
                  max={100}
                  heightClass="h-1.5"
                  class="bg-surface-container-lowest"
                  colorClass="bg-primary"
                />
              </button>
            {/each}
          </div>

          <div class="pt-1 flex justify-between type-label-medium text-on-surface-variant">
            <span>Sonic Diversity</span>
            <span class="tabular-nums text-chart-6 font-bold">{flow.diversityIndex}/100</span>
          </div>
        </M3Card>
      {/each}
    </div>
  {/if}
</M3Card>
