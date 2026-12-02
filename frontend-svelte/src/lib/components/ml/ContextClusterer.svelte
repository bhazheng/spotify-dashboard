<script lang="ts">
  import { Clock, Laptop, Layers, Moon, Music2, Sun } from 'lucide-svelte';
  import { formatNumber } from '$lib/utils/format';
  import { Badge, GlassCard, ProgressBar } from '$lib/components/ui';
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

  function formatHourLabel(hour: number): string {
    const h12 = hour % 12 || 12;
    return `${h12} ${hour >= 12 ? 'PM' : 'AM'}`;
  }

  function clusterAccentColor(icon: string): string {
    switch (icon) {
      case 'Moon':
        return 'text-[#d3869b] bg-[#d3869b]/15 border-[#d3869b]/35';
      case 'Sun':
        return 'text-[#fabd2f] bg-[#fabd2f]/15 border-[#fabd2f]/35';
      case 'Laptop':
        return 'text-[#83a598] bg-[#83a598]/15 border-[#83a598]/35';
      default:
        return 'text-[#8ec07c] bg-[#8ec07c]/15 border-[#8ec07c]/35';
    }
  }
</script>

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-primary flex items-center gap-2 flex-wrap">
        <Layers class="h-5 w-5 text-primary shrink-0" />
        <span>Context Lifestyle Clusterer (K-Means)</span>
        <Badge variant="primary" class="text-[8px]">Unsupervised ML k=4</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Unsupervised clustering across time-of-day, weekend affinity, session length, and platform.
      </p>
    </div>

    {#if data}
      <div class="text-[10px] font-mono text-muted-foreground bg-black/35 px-3 py-1.5 rounded-lg border border-white/5 self-start sm:self-auto">
        Vectorized <strong class="text-primary">{formatNumber(data.totalAnalyzed)}</strong> plays
      </div>
    {/if}
  </div>

  <div class="p-4 sm:p-6 space-y-6">
    {#if !data || clusters.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Layers class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">
          Insufficient data for K-Means clustering.
        </p>
        <p class="text-[10px] font-mono text-muted-foreground/70">
          Requires at least 4 valid plays to converge 4 lifestyle centroids.
        </p>
      </div>
    {:else}
      <!-- 4 Cluster Selection Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {#each clusters as cluster (cluster.id)}
          {@const isSelected = activeCluster?.id === cluster.id}
          <button
            type="button"
            aria-pressed={isSelected}
            onclick={() => (selectedClusterId = cluster.id)}
            class={`text-left cursor-pointer rounded-xl p-4 border transition-all flex flex-col justify-between gap-3 ${
              isSelected
                ? 'bg-primary/10 border-primary shadow-sm shadow-primary/15'
                : 'bg-black/25 border-white/5 hover:border-white/20 hover:bg-white/5'
            }`}
          >
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span
                  class={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border ${clusterAccentColor(cluster.icon)}`}
                >
                  {#if cluster.icon === 'Moon'}
                    <Moon class="h-3.5 w-3.5" />
                  {:else if cluster.icon === 'Sun'}
                    <Sun class="h-3.5 w-3.5" />
                  {:else if cluster.icon === 'Laptop'}
                    <Laptop class="h-3.5 w-3.5" />
                  {:else}
                    <Music2 class="h-3.5 w-3.5" />
                  {/if}
                  <span class="truncate max-w-[130px]">{cluster.name}</span>
                </span>
                <span class="text-xs font-mono font-bold text-primary shrink-0">
                  {cluster.percentage}%
                </span>
              </div>

              <p class="text-[11px] font-mono text-muted-foreground leading-relaxed">
                {cluster.description}
              </p>
            </div>

            <div class="space-y-1.5 pt-2 border-t border-white/5 text-[10px] font-mono text-muted-foreground">
              <div class="flex justify-between items-center">
                <span class="flex items-center gap-1">
                  <Clock class="h-3 w-3" /> Peak Hour
                </span>
                <span class="text-foreground font-semibold">
                  {formatHourLabel(cluster.peakHour)} ({cluster.topDay.slice(0, 3)})
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="flex items-center gap-1">
                  <Laptop class="h-3 w-3" /> Platform
                </span>
                <span class="text-foreground font-semibold capitalize">
                  {cluster.topPlatform}
                </span>
              </div>
            </div>
          </button>
        {/each}
      </div>

      <!-- Active Cluster Deep Dive -->
      {#if activeCluster}
        <div class="p-4 sm:p-5 rounded-2xl bg-black/30 border border-white/10 space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
            <div class="flex items-center gap-2 flex-wrap">
              <h4 class="text-xs sm:text-sm font-mono font-bold text-foreground">
                Centroid Deep Dive: {activeCluster.name}
              </h4>
              <Badge variant="primary">
                {formatNumber(activeCluster.size)} streams ({activeCluster.percentage}%)
              </Badge>
            </div>
            <span class="text-[10px] font-mono text-muted-foreground">
              Avg Session: ~{activeCluster.avgSessionMinutes}m • Avg Track: {activeCluster.avgDurationSec}s
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- Representative Artists -->
            <div class="space-y-2.5">
              <span class="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
                Representative Artists
              </span>
              <div class="space-y-2">
                {#each activeCluster.sampleArtists as artist, idx (`${artist.name}-${idx}`)}
                  <button
                    type="button"
                    onclick={() => onSelectArtist?.(artist.name)}
                    class="w-full flex items-center justify-between p-2.5 rounded-xl bg-black/30 border border-white/5 text-xs font-mono hover:bg-white/5 hover:border-primary/35 transition-all group cursor-pointer text-left"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="text-muted-foreground w-4 text-center">#{idx + 1}</span>
                      <div class="h-7 w-7 rounded-full bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center text-[9px] font-bold text-primary">
                        {#if artist.imageUrl}
                          <img src={artist.imageUrl} alt={artist.name} class="h-full w-full object-cover" />
                        {:else}
                          {artist.name.slice(0, 2).toUpperCase()}
                        {/if}
                      </div>
                      <span class="font-bold text-foreground truncate group-hover:text-primary transition-colors">
                        {artist.name}
                      </span>
                    </div>
                    <span class="text-muted-foreground text-[10px] shrink-0 ml-2">
                      {formatNumber(artist.count)} plays
                    </span>
                  </button>
                {/each}
              </div>
            </div>

            <!-- Centroid Trait Bars -->
            <div class="space-y-3">
              <span class="text-xs font-mono text-muted-foreground uppercase tracking-wider block">
                Cluster Centroid Traits
              </span>

              <div class="space-y-3">
                <div class="space-y-1">
                  <div class="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>Night Owl Intensity (22:00 - 04:00)</span>
                    <span class="text-[#d3869b] font-bold">
                      {activeCluster.characteristics.nightOwlScore}%
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.nightOwlScore}
                    max={100}
                    heightClass="h-2"
                    colorClass="bg-[#d3869b]"
                  />
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>Weekend Affinity (Sat &amp; Sun)</span>
                    <span class="text-secondary font-bold">
                      {activeCluster.characteristics.weekendAffinity}%
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.weekendAffinity}
                    max={100}
                    heightClass="h-2"
                    colorClass="bg-secondary"
                  />
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>Desktop Ratio</span>
                    <span class="text-[#83a598] font-bold">
                      {activeCluster.characteristics.desktopRatio}% Desktop
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.desktopRatio}
                    max={100}
                    heightClass="h-2"
                    colorClass="bg-[#83a598]"
                  />
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>Mobile Ratio</span>
                    <span class="text-accent font-bold">
                      {activeCluster.characteristics.mobileRatio}% Mobile
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.mobileRatio}
                    max={100}
                    heightClass="h-2"
                    colorClass="bg-accent"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      {/if}

      <!-- 24-Hour Circadian Distribution SVG -->
      {#if hourly.length > 0}
        <div class="p-4 rounded-xl bg-black/25 border border-white/5 space-y-2.5">
          <div class="flex items-center justify-between gap-2 text-[10px] font-mono text-muted-foreground">
            <span class="uppercase tracking-wider">24-Hour Circadian Play Distribution</span>
            {#if hoveredHour !== null && hourly[hoveredHour]}
              <span class="text-primary font-bold">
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
              {@const barH = Math.max(3, (h.count / maxHourly) * 62)}
              {@const x = 8 + idx * 19.5}
              {@const y = 72 - barH}
              {@const isPeak = activeCluster && h.hour === activeCluster.peakHour}
              <rect
                {x}
                {y}
                width="14"
                height={barH}
                rx="3"
                fill={isPeak ? '#fabd2f' : '#8ec07c'}
                opacity={hoveredHour === idx || isPeak ? 0.95 : 0.45}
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
                  fill="rgba(235, 219, 178, 0.5)"
                  font-size="8"
                  font-family="ui-monospace, monospace"
                >
                  {h.label.slice(0, 2)}h
                </text>
              {/if}
            {/each}
          </svg>
        </div>
      {/if}
    {/if}
  </div>
</GlassCard>
