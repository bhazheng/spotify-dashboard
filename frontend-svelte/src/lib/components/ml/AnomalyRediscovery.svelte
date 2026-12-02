<script lang="ts">
  import {
    AlertCircle,
    CheckCircle2,
    Compass,
    Disc3,
    ExternalLink,
    Flame,
    Loader2,
    Sparkles
  } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Badge, Button, GlassCard, Pill, ProgressBar } from '$lib/components/ui';
  import type { Artifact } from '$lib/types';

  interface Props {
    data: Artifact[] | null;
    onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let { data, onSelectTrack }: Props = $props();

  const STATUS_FILTERS: Array<{ id: string; label: string }> = [
    { id: 'ALL', label: 'All Gems' },
    { id: 'COLD_TURKEY', label: 'Cold Turkey' },
    { id: 'BURIED_TREASURE', label: 'Buried Treasure' },
    { id: 'SUDDEN_DROP', label: 'Sudden Drop' },
    { id: 'FADED_ANTHEM', label: 'Faded Anthem' }
  ];

  let statusFilter = $state<string>('ALL');
  let isExporting = $state(false);
  let exportedUrl = $state<string | null>(null);
  let exportError = $state<string | null>(null);

  let artifacts = $derived(data ?? []);
  let filtered = $derived(
    statusFilter === 'ALL'
      ? artifacts
      : artifacts.filter((item) => item.status === statusFilter)
  );

  function statusBadgeVariant(
    status: Artifact['status']
  ): 'destructive' | 'primary' | 'accent' | 'outline' {
    switch (status) {
      case 'COLD_TURKEY':
        return 'destructive';
      case 'BURIED_TREASURE':
        return 'primary';
      case 'SUDDEN_DROP':
        return 'accent';
      default:
        return 'outline';
    }
  }

  async function handleExportPlaylist() {
    const uris = filtered
      .map((t) => t.uri)
      .filter((u): u is string => typeof u === 'string' && u.length > 0);
    if (uris.length === 0) return;

    isExporting = true;
    exportError = null;
    try {
      const res = await spotifyApi.createPlaylist(
        {
          name: 'Buried Treasures & Forgotten Loops [Spotify Vault]',
          description:
            'High-obsession anthems you once looped heavily but abruptly abandoned • Excavated by Spotify Audio Vault OS',
          trackUris: uris
        },
        authStore.accessToken
      );
      if (res?.url) {
        exportedUrl = res.url;
      }
    } catch (err) {
      exportError = err instanceof Error ? err.message : 'Playlist export failed';
    } finally {
      isExporting = false;
    }
  }
</script>

<GlassCard padding="none" class="overflow-hidden border border-white/10">
  <div class="p-4 sm:p-5 border-b border-white/5 bg-black/15 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-mono font-bold text-secondary flex items-center gap-2 flex-wrap">
        <Compass class="h-5 w-5 text-secondary shrink-0" />
        <span>Anomaly Rediscovery Engine</span>
        <Badge variant="primary" class="text-[8px]">Outlier Isolation</Badge>
      </h3>
      <p class="text-xs font-mono text-muted-foreground mt-1">
        Excavating high-obsession tracks you once heavily looped but abruptly abandoned.
      </p>
    </div>

    {#if artifacts.length > 0}
      <div class="flex flex-wrap items-center gap-2">
        <Badge variant="primary" class="text-xs px-2.5 py-1">
          <Sparkles class="h-3 w-3" />
          <span>{artifacts.length} Abandoned Gems</span>
        </Badge>

        {#if exportedUrl}
          <a
            href={exportedUrl}
            target="_blank"
            rel="noreferrer"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#b8bb26]/20 text-[#b8bb26] border border-[#b8bb26]/40 text-xs font-mono font-bold hover:bg-[#b8bb26]/30 transition-colors"
          >
            <CheckCircle2 class="h-3.5 w-3.5" />
            <span>Saved! Open</span>
            <ExternalLink class="h-3 w-3" />
          </a>
        {:else if filtered.some((t) => Boolean(t.uri))}
          <Button
            size="sm"
            variant="primary"
            disabled={isExporting}
            onclick={handleExportPlaylist}
          >
            {#if isExporting}
              <Loader2 class="h-3.5 w-3.5 animate-spin" />
              <span>Creating...</span>
            {:else}
              <Disc3 class="h-3.5 w-3.5" />
              <span>Save as Playlist</span>
            {/if}
          </Button>
        {/if}
      </div>
    {/if}
  </div>

  <div class="p-4 sm:p-6 space-y-4">
    {#if exportError}
      <p class="text-[11px] font-mono text-destructive">{exportError}</p>
    {/if}

    {#if artifacts.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Compass class="h-8 w-8 text-muted-foreground/30" />
        <p class="text-xs font-mono font-bold text-muted-foreground">No buried artifacts found.</p>
        <p class="text-[10px] font-mono text-muted-foreground/70 max-w-sm">
          You maintain a remarkably consistent relationship with your top tracks in this timeframe.
        </p>
      </div>
    {:else}
      <!-- Status Filter Pills -->
      <div class="flex flex-wrap items-center gap-1.5">
        {#each STATUS_FILTERS as f (f.id)}
          <Pill active={statusFilter === f.id} onclick={() => (statusFilter = f.id)}>
            {f.label}
          </Pill>
        {/each}
      </div>

      {#if filtered.length === 0}
        <div class="py-10 text-center text-xs font-mono text-muted-foreground">
          No artifacts match this dormancy filter.
        </div>
      {:else}
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[500px] overflow-y-auto custom-scrollbar pr-1">
          {#each filtered as art, idx (`${art.trackName}-${art.artistName}-${idx}`)}
            {@const spotifyId = art.uri ? art.uri.replace('spotify:track:', '') : ''}
            <div
              role="button"
              tabindex="0"
              onclick={() =>
                onSelectTrack?.({ name: art.trackName, artist: art.artistName, uri: art.uri })}
              onkeydown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTrack?.({ name: art.trackName, artist: art.artistName, uri: art.uri });
                }
              }}
              class="p-3.5 rounded-xl bg-black/25 border border-white/5 hover:border-secondary/40 hover:bg-white/5 transition-all flex flex-col justify-between gap-3 group cursor-pointer"
            >
              <div class="flex items-start gap-3 min-w-0">
                <div class="h-12 w-12 rounded-lg bg-black/50 border border-white/10 shrink-0 overflow-hidden flex items-center justify-center">
                  {#if art.albumImageUrl}
                    <img
                      src={art.albumImageUrl}
                      alt={art.trackName}
                      class="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  {:else}
                    <Disc3 class="h-6 w-6 text-secondary/45" />
                  {/if}
                </div>

                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex items-start justify-between gap-1.5">
                    <h4 class="font-mono text-xs sm:text-sm font-bold text-foreground truncate group-hover:text-secondary transition-colors">
                      {art.trackName}
                    </h4>
                    <Badge variant={statusBadgeVariant(art.status)}>
                      {art.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <p class="font-mono text-[10px] text-muted-foreground truncate">
                    {art.artistName}
                  </p>
                </div>
              </div>

              <!-- Peak & Dormancy Gap Stats -->
              <div class="grid grid-cols-2 gap-2 text-[9px] font-mono p-2 rounded-lg bg-black/30 border border-white/5">
                <div class="flex items-center gap-1.5 text-muted-foreground min-w-0">
                  <Flame class="h-3 w-3 text-primary shrink-0" />
                  <span class="truncate">
                    Peak ({art.peakPeriod}): <strong class="text-foreground">{art.peakPlays}x</strong>
                  </span>
                </div>
                <div class="flex items-center gap-1.5 text-muted-foreground min-w-0">
                  <AlertCircle class="h-3 w-3 text-destructive shrink-0" />
                  <span class="truncate">
                    Recent: <strong class="text-destructive">{art.recentPlays}x</strong>
                  </span>
                </div>
              </div>

              <!-- Spike / Dropoff Score Bar -->
              <div class="space-y-1.5">
                <div class="flex justify-between text-[9px] font-mono">
                  <span class="text-muted-foreground">Dropoff Score</span>
                  <span class="text-secondary font-bold">{art.dropoffPct}% Abandoned</span>
                </div>
                <ProgressBar value={art.dropoffPct} max={100} heightClass="h-1.5" colorClass="bg-secondary" />

                <div class="flex items-center justify-between pt-1">
                  <span class="text-[9px] font-mono text-muted-foreground">
                    {art.totalPlays} plays ({art.totalHours}h)
                  </span>
                  {#if spotifyId}
                    <a
                      href={`https://open.spotify.com/track/${spotifyId}`}
                      target="_blank"
                      rel="noreferrer"
                      onclick={(e) => e.stopPropagation()}
                      class="inline-flex items-center gap-1 bg-primary text-primary-foreground font-bold border border-primary text-[9px] font-mono px-2.5 py-1 rounded-md hover:bg-primary/90 transition-colors"
                    >
                      <span>Rediscover</span>
                      <ExternalLink class="h-2.5 w-2.5" />
                    </a>
                  {/if}
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</GlassCard>
