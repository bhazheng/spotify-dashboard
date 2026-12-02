<script lang="ts">
  import {
    AlertCircle,
    CheckCircle2,
    Compass,
    Disc3,
    ExternalLink,
    Flame,
    Sparkles
  } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import {
    Badge,
    Button,
    M3Card,
    M3Chip,
    M3ListGroup,
    M3ListItem,
    M3LoadingIndicator,
    M3Shape,
    ProgressBar
  } from '$lib/components/ui';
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

  let artifacts = $derived(Array.isArray(data) ? data : []);
  let filtered = $derived(
    statusFilter === 'ALL'
      ? artifacts
      : artifacts.filter((item) => item.status === statusFilter)
  );

  function statusBadgeVariant(
    status: Artifact['status']
  ): 'destructive' | 'primary' | 'tertiary' | 'secondary' {
    switch (status) {
      case 'COLD_TURKEY':
        return 'destructive';
      case 'BURIED_TREASURE':
        return 'primary';
      case 'SUDDEN_DROP':
        return 'tertiary';
      default:
        return 'secondary';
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
            'High-obsession anthems you once looped heavily but abruptly abandoned • Excavated by Soundwave',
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

<M3Card variant="filled" radius="2xl" padding="lg" class="space-y-6">
  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
    <div class="space-y-1">
      <div class="flex items-center gap-2.5 flex-wrap">
        <h3 class="type-headline-small text-on-surface">
          Anomaly Rediscovery
        </h3>
        <Badge variant="secondary">Outlier Gems</Badge>
      </div>
      <p class="type-body-medium text-on-surface-variant">
        Excavates high-obsession tracks you once heavily looped but abruptly left behind.
      </p>
    </div>

    {#if artifacts.length > 0}
      <div class="flex flex-wrap items-center gap-2.5 shrink-0">
        <M3Chip selected variant="filter" size="sm" class="pointer-events-none">
          <Sparkles class="h-3.5 w-3.5 shrink-0" />
          <span class="tabular-nums">{artifacts.length} Forgotten Gems</span>
        </M3Chip>

        {#if exportedUrl}
          <a
            href={exportedUrl}
            target="_blank"
            rel="noreferrer"
            class="m3-state-layer inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-primary text-on-primary type-label-medium"
          >
            <CheckCircle2 class="h-3.5 w-3.5" />
            <span>Saved! Open</span>
            <ExternalLink class="h-3 w-3" />
          </a>
        {:else if filtered.some((t) => Boolean(t.uri))}
          <Button
            size="sm"
            variant="filled"
            disabled={isExporting}
            onclick={handleExportPlaylist}
          >
            {#if isExporting}
              <M3LoadingIndicator size="sm" contained={false} />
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

  {#if exportError}
    <p class="type-body-medium text-error">{exportError}</p>
  {/if}

  {#if artifacts.length === 0}
    <M3Card
      variant="elevated"
      radius="xl"
      padding="lg"
      class="bg-surface-container-low min-h-[220px] flex flex-col items-center justify-center gap-3 text-center"
    >
      <M3Shape shape="clover4" size={56} tone="surface">
        <Compass class="h-6 w-6 text-on-surface-variant" />
      </M3Shape>
      <p class="type-title-medium text-on-surface">No buried artifacts found.</p>
      <p class="type-body-medium text-on-surface-variant max-w-sm">
        You maintain a remarkably steady relationship with your top tracks in this timeframe.
      </p>
    </M3Card>
  {:else}
    <!-- Tonal Dormancy Filter Chips -->
    <div class="flex flex-wrap items-center gap-2">
      {#each STATUS_FILTERS as f (f.id)}
        <M3Chip
          selected={statusFilter === f.id}
          showCheck
          variant="filter"
          size="sm"
          onclick={() => (statusFilter = f.id)}
        >
          {f.label}
        </M3Chip>
      {/each}
    </div>

    {#if filtered.length === 0}
      <div class="py-10 text-center type-body-medium text-on-surface-variant">
        No artifacts match this dormancy filter.
      </div>
    {:else}
      <M3ListGroup gap="tight" class="max-h-[540px] overflow-y-auto custom-scrollbar pr-1">
        {#each filtered as art, idx (`${art.trackName}-${art.artistName}-${idx}`)}
          {@const spotifyId = art.uri ? art.uri.replace('spotify:track:', '') : ''}
          <M3ListItem class="bg-surface-container-high hover:bg-surface-container-highest py-4">
            {#snippet leading()}
              {#if art.albumImageUrl}
                <img
                  src={art.albumImageUrl}
                  alt={art.trackName}
                  class="h-12 w-12 rounded-[16px] object-cover bg-surface-container-lowest shrink-0"
                />
              {:else}
                <M3Shape shape="clover4" size={48} tone="secondary">
                  <Disc3 class="h-5 w-5" />
                </M3Shape>
              {/if}
            {/snippet}

            <button
              type="button"
              onclick={() =>
                onSelectTrack?.({ name: art.trackName, artist: art.artistName, uri: art.uri })}
              class="w-full text-left min-w-0 space-y-2 cursor-pointer group"
            >
              <div class="flex items-center gap-2 flex-wrap">
                <span class="type-title-medium text-on-surface truncate group-hover:text-primary transition-colors">
                  {art.trackName}
                </span>
                <Badge variant={statusBadgeVariant(art.status)}>
                  {art.status.replace(/_/g, ' ')}
                </Badge>
              </div>

              <p class="type-body-medium text-on-surface-variant text-xs truncate">
                {art.artistName}
              </p>

              <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
                <span class="inline-flex items-center gap-1.5 text-on-surface-variant">
                  <Flame class="h-3.5 w-3.5 text-chart-4 shrink-0" />
                  <span>Peak ({art.peakPeriod}): <strong class="text-on-surface">{art.peakPlays}x</strong></span>
                </span>
                <span class="inline-flex items-center gap-1.5 text-on-surface-variant">
                  <AlertCircle class="h-3.5 w-3.5 text-error shrink-0" />
                  <span>Recent: <strong class="text-error">{art.recentPlays}x</strong></span>
                </span>
                <span class="text-secondary font-semibold">
                  {art.dropoffPct}% faded
                </span>
              </div>

              <div class="max-w-xs">
                <ProgressBar
                  value={art.dropoffPct}
                  max={100}
                  heightClass="h-1.5"
                  class="bg-surface-container-lowest"
                  colorClass="bg-secondary"
                />
              </div>
            </button>

            {#snippet trailing()}
              <div class="flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
                <span class="type-label-medium tabular-nums text-on-surface-variant">
                  {art.totalPlays} plays • {art.totalHours}h
                </span>
                {#if spotifyId}
                  <a
                    href={`https://open.spotify.com/track/${spotifyId}`}
                    target="_blank"
                    rel="noreferrer"
                    class="m3-state-layer inline-flex items-center gap-1.5 bg-primary text-on-primary type-label-medium px-3.5 py-2 rounded-full"
                  >
                    <span>Rediscover</span>
                    <ExternalLink class="h-3 w-3" />
                  </a>
                {/if}
              </div>
            {/snippet}
          </M3ListItem>
        {/each}
      </M3ListGroup>
    {/if}
  {/if}
</M3Card>
