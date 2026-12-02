<script lang="ts">
  import { Clock, Laptop, Layers, Moon, Music2, Sun } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { cn } from '$lib/utils/cn';
  import {
    Badge,
    M3Card,
    M3Chip,
    M3ListGroup,
    M3ListItem,
    M3Shape,
    ProgressBar,
    type M3ShapeKind
  } from '$lib/components/ui';
  import type { ClusteringResult, ContextCluster } from '$lib/types';

  interface Props {
    data: ClusteringResult | null;
    onSelectArtist?: (artistName: string) => void;
  }

  let { data, onSelectArtist }: Props = $props();

  let selectedClusterId = $state<number | null>(null);
  let hoveredHour = $state<number | null>(null);

  let clusters = $derived(data?.clusters ?? []);
  let activeCluster = $derived<ContextCluster | null>(
    clusters.find((c) => c.id === selectedClusterId) ?? clusters[0] ?? null
  );

  let hourly = $derived(data?.hourlyDistribution ?? []);
  let maxHourly = $derived(Math.max(1, ...hourly.map((h) => h.count)));

  type ClusterCardVariant = 'tonal-primary' | 'tonal-secondary' | 'tonal-tertiary' | 'elevated';

  const TILE_VARIANTS: ClusterCardVariant[] = [
    'tonal-primary',
    'tonal-secondary',
    'tonal-tertiary',
    'elevated'
  ];

  function clusterShape(icon: string, idx: number): M3ShapeKind {
    switch (icon) {
      case 'Moon':
        return 'cookie9';
      case 'Sun':
        return 'sunny';
      case 'Laptop':
        return 'squircle';
      default: {
        const fallbacks: M3ShapeKind[] = ['softBurst', 'clover4', 'flower', 'cookie7'];
        return fallbacks[idx % fallbacks.length];
      }
    }
  }

  function tileShapeTone(variant: ClusterCardVariant): 'primary' | 'secondary' | 'tertiary' | 'surface' {
    switch (variant) {
      case 'tonal-primary':
        return 'primary';
      case 'tonal-secondary':
        return 'secondary';
      case 'tonal-tertiary':
        return 'tertiary';
      default:
        return 'surface';
    }
  }

  function formatHourLabel(hour: number): string {
    const h12 = hour % 12 || 12;
    return `${h12} ${hour >= 12 ? 'PM' : 'AM'}`;
  }
