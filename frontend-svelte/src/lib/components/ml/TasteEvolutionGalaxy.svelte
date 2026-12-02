<script lang="ts">
  import { Calendar, Orbit, Sparkles } from 'lucide-svelte';
  import { Badge, GlassCard, Pill } from '$lib/components/ui';
  import type { GalaxyNode, TasteEvolutionResult } from '$lib/types';

  interface Props {
    data: TasteEvolutionResult | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let selectedYear = $state<string>('ALL');
  let hoveredNode = $state<GalaxyNode | null>(null);

  let nodes = $derived(data?.nodes ?? []);
  let yearEras = $derived(data?.yearEras ?? []);

  let activeYear = $derived(
    selectedYear === 'ALL'
      ? yearEras[yearEras.length - 1] ?? ''
      : selectedYear
  );

  let yearNodes = $derived(
    nodes.filter((n) => (activeYear ? n.year === activeYear : true))
  );

  let bounds = $derived.by(() => {
    if (nodes.length === 0) return { minX: -220, minY: -220, width: 440, height: 440, maxR: 180 };
    let maxCoord = 160;
    for (const n of nodes) {
      maxCoord = Math.max(maxCoord, Math.abs(n.x) + n.radius + 32, Math.abs(n.y) + n.radius + 32);
    }
    return {
      minX: -maxCoord,
      minY: -maxCoord,
      width: maxCoord * 2,
      height: maxCoord * 2,
      maxR: maxCoord - 24
    };
  });

  let eraPaths = $derived.by(() => {
    const byYear = new Map<string, GalaxyNode[]>();
    for (const n of nodes) {
      const list = byYear.get(n.year) ?? [];
      list.push(n);
      byYear.set(n.year, list);
    }
    const paths: Array<{ year: string; color: string; d: string }> = [];
    for (const [year, list] of byYear.entries()) {
      if (list.length < 2) continue;
      const d = list.map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x} ${n.y}`).join(' ');
      paths.push({ year, color: list[0].color, d });
    }
    return paths;
  });
</script>

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-secondary flex items-center gap-2 flex-wrap">
        <Orbit class="h-5 w-5 text-secondary shrink-0" />
        <span>Taste Evolution Galaxy</span>
        <Badge variant="primary" class="text-[8px]">Cosine Embeddings</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Interactive multi-year constellation mapping shifts in your core musical universe.
      </p>
    </div>

    {#if data}
      <div class="flex items-center gap-2 font-mono text-[10px] text-muted-foreground self-start sm:self-auto">
        <span class="bg-black/35 px-2.5 py-1 rounded-lg border border-white/5">
          Artists: <strong class="text-foreground">{data.totalArtistsMapped}</strong>
        </span>
        <span class="bg-black/35 px-2.5 py-1 rounded-lg border border-white/5">
          Eras: <strong class="text-foreground">{yearEras.length}</strong>
        </span>
      </div>
    {/if}
  </div>

  <div class="p-4 sm:p-6 space-y-6">
    {#if !data || nodes.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Orbit class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">
          No taste galaxy embeddings available yet.
        </p>
        <p class="text-[10px] font-mono text-muted-foreground/70">
          Ingest streaming history across years to project your artist constellation.
        </p>
      </div>
    {:else}
      <!-- Era Filter Pills -->
      <div class="flex flex-wrap items-center gap-1.5">
        <Pill active={selectedYear === 'ALL'} onclick={() => (selectedYear = 'ALL')}>
          All Eras
        </Pill>
        {#each yearEras as year (year)}
          <Pill active={selectedYear === year} onclick={() => (selectedYear = year)}>
            {year}
          </Pill>
        {/each}
      </div>

      <!-- Interactive SVG Constellation Map -->
      <div class="relative p-3 sm:p-4 rounded-2xl bg-black/35 border border-white/8 overflow-hidden">
        <div class="flex items-center justify-between gap-2 text-[10px] font-mono text-muted-foreground mb-2">
          <span class="flex items-center gap-1.5">
            <Sparkles class="h-3 w-3 text-secondary" />
            <span>Hover or focus stars to inspect era resonance</span>
          </span>
          {#if hoveredNode}
            <span class="text-primary font-bold">
              {hoveredNode.name} ({hoveredNode.year}) • {hoveredNode.plays} plays ({hoveredNode.hours}h)
            </span>
          {/if}
        </div>

        <svg
          viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
          class="w-full h-[300px] sm:h-[360px] select-none"
          role="img"
          aria-label="Taste evolution galaxy interactive SVG constellation"
        >
          <!-- Orbital Reference Rings -->
          {#each [0.35, 0.65, 0.95] as ring (ring)}
            <circle
              cx="0"
              cy="0"
              r={bounds.maxR * ring}
              fill="none"
              stroke="rgba(235, 219, 178, 0.07)"
              stroke-dasharray="4 4"
            />
          {/each}

          <!-- Center Origin Axis Crosshair -->
          <line
            x1={-bounds.maxR}
            y1="0"
            x2={bounds.maxR}
            y2="0"
            stroke="rgba(235, 219, 178, 0.05)"
          />
          <line
            x1="0"
            y1={-bounds.maxR}
            x2="0"
            y2={bounds.maxR}
            stroke="rgba(235, 219, 178, 0.05)"
          />
          <circle cx="0" cy="0" r="5" fill="#fabd2f" fill-opacity="0.55" />

          <!-- Constellation Links per Era -->
          {#each eraPaths as path (path.year)}
            {@const isFocusedEra = selectedYear === 'ALL' || selectedYear === path.year}
            <path
              d={path.d}
              fill="none"
              stroke={path.color}
              stroke-width="1.2"
              stroke-opacity={isFocusedEra ? 0.35 : 0.08}
            />
          {/each}

          <!-- Artist Star Nodes -->
          {#each nodes as node (node.id)}
            {@const isFocused = selectedYear === 'ALL' || selectedYear === node.year}
            {@const isHovered = hoveredNode?.id === node.id}
            <g
              class="cursor-pointer"
              role="button"
              tabindex="0"
              aria-label={`${node.name} in ${node.year}: ${node.plays} plays, ${node.hours} hours`}
              onmouseenter={() => (hoveredNode = node)}
              onmouseleave={() => (hoveredNode = null)}
              onfocus={() => (hoveredNode = node)}
              onblur={() => (hoveredNode = null)}
              onclick={() => onSelectArtist?.(node.name)}
              onkeydown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectArtist?.(node.name);
                }
              }}
            >
              <circle
                cx={node.x}
                cy={node.y}
                r={isHovered ? node.radius + 3 : node.radius}
                fill={node.color}
                fill-opacity={isHovered ? 0.98 : isFocused ? 0.8 : 0.16}
                stroke={isHovered ? '#ebdbb2' : '#282828'}
                stroke-width={isHovered ? 2 : 1.2}
              />
              {#if isFocused && (node.radius >= 8 || isHovered || selectedYear !== 'ALL')}
                <text
                  x={node.x}
                  y={node.y - node.radius - 5}
                  text-anchor="middle"
                  fill={isHovered ? '#fabd2f' : 'rgba(235, 219, 178, 0.82)'}
                  font-size="9.5"
                  font-family="ui-monospace, monospace"
                  font-weight={isHovered ? 'bold' : 'normal'}
                >
                  {node.name.length > 14 ? `${node.name.slice(0, 13)}…` : node.name}
                </text>
              {/if}
            </g>
          {/each}
        </svg>
      </div>

      <!-- Selected Era Core Constellation Cards -->
      {#if activeYear}
        <div class="bg-black/25 border border-white/5 rounded-xl p-4 sm:p-5 space-y-4">
          <div class="flex items-center justify-between gap-2 border-b border-white/5 pb-3">
            <div class="flex items-center gap-2">
              <Calendar class="h-4 w-4 text-secondary" />
              <h4 class="text-sm sm:text-base font-mono font-bold text-foreground">
                Era {activeYear} Core Constellation
              </h4>
            </div>
            <Badge variant="outline">{yearNodes.length} Anchors</Badge>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {#each yearNodes as node (node.id)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(node.name)}
                class="p-3 rounded-lg bg-black/30 border border-white/5 hover:border-secondary/40 hover:bg-white/5 transition-colors flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0"
                    style:background-color={node.color}
                  ></span>
                  <span class="font-mono text-xs font-bold text-foreground truncate">
                    {node.name}
                  </span>
                </div>
                <span class="font-mono text-[10px] text-muted-foreground shrink-0">
                  {node.plays} plays ({node.hours}h)
                </span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    {/if}
  </div>
</GlassCard>
