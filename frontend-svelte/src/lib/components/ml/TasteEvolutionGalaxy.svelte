<script lang="ts">
  import { Calendar, Orbit, Sparkles } from 'lucide-svelte';
  import {
    Badge,
    M3Card,
    M3Chip,
    M3ListGroup,
    M3ListItem,
    M3Shape
  } from '$lib/components/ui';
  import type { GalaxyNode, TasteEvolutionResult } from '$lib/types';

  interface Props {
    data: TasteEvolutionResult | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let selectedYear = $state<string>('ALL');
  let hoveredNode = $state<GalaxyNode | null>(null);

  const CHART_COLORS = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ] as const;

  let nodes = $derived(data?.nodes ?? []);
  let yearEras = $derived(data?.yearEras ?? []);

  function yearColor(year: string): string {
    const idx = yearEras.indexOf(year);
    if (idx >= 0) return CHART_COLORS[idx % CHART_COLORS.length];
    let hash = 0;
    for (let i = 0; i < year.length; i++) {
      hash = year.charCodeAt(i) + ((hash << 5) - hash);
    }
    return CHART_COLORS[Math.abs(hash) % CHART_COLORS.length];
  }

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
      paths.push({ year, color: yearColor(year), d });
    }
    return paths;
  });
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Taste Evolution Galaxy
        </h3>
        <Badge variant="secondary">Artist Constellation</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Interactive multi-year star map tracing shifts across your core musical universe.
      </p>
    </div>

    {#if data}
      <div class="flex items-center gap-2 tabular-nums text-xs text-on-surface-variant self-start sm:self-auto">
        <span class="bg-surface-container-high px-3 py-1.5 rounded-full">
          Artists: <strong class="text-on-surface">{data.totalArtistsMapped}</strong>
        </span>
        <span class="bg-surface-container-high px-3 py-1.5 rounded-full">
          Eras: <strong class="text-on-surface">{yearEras.length}</strong>
        </span>
      </div>
    {/if}
  </div>

  {#if !data || nodes.length === 0}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="pill" size={56} tone="surface">
        <Orbit class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">
        No taste galaxy coordinates available yet.
      </p>
      <p class="type-body-medium text-on-surface-variant">
        Ingest streaming history across years to project your artist constellation.
      </p>
    </M3Card>
  {:else}
    <!-- Era Filter Chips -->
    <div class="flex flex-wrap items-center gap-2">
      <M3Chip
        selected={selectedYear === 'ALL'}
        showCheck
        variant="filter"
        size="sm"
        onclick={() => (selectedYear = 'ALL')}
      >
        All Eras
      </M3Chip>
      {#each yearEras as year (year)}
        <M3Chip
          selected={selectedYear === year}
          showCheck
          variant="filter"
          size="sm"
          onclick={() => (selectedYear = year)}
        >
          <span
            class="h-2 w-2 rounded-full shrink-0"
            style:background-color={yearColor(year)}
            aria-hidden="true"
          ></span>
          <span class="tabular-nums">{year}</span>
        </M3Chip>
      {/each}
    </div>

    <!-- Interactive SVG Constellation Map -->
    <M3Card
      variant="filled"
      radius="xl"
      padding="md"
      class="bg-surface-container-lowest overflow-hidden space-y-2"
    >
      <div class="flex items-center justify-between gap-2 text-xs text-on-surface-variant flex-wrap">
        <span class="flex items-center gap-1.5">
          <Sparkles class="h-3.5 w-3.5 text-chart-6" />
          <span>Hover or focus stars to inspect era resonance</span>
        </span>
        {#if hoveredNode}
          <span class="tabular-nums text-primary font-semibold">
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
            stroke="var(--md-sys-color-outline-variant)"
            stroke-opacity="0.35"
            stroke-dasharray="4 4"
          />
        {/each}

        <!-- Center Origin Axis Crosshair -->
        <line
          x1={-bounds.maxR}
          y1="0"
          x2={bounds.maxR}
          y2="0"
          stroke="var(--md-sys-color-outline-variant)"
          stroke-opacity="0.25"
        />
        <line
          x1="0"
          y1={-bounds.maxR}
          x2="0"
          y2={bounds.maxR}
          stroke="var(--md-sys-color-outline-variant)"
          stroke-opacity="0.25"
        />
        <circle cx="0" cy="0" r="5" fill="var(--md-sys-color-primary)" fill-opacity="0.7" />

        <!-- Constellation Links per Era -->
        {#each eraPaths as path (path.year)}
          {@const isFocusedEra = selectedYear === 'ALL' || selectedYear === path.year}
          <path
            d={path.d}
            fill="none"
            stroke={path.color}
            stroke-width="1.4"
            stroke-opacity={isFocusedEra ? 0.44 : 0.08}
          />
        {/each}

        <!-- Artist Star Nodes -->
        {#each nodes as node (node.id)}
          {@const isFocused = selectedYear === 'ALL' || selectedYear === node.year}
          {@const isHovered = hoveredNode?.id === node.id}
          {@const nodeColor = yearColor(node.year)}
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
              fill={nodeColor}
              fill-opacity={isHovered ? 0.98 : isFocused ? 0.88 : 0.18}
              stroke={isHovered ? 'var(--md-sys-color-on-surface)' : 'var(--md-sys-color-surface-container-lowest)'}
              stroke-width={isHovered ? 2 : 1.4}
            />
            {#if isFocused && (node.radius >= 8 || isHovered || selectedYear !== 'ALL')}
              <text
                x={node.x}
                y={node.y - node.radius - 5}
                text-anchor="middle"
                fill={isHovered ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface)'}
                font-size="9.5"
                font-family="var(--font-sans)"
                font-weight={isHovered ? '700' : '500'}
              >
                {node.name.length > 14 ? `${node.name.slice(0, 13)}…` : node.name}
              </text>
            {/if}
          </g>
        {/each}
      </svg>
    </M3Card>

    <!-- Selected Era Core Constellation List -->
    {#if activeYear}
      <M3Card
        variant="filled"
        radius="xl"
        padding="md"
        class="bg-surface-container-high space-y-4"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <Calendar class="h-4 w-4 text-primary" />
            <h4 class="type-title-large text-on-surface">
              Era <span class="tabular-nums">{activeYear}</span> Core Constellation
            </h4>
          </div>
          <Badge variant="secondary" class="tabular-nums">
            {yearNodes.length} Anchors
          </Badge>
        </div>

        <M3ListGroup gap="tight">
          {#each yearNodes as node (node.id)}
            <M3ListItem
              onclick={() => onSelectArtist?.(node.name)}
              class="bg-surface-container hover:bg-surface-container-highest/80 py-3"
            >
              {#snippet leading()}
                <span
                  class="w-3 h-3 rounded-full shrink-0"
                  style:background-color={yearColor(node.year)}
                  aria-hidden="true"
                ></span>
              {/snippet}

              <p class="type-title-medium text-sm text-on-surface truncate">
                {node.name}
              </p>

              {#snippet trailing()}
                <span class="type-label-medium tabular-nums text-on-surface-variant">
                  {node.plays} plays ({node.hours}h)
                </span>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </M3Card>
    {/if}
  {/if}
</M3Card>
