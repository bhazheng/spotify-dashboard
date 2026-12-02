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

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <Orbit class="h-5 w-5 text-[#7ad4f0] shrink-0" />
        <span>Taste Evolution Galaxy</span>
        <Badge
          variant="outline"
          class="rounded-full bg-[#354479] text-[#dce1ff] border-[#b7c4ff]/35 text-[10px] px-2.5 py-0.5"
        >
          Cosine Embeddings
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Interactive multi-year constellation mapping shifts in your core musical universe.
      </p>
    </div>

    {#if data}
      <div class="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[#c0c9c0] self-start sm:self-auto">
        <span class="bg-[#272c28] px-3 py-1 rounded-full border border-[#404942]/40">
          Artists: <strong class="text-[#e2e3df]">{data.totalArtistsMapped}</strong>
        </span>
        <span class="bg-[#272c28] px-3 py-1 rounded-full border border-[#404942]/40">
          Eras: <strong class="text-[#e2e3df]">{yearEras.length}</strong>
        </span>
      </div>
    {/if}
  </div>

  <div class="p-5 sm:p-6 space-y-6">
    {#if !data || nodes.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Orbit class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">
          No taste galaxy embeddings available yet.
        </p>
        <p class="text-xs text-[#8a938b]">
          Ingest streaming history across years to project your artist constellation.
        </p>
      </div>
    {:else}
      <!-- Era Filter Pills -->
      <div class="flex flex-wrap items-center gap-1.5">
        <Pill active={selectedYear === 'ALL'} class="rounded-full" onclick={() => (selectedYear = 'ALL')}>
          All Eras
        </Pill>
        {#each yearEras as year (year)}
          <Pill active={selectedYear === year} class="rounded-full font-mono tabular-nums" onclick={() => (selectedYear = year)}>
            {year}
          </Pill>
        {/each}
      </div>

      <!-- Interactive SVG Constellation Map -->
      <div class="relative p-4 sm:p-5 rounded-[24px] bg-[#111412] border border-[#404942]/40 overflow-hidden">
        <div class="flex items-center justify-between gap-2 text-xs text-[#c0c9c0] mb-2">
          <span class="flex items-center gap-1.5">
            <Sparkles class="h-3.5 w-3.5 text-[#7ad4f0]" />
            <span>Hover or focus stars to inspect era resonance</span>
          </span>
          {#if hoveredNode}
            <span class="font-mono tabular-nums text-[#6de09f] font-bold">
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
              stroke="rgba(192, 201, 192, 0.1)"
              stroke-dasharray="4 4"
            />
          {/each}

          <!-- Center Origin Axis Crosshair -->
          <line
            x1={-bounds.maxR}
            y1="0"
            x2={bounds.maxR}
            y2="0"
            stroke="rgba(192, 201, 192, 0.08)"
          />
          <line
            x1="0"
            y1={-bounds.maxR}
            x2="0"
            y2={bounds.maxR}
            stroke="rgba(192, 201, 192, 0.08)"
          />
          <circle cx="0" cy="0" r="5" fill="#6de09f" fill-opacity="0.65" />

          <!-- Constellation Links per Era -->
          {#each eraPaths as path (path.year)}
            {@const isFocusedEra = selectedYear === 'ALL' || selectedYear === path.year}
            <path
              d={path.d}
              fill="none"
              stroke={path.color}
              stroke-width="1.3"
              stroke-opacity={isFocusedEra ? 0.38 : 0.08}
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
                fill-opacity={isHovered ? 0.98 : isFocused ? 0.85 : 0.18}
                stroke={isHovered ? '#e2e3df' : '#111412'}
                stroke-width={isHovered ? 2 : 1.2}
              />
              {#if isFocused && (node.radius >= 8 || isHovered || selectedYear !== 'ALL')}
                <text
                  x={node.x}
                  y={node.y - node.radius - 5}
                  text-anchor="middle"
                  fill={isHovered ? '#6de09f' : '#e2e3df'}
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
        <div class="bg-[#1d211e] border border-[#404942]/40 rounded-[24px] p-4 sm:p-5 space-y-4">
          <div class="flex items-center justify-between gap-2 border-b border-[#404942]/40 pb-3">
            <div class="flex items-center gap-2">
              <Calendar class="h-4 w-4 text-[#7ad4f0]" />
              <h4 class="text-sm sm:text-base font-bold tracking-tight text-[#e2e3df]">
                Era <span class="font-mono tabular-nums">{activeYear}</span> Core Constellation
              </h4>
            </div>
            <Badge
              variant="outline"
              class="rounded-full bg-[#272c28] text-[#7ad4f0] border-[#404942]/50 font-mono tabular-nums text-[10px] px-2.5 py-0.5"
            >
              {yearNodes.length} Anchors
            </Badge>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {#each yearNodes as node (node.id)}
              <button
                type="button"
                onclick={() => onSelectArtist?.(node.name)}
                class="p-3.5 rounded-[18px] bg-[#272c28]/80 border border-[#404942]/40 hover:border-[#7ad4f0]/50 hover:bg-[#272c28] transition-colors flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0"
                    style:background-color={node.color}
                  ></span>
                  <span class="text-xs font-bold tracking-tight text-[#e2e3df] truncate">
                    {node.name}
                  </span>
                </div>
                <span class="font-mono tabular-nums text-[11px] text-[#c0c9c0] shrink-0">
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