</script>

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Listening Contexts
        </h3>
        <Badge variant="accent">4 Lifestyle Clusters</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Groups your daily listening rituals across time of day, weekend cadence, session depth, and device.
      </p>
    </div>

    {#if data}
      <M3Chip selected variant="filter" size="sm" class="self-start sm:self-auto pointer-events-none">
        <span class="tabular-nums">
          {formatNumber(data.totalAnalyzed)} plays grouped
        </span>
      </M3Chip>
    {/if}
  </div>

  {#if !data || clusters.length === 0}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="squircle" size={56} tone="surface">
        <Layers class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">
        Insufficient data for context clustering.
      </p>
      <p class="type-body-medium text-on-surface-variant">
        Requires at least 4 valid plays to form lifestyle listening clusters.
      </p>
    </M3Card>
  {:else}
    <!-- 4 Color-Blocked Tonal Cluster Tiles -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
      {#each clusters as cluster, idx (cluster.id)}
        {@const isSelected = activeCluster?.id === cluster.id}
        {@const variant = TILE_VARIANTS[idx % TILE_VARIANTS.length]}
        {@const shape = clusterShape(cluster.icon, idx)}
        {@const tone = tileShapeTone(variant)}

        <M3Card
          {variant}
          radius={isSelected ? '2xl' : 'lg'}
          padding="md"
          interactive
          class={cn(
            'flex flex-col justify-between gap-4 transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
            variant === 'elevated' && 'bg-surface-container-high',
            isSelected && 'ring-2 ring-primary/70 shadow-lg scale-[1.01]'
          )}
        >
          <button
            type="button"
            aria-pressed={isSelected}
            onclick={() => (selectedClusterId = cluster.id)}
            class="w-full h-full text-left flex flex-col justify-between gap-4 cursor-pointer"
          >
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <M3Shape
                  {shape}
                  size={44}
                  tone={variant === 'elevated' ? 'primary' : 'none'}
                  class={variant === 'elevated'
                    ? undefined
                    : tone === 'primary'
                      ? '[&>svg]:text-primary'
                      : tone === 'secondary'
                        ? '[&>svg]:text-secondary'
                        : '[&>svg]:text-tertiary'}
                >
                  <span
                    class={variant === 'elevated'
                      ? 'text-on-primary-container'
                      : variant === 'tonal-primary'
                        ? 'text-on-primary'
                        : variant === 'tonal-secondary'
                          ? 'text-on-secondary'
                          : 'text-on-tertiary'}
                  >
                    {#if cluster.icon === 'Moon'}
                      <Moon class="h-5 w-5" />
                    {:else if cluster.icon === 'Sun'}
                      <Sun class="h-5 w-5" />
                    {:else if cluster.icon === 'Laptop'}
                      <Laptop class="h-5 w-5" />
                    {:else}
                      <Music2 class="h-5 w-5" />
                    {/if}
                  </span>
                </M3Shape>

                <span class="type-headline-small tabular-nums">
                  {cluster.percentage}%
                </span>
              </div>

              <div class="space-y-1">
                <h4 class="type-title-medium leading-snug">
                  {cluster.name}
                </h4>
                <p class="type-body-medium text-xs opacity-85 leading-relaxed">
                  {cluster.description}
                </p>
              </div>
            </div>

            <div class="space-y-1.5 pt-2 text-xs opacity-90">
              <div class="flex justify-between items-center">
                <span class="inline-flex items-center gap-1.5 opacity-80">
                  <Clock class="h-3.5 w-3.5" /> Peak Hour
                </span>
                <span class="tabular-nums font-semibold">
                  {formatHourLabel(cluster.peakHour)} ({cluster.topDay.slice(0, 3)})
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="inline-flex items-center gap-1.5 opacity-80">
                  <Laptop class="h-3.5 w-3.5" /> Platform
                </span>
                <span class="font-semibold capitalize">
                  {cluster.topPlatform}
                </span>
              </div>
            </div>
          </button>
        </M3Card>
      {/each}
    </div>

    <!-- Active Cluster Deep Dive -->
    {#if activeCluster}
      <M3Card
        variant="filled"
        radius="xl"
        padding="md"
        class="bg-surface-container-high space-y-5"
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 flex-wrap">
            <h4 class="type-title-large text-on-surface">
              {activeCluster.name}
            </h4>
            <Badge variant="primary" class="tabular-nums">
              {formatNumber(activeCluster.size)} streams ({activeCluster.percentage}%)
            </Badge>
          </div>
          <span class="type-label-medium tabular-nums text-on-surface-variant">
            Avg Session: ~{activeCluster.avgSessionMinutes}m • Avg Track: {activeCluster.avgDurationSec}s
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- Representative Artists -->
          <div class="space-y-2.5">
            <span class="type-label-large text-on-surface-variant uppercase tracking-wider block">
              Representative Artists
            </span>
            <M3ListGroup gap="tight">
              {#each activeCluster.sampleArtists as artist, idx (`${artist.name}-${idx}`)}
                <M3ListItem
                  onclick={() => onSelectArtist?.(artist.name)}
                  class="bg-surface-container hover:bg-surface-container-highest/80 py-2.5"
                >
                  {#snippet leading()}
                    <div class="flex items-center gap-2.5">
                      <span class="type-label-medium tabular-nums text-on-surface-variant w-4 text-center">
                        #{idx + 1}
                      </span>
                      {#if artist.imageUrl}
                        <img
                          src={artist.imageUrl}
                          alt={artist.name}
                          class="h-8 w-8 rounded-full object-cover bg-surface-container-lowest shrink-0"
                        />
                      {:else}
                        <M3Shape shape="squircle" size={32} tone="primary">
                          <span class="text-[10px] font-bold">
                            {artist.name.slice(0, 2).toUpperCase()}
                          </span>
                        </M3Shape>
                      {/if}
                    </div>
                  {/snippet}

                  <p class="type-title-medium text-sm text-on-surface truncate">
                    {artist.name}
                  </p>

                  {#snippet trailing()}
                    <span class="type-label-medium tabular-nums text-on-surface-variant">
                      {formatNumber(artist.count)} plays
                    </span>
                  {/snippet}
                </M3ListItem>
              {/each}
            </M3ListGroup>
          </div>

          <!-- Cluster Trait Meters -->
          <div class="space-y-3.5">
            <span class="type-label-large text-on-surface-variant uppercase tracking-wider block">
              Cluster Trait Signature
            </span>

            <div class="space-y-3.5 bg-surface-container rounded-[20px] p-4">
              <div class="space-y-1.5">
                <div class="flex justify-between text-xs text-on-surface-variant">
                  <span>Night Owl Intensity (22:00 – 04:00)</span>
                  <span class="tabular-nums text-chart-5 font-bold">
                    {activeCluster.characteristics.nightOwlScore}%
                  </span>
                </div>
                <ProgressBar
                  value={activeCluster.characteristics.nightOwlScore}
                  max={100}
                  heightClass="h-2"
                  class="bg-surface-container-highest"
                  colorClass="bg-chart-5"
                />
              </div>

              <div class="space-y-1.5">
                <div class="flex justify-between text-xs text-on-surface-variant">
                  <span>Weekend Affinity (Sat &amp; Sun)</span>
                  <span class="tabular-nums text-primary font-bold">
                    {activeCluster.characteristics.weekendAffinity}%
                  </span>
                </div>
                <ProgressBar
                  value={activeCluster.characteristics.weekendAffinity}
                  max={100}
                  heightClass="h-2"
                  class="bg-surface-container-highest"
                  colorClass="bg-primary"
                />
              </div>

              <div class="space-y-1.5">
                <div class="flex justify-between text-xs text-on-surface-variant">
                  <span>Desktop Listening</span>
                  <span class="tabular-nums text-chart-2 font-bold">
                    {activeCluster.characteristics.desktopRatio}%
                  </span>
                </div>
                <ProgressBar
                  value={activeCluster.characteristics.desktopRatio}
                  max={100}
                  heightClass="h-2"
                  class="bg-surface-container-highest"
                  colorClass="bg-chart-2"
                />
              </div>

              <div class="space-y-1.5">
                <div class="flex justify-between text-xs text-on-surface-variant">
                  <span>Mobile Listening</span>
                  <span class="tabular-nums text-tertiary font-bold">
                    {activeCluster.characteristics.mobileRatio}%
                  </span>
                </div>
                <ProgressBar
                  value={activeCluster.characteristics.mobileRatio}
                  max={100}
                  heightClass="h-2"
                  class="bg-surface-container-highest"
                  colorClass="bg-tertiary"
                />
              </div>
            </div>
          </div>
        </div>
      </M3Card>
    {/if}

    <!-- 24-Hour Circadian Distribution SVG -->
    {#if hourly.length > 0}
      <M3Card
        variant="filled"
        radius="xl"
        padding="md"
        class="bg-surface-container-lowest space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
          <span class="type-label-large uppercase tracking-wider">24-Hour Circadian Play Distribution</span>
          {#if hoveredHour !== null && hourly[hoveredHour]}
            <span class="tabular-nums text-primary font-bold">
              {hourly[hoveredHour].label}: {formatNumber(hourly[hoveredHour].count)} plays
            </span>
          {/if}
        </div>

        <svg
          viewBox="0 0 480 96"
          class="w-full h-24 select-none"
          role="img"
          aria-label="24-hour listening distribution across clusters"
        >
          {#each hourly as h, idx (h.hour)}
            {@const barH = Math.max(4, (h.count / maxHourly) * 62)}
            {@const x = 8 + idx * 19.5}
            {@const y = 72 - barH}
            {@const isPeak = activeCluster && h.hour === activeCluster.peakHour}
            <rect
              {x}
              {y}
              width="14"
              height={barH}
              rx="5"
              fill={isPeak ? 'var(--chart-4)' : 'var(--chart-6)'}
              opacity={hoveredHour === idx || isPeak ? 0.96 : 0.48}
              class="cursor-pointer transition-opacity"
              role="button"
              tabindex="0"
              aria-label={`${h.label}: ${h.count} plays`}
              onmouseenter={() => (hoveredHour = idx)}
              onmouseleave={() => (hoveredHour = null)}
              onfocus={() => (hoveredHour = idx)}
              onblur={() => (hoveredHour = null)}
            />
            {#if idx % 4 === 0}
              <text
                x={x + 7}
                y={88}
                text-anchor="middle"
                fill="var(--md-sys-color-on-surface-variant)"
                font-size="8.5"
                font-family="var(--font-sans)"
              >
                {h.label.slice(0, 2)}h
              </text>
            {/if}
          {/each}
        </svg>
      </M3Card>
    {/if}
  {/if}
</M3Card>
