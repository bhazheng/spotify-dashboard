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

  function statusBadgeClasses(status: Artifact['status']): string {
    switch (status) {
      case 'COLD_TURKEY':
        return 'bg-[#93000a] text-[#ffdad6] border-[#ffb4ab]/40';
      case 'BURIED_TREASURE':
        return 'bg-[#00522f] text-[#8afdb9] border-[#6de09f]/40';
      case 'SUDDEN_DROP':
        return 'bg-[#72351c] text-[#ffdbce] border-[#ffb599]/40';
      default:
        return 'bg-[#354479] text-[#dce1ff] border-[#b7c4ff]/40';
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

<GlassCard padding="none" class="overflow-hidden rounded-[28px] bg-[#191d1a] border border-[#404942]/40">
  <div class="p-5 sm:p-6 border-b border-[#404942]/40 bg-[#1d211e] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
    <div>
      <h3 class="text-base sm:text-lg font-bold tracking-tight text-[#e2e3df] flex items-center gap-2.5 flex-wrap">
        <Compass class="h-5 w-5 text-[#b7c4ff] shrink-0" />
        <span>Anomaly Rediscovery Engine</span>
        <Badge
          variant="secondary"
          class="rounded-full bg-[#354479] text-[#dce1ff] border-[#b7c4ff]/35 text-[10px] px-2.5 py-0.5"
        >
          Outlier Isolation
        </Badge>
      </h3>
      <p class="text-xs text-[#c0c9c0] mt-1">
        Excavating high-obsession tracks you once heavily looped but abruptly abandoned.
      </p>
    </div>

    {#if artifacts.length > 0}
      <div class="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          class="rounded-full bg-[#272c28] text-[#b7c4ff] border-[#404942]/50 text-xs px-3 py-1 font-mono tabular-nums"
        >
          <Sparkles class="h-3 w-3" />
          <span>{artifacts.length} Abandoned Gems</span>
        </Badge>

        {#if exportedUrl}
          <a
            href={exportedUrl}
            target="_blank"
            rel="noreferrer"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#00522f] text-[#8afdb9] border border-[#6de09f]/40 text-xs font-bold hover:bg-[#00522f]/80 transition-colors"
          >
            <CheckCircle2 class="h-3.5 w-3.5" />
            <span>Saved! Open</span>
            <ExternalLink class="h-3 w-3" />
          </a>
        {:else if filtered.some((t) => Boolean(t.uri))}
          <Button
            size="sm"
            variant="primary"
            class="rounded-full bg-[#6de09f] text-[#00391f] hover:bg-[#6de09f]/90"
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

  <div class="p-5 sm:p-6 space-y-4">
    {#if exportError}
      <p class="text-xs text-[#ffb4ab]">{exportError}</p>
    {/if}

    {#if artifacts.length === 0}
      <div class="h-52 flex flex-col items-center justify-center gap-2 text-center">
        <Compass class="h-8 w-8 text-[#8a938b]/50" />
        <p class="text-sm font-bold tracking-tight text-[#c0c9c0]">No buried artifacts found.</p>
        <p class="text-xs text-[#8a938b] max-w-sm">
          You maintain a remarkably consistent relationship with your top tracks in this timeframe.
        </p>
      </div>
    {:else}
      <!-- Status Filter Pills -->
      <div class="flex flex-wrap items-center gap-1.5">
        {#each STATUS_FILTERS as f (f.id)}
          <Pill active={statusFilter === f.id} class="rounded-full" onclick={() => (statusFilter = f.id)}>
            {f.label}
          </Pill>
        {/each}
      </div>

      {#if filtered.length === 0}
        <div class="py-10 text-center text-xs text-[#8a938b]">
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
              class="p-4 rounded-[20px] bg-[#1d211e] border border-[#404942]/40 hover:border-[#b7c4ff]/50 hover:bg-[#272c28] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] flex flex-col justify-between gap-3 group cursor-pointer"
            >
              <div class="flex items-start gap-3 min-w-0">
                <div class="h-12 w-12 rounded-[14px] bg-[#111412] border border-[#404942]/40 shrink-0 overflow-hidden flex items-center justify-center">
                  {#if art.albumImageUrl}
                    <img
                      src={art.albumImageUrl}
                      alt={art.trackName}
                      class="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  {:else}
                    <Disc3 class="h-6 w-6 text-[#b7c4ff]/50" />
                  {/if}
                </div>

                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-start justify-between gap-1.5">
                    <h4 class="text-xs sm:text-sm font-bold tracking-tight text-[#e2e3df] truncate group-hover:text-[#b7c4ff] transition-colors">
                      {art.trackName}
                    </h4>
                    <span
                      class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-mono font-bold uppercase shrink-0 ${statusBadgeClasses(art.status)}`}
                    >
                      {art.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p class="text-[11px] text-[#c0c9c0] truncate">
                    {art.artistName}
                  </p>
                </div>
              </div>

              <!-- Peak & Dormancy Gap Stats -->
              <div class="grid grid-cols-2 gap-2 text-[10px] font-mono tabular-nums p-2.5 rounded-[14px] bg-[#272c28] border border-[#404942]/35">
                <div class="flex items-center gap-1.5 text-[#c0c9c0] min-w-0">
                  <Flame class="h-3 w-3 text-[#ffd97d] shrink-0" />
                  <span class="truncate">
                    Peak ({art.peakPeriod}): <strong class="text-[#e2e3df]">{art.peakPlays}x</strong>
                  </span>
                </div>
                <div class="flex items-center gap-1.5 text-[#c0c9c0] min-w-0">
                  <AlertCircle class="h-3 w-3 text-[#ffb4ab] shrink-0" />
                  <span class="truncate">
                    Recent: <strong class="text-[#ffb4ab]">{art.recentPlays}x</strong>
                  </span>
                </div>
              </div>

              <!-- Spike / Dropoff Score Bar -->
              <div class="space-y-1.5">
                <div class="flex justify-between text-[10px] font-mono tabular-nums">
                  <span class="text-[#8a938b]">Dropoff Score</span>
                  <span class="text-[#b7c4ff] font-bold">{art.dropoffPct}% Abandoned</span>
                </div>
                <ProgressBar
                  value={art.dropoffPct}
                  max={100}
                  heightClass="h-1.5"
                  class="bg-[#323733]"
                  colorClass="bg-[#b7c4ff]"
                />

                <div class="flex items-center justify-between pt-1.5">
                  <span class="text-[10px] font-mono tabular-nums text-[#8a938b]">
                    {art.totalPlays} plays ({art.totalHours}h)
                  </span>
                  {#if spotifyId}
                    <a
                      href={`https://open.spotify.com/track/${spotifyId}`}
                      target="_blank"
                      rel="noreferrer"
                      onclick={(e) => e.stopPropagation()}
                      class="inline-flex items-center gap-1 bg-[#6de09f] text-[#00391f] font-bold text-[10px] px-3 py-1 rounded-full hover:bg-[#6de09f]/90 transition-colors"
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
