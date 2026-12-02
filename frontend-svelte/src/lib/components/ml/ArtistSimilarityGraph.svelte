<script lang="ts">
  import { Network, Sparkles, Users } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    Badge,
    M3Card,
    M3Chip,
    M3ListGroup,
    M3ListItem,
    M3Shape
  } from '$lib/components/ui';
  import type { ArtistSimilarityResult, SimilarityNode } from '$lib/types';

  interface Props {
    data: ArtistSimilarityResult | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  const COMMUNITY_COLORS = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ] as const;

  let selectedCommunity = $state<number | null>(null);
  let activeArtistId = $state<string | null>(null);

  let nodes = $derived(data?.nodes ?? []);
  let edges = $derived(data?.edges ?? []);
  let communities = $derived(data?.communities ?? []);

  function clusterColor(clusterId: number): string {
    return COMMUNITY_COLORS[clusterId % COMMUNITY_COLORS.length];
  }

  interface PositionedNode extends SimilarityNode {
    x: number;
    y: number;
    r: number;
    labelX: number;
    labelY: number;
    anchor: 'start' | 'middle' | 'end';
  }

  // Group nodes by community around a clean orbital ring so edges stay readable & labels never collide
  let positionedNodes = $derived.by<PositionedNode[]>(() => {
    if (nodes.length === 0) return [];
    const ordered = [...nodes].sort(
      (a, b) => a.clusterId - b.clusterId || b.plays - a.plays
    );
    const maxPlays = Math.max(1, ...ordered.map((n) => n.plays));
    const total = ordered.length;
    const RING_R = 178;

    return ordered.map((node, idx) => {
      const angle = -Math.PI / 2 + (idx / total) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const r = Math.round(7 + Math.sqrt(node.plays / maxPlays) * 9);
      const x = Number((cosA * RING_R).toFixed(1));
      const y = Number((sinA * RING_R).toFixed(1));
      const labelDist = RING_R + r + 11;
      const labelX = Number((cosA * labelDist).toFixed(1));
      const labelY = Number((sinA * labelDist + (sinA > 0.6 ? 4 : sinA < -0.6 ? -1 : 3)).toFixed(1));
      const anchor: 'start' | 'middle' | 'end' =
        cosA > 0.22 ? 'start' : cosA < -0.22 ? 'end' : 'middle';
      return { ...node, x, y, r, labelX, labelY, anchor };
    });
  });

  let nodeMap = $derived(new Map(positionedNodes.map((n) => [n.id, n])));

  let highlightedNeighbors = $derived.by(() => {
    const set = new Set<string>();
    if (!activeArtistId) return set;
    set.add(activeArtistId);
    for (const e of edges) {
      if (e.source === activeArtistId) set.add(e.target);
      if (e.target === activeArtistId) set.add(e.source);
    }
    return set;
  });

  let focusedNode = $derived(activeArtistId ? nodeMap.get(activeArtistId) ?? null : null);

  let focusedEdges = $derived.by(() => {
    if (!activeArtistId) return edges.slice(0, 8);
    return edges
      .filter((e) => e.source === activeArtistId || e.target === activeArtistId)
      .sort((a, b) => b.similarity - a.similarity);
  });
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Artist Similarity Graph
        </h3>
        <Badge variant="secondary">PPMI + Cosine</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Session co-occurrence network linking artists you naturally pair together across listening rituals.
      </p>
    </div>

    {#if data}
      <div class="flex flex-wrap items-center gap-2 tabular-nums text-xs text-on-surface-variant">
        <span class="bg-surface-container-high px-3 py-1.5 rounded-full">
          Sessions: <strong class="text-on-surface">{formatNumber(data.totalSessionsAnalyzed)}</strong>
        </span>
        <span class="bg-surface-container-high px-3 py-1.5 rounded-full">
          Edges: <strong class="text-on-surface">{edges.length}</strong>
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
        <Network class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">
        Not enough multi-artist sessions to build a similarity graph yet.
      </p>
      <p class="type-body-medium text-on-surface-variant">
        Log sessions containing multiple artists within 30-minute windows to unlock PPMI connections.
      </p>
    </M3Card>
  {:else}
    <!-- Community Filter Chips -->
    <div class="flex flex-wrap items-center gap-2">
      <M3Chip
        selected={selectedCommunity === null}
        showCheck
        variant="filter"
        size="sm"
        onclick={() => {
          selectedCommunity = null;
          activeArtistId = null;
        }}
      >
        All Orbits ({nodes.length})
      </M3Chip>
      {#each communities as comm (comm.id)}
        <M3Chip
          selected={selectedCommunity === comm.id}
          showCheck
          variant="filter"
          size="sm"
          onclick={() => {
            selectedCommunity = selectedCommunity === comm.id ? null : comm.id;
            activeArtistId = null;
          }}
        >
          <span
            class="h-2 w-2 rounded-full shrink-0"
            style:background-color={clusterColor(comm.id)}
            aria-hidden="true"
          ></span>
          <span>{comm.label}</span>
        </M3Chip>
      {/each}
    </div>

    <!-- Interactive Chord / Orbital Similarity Graph -->
    <M3Card
      variant="filled"
      radius="xl"
      padding="md"
      class="bg-surface-container-lowest overflow-hidden space-y-2"
    >
      <div class="flex items-center justify-between gap-2 text-xs text-on-surface-variant flex-wrap">
        <span class="flex items-center gap-1.5">
          <Sparkles class="h-3.5 w-3.5 text-primary" />
          <span>Hover or click any artist node to isolate its PPMI neighborhood</span>
        </span>
        {#if focusedNode}
          <span class="tabular-nums text-primary font-semibold">
            {focusedNode.name} • {formatNumber(focusedNode.plays)} plays ({focusedNode.hours}h)
            {#if focusedNode.topNeighbor}
              • Closest: {focusedNode.topNeighbor} ({Math.round(focusedNode.topScore * 100)}%)
            {/if}
          </span>
        {/if}
      </div>

      <svg
        viewBox="-380 -255 760 510"
        class="w-full h-[380px] sm:h-[430px] select-none"
        role="img"
        aria-label="Artist PPMI cosine similarity network"
      >
        <!-- Subtle Orbital Reference Ring -->
        <circle
          cx="0"
          cy="0"
          r="178"
          fill="none"
          stroke="var(--md-sys-color-outline-variant)"
          stroke-opacity="0.24"
          stroke-dasharray="4 4"
        />

        <!-- Curved Quadratic Similarity Chords -->
        {#each edges as edge (`${edge.source}:::${edge.target}`)}
          {@const a = nodeMap.get(edge.source)}
          {@const b = nodeMap.get(edge.target)}
          {#if a && b}
            {@const inCommunity =
              selectedCommunity === null ||
              a.clusterId === selectedCommunity ||
              b.clusterId === selectedCommunity}
            {@const isDirectlyLinked =
              activeArtistId !== null &&
              (edge.source === activeArtistId || edge.target === activeArtistId)}
            {@const opacity = activeArtistId
              ? isDirectlyLinked
                ? 0.85
                : 0.06
              : inCommunity
                ? Math.min(0.62, 0.16 + edge.similarity * 0.55)
                : 0.06}
            {@const strokeColor =
              a.clusterId === b.clusterId
                ? clusterColor(a.clusterId)
                : 'var(--md-sys-color-outline)'}
            <path
              d={`M ${a.x} ${a.y} Q 0 0 ${b.x} ${b.y}`}
              fill="none"
              stroke={isDirectlyLinked ? 'var(--md-sys-color-primary)' : strokeColor}
              stroke-width={isDirectlyLinked ? 1.8 + edge.similarity * 2.4 : 0.9 + edge.similarity * 1.8}
              stroke-opacity={opacity}
              stroke-linecap="round"
            />
          {/if}
        {/each}

        <!-- Artist Nodes -->
        {#each positionedNodes as node (node.id)}
          {@const inCommunity =
            selectedCommunity === null || node.clusterId === selectedCommunity}
          {@const isSelected = activeArtistId === node.id}
          {@const isNeighbor = activeArtistId !== null && highlightedNeighbors.has(node.id)}
          {@const isEmphasized = activeArtistId ? isNeighbor : inCommunity}
          {@const color = clusterColor(node.clusterId)}
          <g
            class="cursor-pointer"
            role="button"
            tabindex="0"
            aria-label={`${node.name}: ${node.plays} plays, ${node.degree} strong connections`}
            onmouseenter={() => (activeArtistId = node.id)}
            onmouseleave={() => (activeArtistId = null)}
            onfocus={() => (activeArtistId = node.id)}
            onblur={() => (activeArtistId = null)}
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
              r={isSelected ? node.r + 3.5 : node.r}
              fill={color}
              fill-opacity={isEmphasized ? 0.95 : 0.18}
              stroke={isSelected ? 'var(--md-sys-color-on-surface)' : 'var(--md-sys-color-surface-container-lowest)'}
              stroke-width={isSelected ? 2.2 : 1.5}
            />
            <text
              x={node.labelX}
              y={node.labelY}
              text-anchor={node.anchor}
              fill={isSelected ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface)'}
              fill-opacity={isEmphasized ? 0.95 : 0.28}
              font-size={isSelected ? '11' : '9.5'}
              font-family="var(--font-sans)"
              font-weight={isSelected ? '700' : '500'}
            >
              {node.name.length > 18 ? `${node.name.slice(0, 17)}…` : node.name}
            </text>
          </g>
        {/each}
      </svg>
    </M3Card>

    <!-- Discovered Communities & Top Pairwise Connections -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <M3Card variant="filled" radius="xl" padding="md" class="bg-surface-container-high space-y-3.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Users class="h-4 w-4 text-primary" />
            <h4 class="type-title-medium text-on-surface">Discovered Listening Orbits</h4>
          </div>
          <Badge variant="muted" class="tabular-nums">{communities.length} Clusters</Badge>
        </div>

        <div class="space-y-2.5">
          {#each communities as comm (comm.id)}
            <div class="rounded-[18px] bg-surface-container p-3.5 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="flex items-center gap-2 font-semibold text-sm text-on-surface">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0"
                    style:background-color={clusterColor(comm.id)}
                  ></span>
                  <span>{comm.label}</span>
                </span>
                <span class="text-[11px] tabular-nums text-on-surface-variant">
                  {comm.cohesionScore}% cohesion
                </span>
              </div>
              <div class="flex flex-wrap gap-1.5">
                {#each comm.artists as art (art)}
                  <button
                    type="button"
                    onclick={() => onSelectArtist?.(art)}
                    class="text-[11px] px-2.5 py-1 rounded-full bg-surface-container-high hover:bg-primary-container hover:text-on-primary-container text-on-surface-variant transition-colors cursor-pointer"
                  >
                    {art}
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </M3Card>

      <M3Card variant="filled" radius="xl" padding="md" class="bg-surface-container-high space-y-3.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Network class="h-4 w-4 text-secondary" />
            <h4 class="type-title-medium text-on-surface">
              {activeArtistId ? `${activeArtistId} Strongest Pairings` : 'Strongest Session Pairings'}
            </h4>
          </div>
          <Badge variant="secondary" class="tabular-nums">PPMI</Badge>
        </div>

        <M3ListGroup gap="tight">
          {#each focusedEdges.slice(0, 6) as edge (`list-${edge.source}-${edge.target}`)}
            <M3ListItem
              onclick={() => onSelectArtist?.(edge.source === activeArtistId ? edge.target : edge.source)}
              class="bg-surface-container hover:bg-surface-container-highest/80 py-2.5"
            >
              <div class="min-w-0">
                <p class="type-title-medium text-xs sm:text-sm text-on-surface truncate">
                  {edge.source} <span class="text-outline">↔</span> {edge.target}
                </p>
                <p class="text-[11px] tabular-nums text-on-surface-variant">
                  {edge.coOccurrences} shared sessions • PPMI {edge.ppmi}
                </p>
              </div>
              {#snippet trailing()}
                <Badge variant="primary" class="tabular-nums text-[11px]">
                  {Math.round(edge.similarity * 100)}%
                </Badge>
              {/snippet}
            </M3ListItem>
          {/each}
        </M3ListGroup>
      </M3Card>
    </div>
  {/if}
</M3Card>
