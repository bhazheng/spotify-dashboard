<script lang="ts">
  import {
    Activity,
    BrainCircuit,
    Calendar,
    Clock,
    Database,
    Disc3,
    HardDrive,
    Radio,
    Sparkles,
    UploadCloud
  } from 'lucide-svelte';
  import { vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatHours, formatNumber } from '$lib/utils/format';
  import { Badge, GlassCard, Skeleton } from '$lib/components/ui';
  import type { VaultStats } from '$lib/types';

  let stats = $state<VaultStats | null>(null);
  let loading = $state(true);

  async function loadVaultSummary() {
    loading = true;
    try {
      const userId = authStore.user?.id || authStore.user?.email || undefined;
      stats = await vaultApi.getStats({ userId });
    } catch {
      stats = null;
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void authStore.user?.id;
    loadVaultSummary();
  });
</script>

<div class="space-y-6 sm:space-y-8">
  <!-- Vault Header Shell -->
  <GlassCard
    padding="lg"
    class="border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4"
  >
    <div class="space-y-1">
      <div class="flex items-center gap-2">
        <span class="font-mono text-xs text-primary font-bold uppercase tracking-wider">
          Lifetime Audio Vault OS
        </span>
        <Badge variant="outline" class="text-[9px]">Cloudflare D1 + R2</Badge>
      </div>
      <h1 class="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-foreground font-mono">
        Offline Listening Vault &amp; AI Intelligence
      </h1>
      <p class="text-xs sm:text-sm font-mono text-muted-foreground">
        Full-history archive ingestion, staggered analytics waterfall, and 9 server-side ML models.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2 shrink-0">
      <a
        href="/"
        class="px-3 py-1.5 rounded-lg text-xs font-mono pill-inactive inline-flex items-center gap-1.5 transition-all"
      >
        <Radio class="h-3.5 w-3.5" />
        <span>Back to Live Deck</span>
      </a>
      <Badge variant="primary" class="px-2.5 py-1.5 text-[10px]">
        <HardDrive class="h-3 w-3" />
        <span>{stats?.isDataInDatabase ? 'Archive Mounted' : 'Vault Ready'}</span>
      </Badge>
    </div>
  </GlassCard>

  <!-- Hero Telemetry Band (4 High-Contrast Aggregate Stat Capsules) -->
  <section class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
    <GlassCard padding="md" class="border border-white/10 space-y-1.5">
      <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
        <Activity class="h-3.5 w-3.5 text-primary" /> Total Streams
      </span>
      {#if loading}
        <Skeleton class="h-7 w-24" />
      {:else}
        <p class="text-xl sm:text-2xl font-mono font-bold text-primary">
          {formatNumber(stats?.totalPlays ?? 0)}
        </p>
      {/if}
    </GlassCard>

    <GlassCard padding="md" class="border border-white/10 space-y-1.5">
      <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
        <Clock class="h-3.5 w-3.5 text-secondary" /> Total Hours
      </span>
      {#if loading}
        <Skeleton class="h-7 w-20" />
      {:else}
        <p class="text-xl sm:text-2xl font-mono font-bold text-secondary">
          {formatHours(stats?.totalMsPlayed ?? 0)}h
        </p>
      {/if}
    </GlassCard>

    <GlassCard padding="md" class="border border-white/10 space-y-1.5">
      <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
        <Calendar class="h-3.5 w-3.5 text-accent" /> First Logged
      </span>
      {#if loading}
        <Skeleton class="h-7 w-28" />
      {:else}
        <p class="text-sm sm:text-base font-mono font-bold text-foreground truncate">
          {stats?.firstPlayDate && stats.firstPlayDate !== 'Unknown'
            ? stats.firstPlayDate.slice(0, 10)
            : 'Pending Archive'}
        </p>
      {/if}
    </GlassCard>

    <GlassCard padding="md" class="border border-white/10 space-y-1.5">
      <span class="text-[10px] font-mono text-muted-foreground uppercase flex items-center gap-1.5">
        <Sparkles class="h-3.5 w-3.5 text-[#d3869b]" /> Latest Play
      </span>
      {#if loading}
        <Skeleton class="h-7 w-28" />
      {:else}
        <p class="text-sm sm:text-base font-mono font-bold text-foreground truncate">
          {stats?.lastPlayDate && stats.lastPlayDate !== 'Unknown'
            ? stats.lastPlayDate.slice(0, 10)
            : 'Pending Archive'}
        </p>
      {/if}
    </GlassCard>
  </section>

  <!-- Wave 2 Mount Slots -->
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
    <GlassCard padding="lg" class="border border-white/10 space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-mono font-bold text-foreground flex items-center gap-2">
          <UploadCloud class="h-4 w-4 text-primary" />
          <span>Archive Ingestion &amp; Sync</span>
        </h2>
        <Badge variant="muted">Slot</Badge>
      </div>
      <p class="text-xs font-mono text-muted-foreground leading-relaxed">
        Drop Spotify Extended Streaming History ZIP/JSON exports or trigger live recent-play sync into Cloudflare D1.
      </p>
    </GlassCard>

    <GlassCard padding="lg" class="border border-white/10 space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-mono font-bold text-foreground flex items-center gap-2">
          <Disc3 class="h-4 w-4 text-secondary" />
          <span>Staggered Analytics Suite</span>
        </h2>
        <Badge variant="muted">Slot</Badge>
      </div>
      <p class="text-xs font-mono text-muted-foreground leading-relaxed">
        Top Artists, Top Tracks, Vinyl Gallery, Monthly Velocity, Calendar Heatmap, Golden Hour Clock, and Deep Dive Drawers.
      </p>
    </GlassCard>

    <GlassCard padding="lg" class="border border-white/10 space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-mono font-bold text-foreground flex items-center gap-2">
          <BrainCircuit class="h-4 w-4 text-accent" />
          <span>Behavioral AI Hub (9 Models)</span>
        </h2>
        <Badge variant="muted">Slot</Badge>
      </div>
      <p class="text-xs font-mono text-muted-foreground leading-relaxed">
        Personality MBTI Profiler, Sound Capsules, Anomaly Rediscovery, Obsession Decay, Markov Recommender, Skip Classifier, Migration, K-Means, and Taste Galaxy.
      </p>
    </GlassCard>
  </div>

  <GlassCard padding="md" class="border border-white/10 flex items-center justify-between gap-3">
    <div class="flex items-center gap-2 text-xs font-mono text-muted-foreground">
      <Database class="h-4 w-4 text-primary shrink-0" />
      <span>
        Vault foundation active — shared types, staggered queue client, Drawer, Tabs, ProgressBar, and preprocessing utilities are exported from <code class="text-foreground">$lib</code>.
      </span>
    </div>
  </GlassCard>
</div>
