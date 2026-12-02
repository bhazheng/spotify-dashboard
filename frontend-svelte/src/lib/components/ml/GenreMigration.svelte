<script lang="ts">
  import { GitMerge, Sparkles } from 'lucide-svelte';
  import { Badge, GlassCard, ProgressBar } from '$lib/components/ui';
  import type { EraMigrationNode } from '$lib/types';

  interface Props {
    data: EraMigrationNode[] | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let hoveredArtist = $state<string | null>(null);

  const PALETTE = ['#fabd2f', '#8ec07c', '#fe8019', '#d3869b', '#83a598', '#b8bb26'];

  function artistColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return PALETTE[Math.abs(hash) % PALETTE.length];
  }

  let flows = $derived(data ?? []);

  const COL_W = 148;
  const SVG_H = 230;
  const PAD_X = 36;
  const PAD_TOP = 32;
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

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-primary flex items-center gap-2 flex-wrap">
        <GitMerge class="h-5 w-5 text-primary shrink-0" />
        <span>Musical DNA &amp; Genre Migration Flow</span>
        <Badge variant="primary" class="text-[8px]">Era Drift Modeler</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Tectonic era-to-era drift of your dominant soundscapes and sonic diversity index.
      </p>
    </div>

    {#if flows.length > 0}
      <Badge variant="outline" class="text-[10px] self-start sm:self-auto">
        <Sparkles class="h-3 w-3" />
        <span>{flows.length} Chronological Eras</span>
      </Badge>
    {/if}
  </div>

  <div class="p-4 sm:p-6 space-y-6">
    {#if flows.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <GitMerge class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">Insufficient era span.</p>
        <p class="text-[10px] font-mono text-muted-foreground/70 max-w-sm">
          Requires multi-year listening history (15+ plays per era) to map migration ribbons.
        </p>
      </div>
    {:else}
      <!-- Interactive SVG Era-to-Era Flow Diagram -->
      <div class="p-4 rounded-xl bg-black/30 border border-white/8 overflow-x-auto custom-scrollbar">
        <div class="flex items-center justify-between gap-2 mb-2 text-[10px] font-mono text-muted-foreground">
          <span>Hover any artist node to trace cross-era continuity ribbons</span>
          {#if hoveredArtist}
            <span class="text-primary font-bold">Tracing: {hoveredArtist}</span>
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
              stroke-opacity={highlighted ? 0.55 : 0.1}
              stroke-linecap="round"
            />
          {/each}

          <!-- Diversity Trend Footer Line -->
          {#if diversityLine}
            <path
              d={diversityLine}
              fill="none"
              stroke="#8ec07c"
              stroke-dasharray="3 3"
              stroke-width="1.4"
              stroke-opacity="0.65"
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
              stroke="rgba(235, 219, 178, 0.08)"
              stroke-width="1"
            />
            <rect
              x={cx - 26}
              y={6}
              width={52}
              height={18}
              rx={5}
              fill="#fabd2f"
            />
            <text
              x={cx}
              y={18}
              text-anchor="middle"
              fill="#282828"
              font-size="10"
              font-family="ui-monospace, monospace"
              font-weight="bold"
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
                  x={cx - 56}
                  y={cy - 12}
                  width={112}
                  height={24}
                  rx={6}
                  fill="rgba(29, 32, 33, 0.9)"
                  stroke={hoveredArtist === art.name ? color : 'rgba(235, 219, 178, 0.14)'}
                  stroke-width={hoveredArtist === art.name ? 1.8 : 1}
                  opacity={isDimmed ? 0.35 : 1}
                />
                <circle cx={cx - 44} cy={cy} r="3.5" fill={color} opacity={isDimmed ? 0.35 : 1} />
                <text
                  x={cx - 36}
                  y={cy + 3}
                  fill="#ebdbb2"
                  font-size="8.5"
                  font-family="ui-monospace, monospace"
                  opacity={isDimmed ? 0.4 : 1}
                >
                  {art.name.length > 11 ? `${art.name.slice(0, 10)}…` : art.name}
                </text>
                <text
                  x={cx + 49}
                  y={cy + 3}
                  text-anchor="end"
                  fill={color}
                  font-size="8.5"
                  font-family="ui-monospace, monospace"
                  font-weight="bold"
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
              fill="#8ec07c"
              font-size="8.5"
              font-family="ui-monospace, monospace"
            >
              Div: {era.diversityIndex}/100
            </text>
          {/each}
        </svg>
      </div>

      <!-- Era Breakdown Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {#each flows as flow (flow.year)}
          <div class="p-3.5 rounded-xl bg-black/25 border border-white/8 hover:border-primary/30 transition-colors space-y-3">
            <div class="flex items-center justify-between gap-2 border-b border-white/5 pb-2">
              <Badge variant="primary">Era {flow.year}</Badge>
              <span class="font-mono text-[10px] text-muted-foreground truncate">
                {flow.soundDominance}
              </span>
            </div>

            <div class="space-y-2">
              {#each flow.topArtists ?? [] as art (`${flow.year}-${art.name}`)}
                <button
                  type="button"
                  onclick={() => onSelectArtist?.(art.name)}
                  class="w-full text-left space-y-1 group cursor-pointer"
                >
                  <div class="flex justify-between text-[10px] font-mono">
                    <span class="text-foreground truncate group-hover:text-primary transition-colors">
                      {art.name}
                    </span>
                    <span class="text-muted-foreground font-bold shrink-0 ml-2">
                      {art.share}% ({art.plays}x)
                    </span>
                  </div>
                  <ProgressBar
                    value={art.share}
                    max={100}
                    heightClass="h-1"
                    colorClass="bg-primary"
                  />
                </button>
              {/each}
            </div>

            <div class="pt-2 border-t border-white/5 flex justify-between text-[9px] font-mono text-muted-foreground">
              <span>Sonic Diversity</span>
              <span class="text-secondary font-bold">{flow.diversityIndex}/100</span>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</GlassCard>
