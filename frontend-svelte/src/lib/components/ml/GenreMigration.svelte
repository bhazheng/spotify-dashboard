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

  const PALETTE = ['#ffd97d', '#7ad4f0', '#ffb599', '#f2a2e8', '#b7c4ff', '#6de09f'];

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

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <GitMerge class="h-5 w-5 text-[#7ad4f0] shrink-0" />
        <span>Musical DNA &amp; Genre Migration Flow</span>
        <Badge
          variant="outline"
          class="rounded-full bg-[#354479] text-[#dce1ff] border-[#b7c4ff]/35 text-[10px] px-2.5 py-0.5"
        >
          Era Drift Modeler
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Tectonic era-to-era drift of your dominant soundscapes and sonic diversity index.
      </p>
    </div>

    {#if flows.length > 0}
      <Badge
        variant="outline"
        class="rounded-full bg-[#272c28] text-[#7ad4f0] border-[#404942]/50 text-xs px-3 py-1 font-mono tabular-nums self-start sm:self-auto"
      >
        <Sparkles class="h-3 w-3" />
        <span>{flows.length} Chronological Eras</span>
      </Badge>
    {/if}
  </div>

  <div class="p-5 sm:p-6 space-y-6">
    {#if flows.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <GitMerge class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">Insufficient era span.</p>
        <p class="text-xs text-[#8a938b] max-w-sm">
          Requires multi-year listening history (15+ plays per era) to map migration ribbons.
        </p>
      </div>
    {:else}
      <!-- Interactive SVG Era-to-Era Flow Diagram -->
      <div class="p-4 sm:p-5 rounded-[24px] bg-[#1d211e] border border-[#404942]/40 overflow-x-auto custom-scrollbar">
        <div class="flex items-center justify-between gap-2 mb-2 text-xs text-[#c0c9c0]">
          <span>Hover any artist node to trace cross-era continuity ribbons</span>
          {#if hoveredArtist}
            <span class="text-[#6de09f] font-bold">Tracing: {hoveredArtist}</span>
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
              stroke-opacity={highlighted ? 0.58 : 0.12}
              stroke-linecap="round"
            />
          {/each}

          <!-- Diversity Trend Footer Line -->
          {#if diversityLine}
            <path
              d={diversityLine}
              fill="none"
              stroke="#7ad4f0"
              stroke-dasharray="3 3"
              stroke-width="1.5"
              stroke-opacity="0.7"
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
              stroke="rgba(192, 201, 192, 0.14)"
              stroke-width="1"
            />
            <rect
              x={cx - 28}
              y={5}
              width={56}
              height={20}
              rx={10}
              fill="#6de09f"
            />
            <text
              x={cx}
              y={18.5}
              text-anchor="middle"
              fill="#00391f"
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
                  rx={10}
                  fill="#272c28"
                  stroke={hoveredArtist === art.name ? color : 'rgba(64, 73, 66, 0.65)'}
                  stroke-width={hoveredArtist === art.name ? 1.8 : 1}
                  opacity={isDimmed ? 0.35 : 1}
                />
                <circle cx={cx - 44} cy={cy} r="3.5" fill={color} opacity={isDimmed ? 0.35 : 1} />
                <text
                  x={cx - 36}
                  y={cy + 3}
                  fill="#e2e3df"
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
              fill="#7ad4f0"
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
          <div class="p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 hover:border-[#6de09f]/40 transition-colors space-y-3">
            <div class="flex items-center justify-between gap-2 border-b border-[#404942]/40 pb-2.5">
              <Badge
                variant="primary"
                class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/35 font-mono tabular-nums text-[10px] px-2.5 py-0.5"
              >
                Era {flow.year}
              </Badge>
              <span class="text-[11px] text-[#c0c9c0] truncate">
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
                  <div class="flex justify-between text-xs">
                    <span class="font-semibold text-[#e2e3df] truncate group-hover:text-[#6de09f] transition-colors">
                      {art.name}
                    </span>
                    <span class="font-mono tabular-nums text-[#8a938b] font-bold shrink-0 ml-2 text-[11px]">
                      {art.share}% ({art.plays}x)
                    </span>
                  </div>
                  <ProgressBar
                    value={art.share}
                    max={100}
                    heightClass="h-1.5"
                    class="bg-[#323733]"
                    colorClass="bg-[#6de09f]"
                  />
                </button>
              {/each}
            </div>

            <div class="pt-2 border-t border-[#404942]/40 flex justify-between text-[11px] text-[#8a938b]">
              <span>Sonic Diversity</span>
              <span class="font-mono tabular-nums text-[#7ad4f0] font-bold">{flow.diversityIndex}/100</span>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</GlassCard>
