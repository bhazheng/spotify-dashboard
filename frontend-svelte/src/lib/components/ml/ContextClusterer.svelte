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
        return 'text-[#f2a2e8] bg-[#f2a2e8]/15 border-[#f2a2e8]/35';
      case 'Sun':
        return 'text-[#ffd97d] bg-[#ffd97d]/15 border-[#ffd97d]/35';
      case 'Laptop':
        return 'text-[#b7c4ff] bg-[#354479]/60 border-[#b7c4ff]/40';
      default:
        return 'text-[#6de09f] bg-[#00522f]/70 border-[#6de09f]/40';
    }
  }
</script>

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <Layers class="h-5 w-5 text-[#f2a2e8] shrink-0" />
        <span>Context Lifestyle Clusterer (K-Means)</span>
        <Badge
          variant="outline"
          class="rounded-full bg-[#272c28] text-[#f2a2e8] border-[#f2a2e8]/35 text-[10px] px-2.5 py-0.5"
        >
          Unsupervised ML k=4
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Unsupervised clustering across time-of-day, weekend affinity, session length, and platform.
      </p>
    </div>

    {#if data}
      <div class="text-xs font-mono tabular-nums text-[#c0c9c0] bg-[#272c28] px-3.5 py-1.5 rounded-full border border-[#404942]/40 self-start sm:self-auto">
        Vectorized <strong class="text-[#6de09f]">{formatNumber(data.totalAnalyzed)}</strong> plays
      </div>
    {/if}
  </div>

  <div class="p-5 sm:p-6 space-y-6">
    {#if !data || clusters.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Layers class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">
          Insufficient data for K-Means clustering.
        </p>
        <p class="text-xs text-[#8a938b]">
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
            class={`text-left cursor-pointer p-4 border transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.98] flex flex-col justify-between gap-3 ${
              isSelected
                ? 'rounded-[28px] bg-[#00522f]/45 border-[#6de09f]/60'
                : 'rounded-[20px] bg-[#1d211e] border-[#404942]/40 hover:border-[#8a938b]/60 hover:bg-[#272c28]'
            }`}
          >
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span
                  class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${clusterAccentColor(cluster.icon)}`}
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
                <span class="text-xs font-mono tabular-nums font-bold text-[#6de09f] shrink-0">
                  {cluster.percentage}%
                </span>
              </div>

              <p class="text-xs text-[#c0c9c0] leading-relaxed">
                {cluster.description}
              </p>
            </div>

            <div class="space-y-1.5 pt-2.5 border-t border-[#404942]/40 text-[11px] text-[#8a938b]">
              <div class="flex justify-between items-center">
                <span class="flex items-center gap-1">
                  <Clock class="h-3 w-3" /> Peak Hour
                </span>
                <span class="font-mono tabular-nums text-[#e2e3df] font-semibold">
                  {formatHourLabel(cluster.peakHour)} ({cluster.topDay.slice(0, 3)})
                </span>
              </div>
              <div class="flex justify-between items-center">
                <span class="flex items-center gap-1">
                  <Laptop class="h-3 w-3" /> Platform
                </span>
                <span class="text-[#e2e3df] font-semibold capitalize">
                  {cluster.topPlatform}
                </span>
              </div>
            </div>
          </button>
        {/each}
      </div>

      <!-- Active Cluster Deep Dive -->
      {#if activeCluster}
        <div class="p-4 sm:p-5 rounded-[24px] bg-[#1d211e] border border-[#404942]/40 space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#404942]/40 pb-3">
            <div class="flex items-center gap-2.5 flex-wrap">
              <h4 class="text-sm sm:text-base font-bold tracking-tight text-[#e2e3df]">
                Centroid Deep Dive: {activeCluster.name}
              </h4>
              <Badge
                variant="primary"
                class="rounded-full bg-[#00522f] text-[#8afdb9] border-[#6de09f]/35 font-mono tabular-nums text-[10px] px-2.5 py-0.5"
              >
                {formatNumber(activeCluster.size)} streams ({activeCluster.percentage}%)
              </Badge>
            </div>
            <span class="text-[11px] font-mono tabular-nums text-[#8a938b]">
              Avg Session: ~{activeCluster.avgSessionMinutes}m • Avg Track: {activeCluster.avgDurationSec}s
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- Representative Artists -->
            <div class="space-y-2.5">
              <span class="text-xs font-bold text-[#8a938b] uppercase tracking-wider block">
                Representative Artists
              </span>
              <div class="space-y-2">
                {#each activeCluster.sampleArtists as artist, idx (`${artist.name}-${idx}`)}
                  <button
                    type="button"
                    onclick={() => onSelectArtist?.(artist.name)}
                    class="w-full flex items-center justify-between p-3 rounded-[16px] bg-[#272c28]/80 border border-[#404942]/35 text-xs hover:bg-[#272c28] hover:border-[#6de09f]/45 transition-all group cursor-pointer text-left"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="font-mono tabular-nums text-[#8a938b] w-4 text-center">#{idx + 1}</span>
                      <div class="h-7 w-7 rounded-full bg-[#111412] border border-[#404942]/40 shrink-0 overflow-hidden flex items-center justify-center text-[9px] font-bold text-[#6de09f]">
                        {#if artist.imageUrl}
                          <img src={artist.imageUrl} alt={artist.name} class="h-full w-full object-cover" />
                        {:else}
                          {artist.name.slice(0, 2).toUpperCase()}
                        {/if}
                      </div>
                      <span class="font-bold tracking-tight text-[#e2e3df] truncate group-hover:text-[#6de09f] transition-colors">
                        {artist.name}
                      </span>
                    </div>
                    <span class="font-mono tabular-nums text-[#c0c9c0] text-[11px] shrink-0 ml-2">
                      {formatNumber(artist.count)} plays
                    </span>
                  </button>
                {/each}
              </div>
            </div>

            <!-- Centroid Trait Bars -->
            <div class="space-y-3">
              <span class="text-xs font-bold text-[#8a938b] uppercase tracking-wider block">
                Cluster Centroid Traits
              </span>

              <div class="space-y-3">
                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs text-[#c0c9c0]">
                    <span>Night Owl Intensity (22:00 - 04:00)</span>
                    <span class="font-mono tabular-nums text-[#f2a2e8] font-bold">
                      {activeCluster.characteristics.nightOwlScore}%
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.nightOwlScore}
                    max={100}
                    heightClass="h-2"
                    class="bg-[#323733]"
                    colorClass="bg-[#f2a2e8]"
                  />
                </div>

                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs text-[#c0c9c0]">
                    <span>Weekend Affinity (Sat &amp; Sun)</span>
                    <span class="font-mono tabular-nums text-[#6de09f] font-bold">
                      {activeCluster.characteristics.weekendAffinity}%
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.weekendAffinity}
                    max={100}
                    heightClass="h-2"
                    class="bg-[#323733]"
                    colorClass="bg-[#6de09f]"
                  />
                </div>

                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs text-[#c0c9c0]">
                    <span>Desktop Ratio</span>
                    <span class="font-mono tabular-nums text-[#b7c4ff] font-bold">
                      {activeCluster.characteristics.desktopRatio}% Desktop
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.desktopRatio}
                    max={100}
                    heightClass="h-2"
                    class="bg-[#323733]"
                    colorClass="bg-[#b7c4ff]"
                  />
                </div>

                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs text-[#c0c9c0]">
                    <span>Mobile Ratio</span>
                    <span class="font-mono tabular-nums text-[#ffb599] font-bold">
                      {activeCluster.characteristics.mobileRatio}% Mobile
                    </span>
                  </div>
                  <ProgressBar
                    value={activeCluster.characteristics.mobileRatio}
                    max={100}
                    heightClass="h-2"
                    class="bg-[#323733]"
                    colorClass="bg-[#ffb599]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      {/if}

      <!-- 24-Hour Circadian Distribution SVG -->
      {#if hourly.length > 0}
        <div class="p-4 sm:p-5 rounded-[24px] bg-[#1d211e] border border-[#404942]/40 space-y-2.5">
          <div class="flex items-center justify-between gap-2 text-xs text-[#8a938b]">
            <span class="font-bold uppercase tracking-wider">24-Hour Circadian Play Distribution</span>
            {#if hoveredHour !== null && hourly[hoveredHour]}
              <span class="font-mono tabular-nums text-[#6de09f] font-bold">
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
                rx="4"
                fill={isPeak ? '#ffd97d' : '#7ad4f0'}
                opacity={hoveredHour === idx || isPeak ? 0.95 : 0.48}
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
                  fill="#8a938b"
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
