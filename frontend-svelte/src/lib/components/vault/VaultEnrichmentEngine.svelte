<script lang="ts">
  import { CheckCircle2, Loader2, RefreshCw, Sparkles, WifiOff } from 'lucide-svelte';
  import { ApiError, apiFetch, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatNumber } from '$lib/utils/format';
  import { Badge, Button, GlassCard, ProgressBar } from '$lib/components/ui';
  import type { EnrichedTrackPayload, TrackSummary } from '$lib/types';

  interface Props {
    userId?: string;
    tracks?: TrackSummary[];
    onSyncComplete?: () => void;
    onEnrichComplete?: (enriched: EnrichedTrackPayload[]) => void;
  }

  let {
    userId = undefined,
    tracks = [],
    onSyncComplete,
    onEnrichComplete
  }: Props = $props();

  interface D1TrackRow {
    id: string;
    name?: string;
    artist?: string;
    album_image_url?: string | null;
    audio_preview_url?: string | null;
  }

  interface RawSpotifyTrackResp {
    id?: string;
    uri?: string;
    name?: string;
    preview_url?: string | null;
    duration_ms?: number;
    popularity?: number;
    artists?: Array<{ name?: string }>;
    album?: {
      id?: string;
      name?: string;
      images?: Array<{ url?: string }>;
    };
  }

  let isSyncing = $state(false);
  let isEnriching = $state(false);
  let enrichProgress = $state(0);
  let enrichedCount = $state(0);
  let totalTargetCount = $state(0);
  let statusMessage = $state<string | null>(null);
  let errorMessage = $state<string | null>(null);

  async function handleSyncRecent() {
    if (isSyncing) return;
    isSyncing = true;
    errorMessage = null;
    statusMessage = 'Synchronizing recently played tracks from Spotify...';

    try {
      const res = await vaultApi.syncRecent(authStore.accessToken);
      statusMessage = res?.message || `Synchronized ${formatNumber(res?.synced || 0)} recent plays into D1.`;
      onSyncComplete?.();
    } catch (err) {
      errorMessage =
        err instanceof ApiError
          ? err.message
          : 'Failed to sync recent Spotify streams.';
      statusMessage = null;
    } finally {
      isSyncing = false;
    }
  }

  async function handleEnrichMetadata() {
    if (isEnriching) return;
    isEnriching = true;
    errorMessage = null;
    enrichProgress = 5;
    enrichedCount = 0;

    try {
      statusMessage = 'Scanning catalog tracks missing artwork or audio previews...';

      // Collect candidate 22-char Spotify track IDs from passed tracks and D1 tracks endpoint
      const candidateIds = new Set<string>();
      for (const t of tracks) {
        if (!t.albumImageUrl || !t.audioPreviewUrl) {
          const clean = (t.uri || '').replace('spotify:track:', '').trim();
          if (clean.length === 22 && !clean.startsWith('local:')) {
            candidateIds.add(clean);
          }
        }
      }

      if (candidateIds.size < 25) {
        const d1Rows = await apiFetch<D1TrackRow[]>('/api/vault/tracks?limit=250', {
          accessToken: authStore.accessToken
        }).catch(() => []);
        if (Array.isArray(d1Rows)) {
          for (const row of d1Rows) {
            if (!row.album_image_url || !row.audio_preview_url) {
              const clean = (row.id || '').replace('spotify:track:', '').trim();
              if (clean.length === 22 && !clean.startsWith('local:')) {
                candidateIds.add(clean);
              }
            }
          }
        }
      }

      const ids = Array.from(candidateIds);
      if (ids.length === 0) {
        enrichProgress = 100;
        statusMessage = 'Catalog artwork and previews are already enriched.';
        return;
      }

      totalTargetCount = ids.length;
      const CHUNK_SIZE = 50;
      const allEnriched: EnrichedTrackPayload[] = [];

      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        statusMessage = `Enriching tracks ${i + 1}-${Math.min(ids.length, i + chunk.length)} of ${ids.length} via /api/vault/enrich...`;

        const resp = await apiFetch<{ tracks?: RawSpotifyTrackResp[] }>('/api/vault/enrich', {
          method: 'POST',
          accessToken: authStore.accessToken,
          body: JSON.stringify({ trackIds: chunk })
        });

        const returned = Array.isArray(resp?.tracks) ? resp.tracks : [];
        for (const item of returned) {
          if (!item || !item.id) continue;
          const fullUri = item.uri || `spotify:track:${item.id}`;
          const imgUrl = item.album?.images?.[0]?.url;
          const previewUrl = item.preview_url || undefined;

          const payload: EnrichedTrackPayload = {
            id: fullUri,
            name: item.name || '',
            artist: item.artists?.[0]?.name || '',
            albumId: item.album?.id,
            albumName: item.album?.name,
            albumImageUrl: imgUrl,
            audioPreviewUrl: previewUrl,
            spotifyUri: fullUri,
            popularity: item.popularity,
            durationMs: item.duration_ms
          };
          allEnriched.push(payload);

          // Persist enriched metadata back to D1 track record
          await apiFetch(`/api/vault/tracks/${encodeURIComponent(fullUri)}`, {
            method: 'PUT',
            body: JSON.stringify({
              album_image_url: imgUrl ?? null,
              audio_preview_url: previewUrl ?? null,
              needs_enrichment: 0
            })
          }).catch(() => {});
        }

        enrichedCount = Math.min(ids.length, i + chunk.length);
        enrichProgress = Math.round((enrichedCount / ids.length) * 100);

        if (i + CHUNK_SIZE < ids.length) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }

      statusMessage = `Enriched ${formatNumber(allEnriched.length)} tracks with Spotify artwork & previews.`;
      onEnrichComplete?.(allEnriched);
    } catch (err) {
      errorMessage =
        err instanceof ApiError
          ? err.message
          : 'Metadata enrichment paused. Connect Spotify to refresh token.';
    } finally {
      isEnriching = false;
    }
  }
</script>

<GlassCard padding="md" class="border border-white/10 space-y-3">
  <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
    <div class="space-y-0.5">
      <div class="flex items-center gap-2">
        <Sparkles class="h-4 w-4 text-primary" />
        <h3 class="text-xs sm:text-sm font-mono font-bold text-foreground">
          Vault Enrichment &amp; Live Sync Engine
        </h3>
        {#if userId}
          <Badge variant="muted" class="text-[9px] hidden sm:inline-flex">ID: {userId}</Badge>
        {/if}
      </div>
      <p class="text-[11px] font-mono text-muted-foreground">
        Hydrate missing album covers &amp; 30s audio previews or pull your latest Spotify streams into D1.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2 shrink-0">
      <Button
        variant="outline"
        size="sm"
        disabled={isEnriching || isSyncing}
        onclick={handleEnrichMetadata}
      >
        {#if isEnriching}
          <Loader2 class="h-3.5 w-3.5 animate-spin text-primary" />
        {:else}
          <Sparkles class="h-3.5 w-3.5 text-primary" />
        {/if}
        <span>{isEnriching ? `Enriching (${enrichProgress}%)` : 'Enrich Metadata'}</span>
      </Button>

      <Button
        variant="primary"
        size="sm"
        disabled={isSyncing || isEnriching}
        onclick={handleSyncRecent}
      >
        {#if isSyncing}
          <Loader2 class="h-3.5 w-3.5 animate-spin" />
        {:else}
          <RefreshCw class="h-3.5 w-3.5" />
        {/if}
        <span>{isSyncing ? 'Syncing...' : 'Sync Recent Streams'}</span>
      </Button>
    </div>
  </div>

  {#if isEnriching || (enrichProgress > 0 && enrichProgress < 100)}
    <div class="space-y-1.5 pt-1">
      <ProgressBar value={enrichProgress} max={100} colorClass="bg-primary" heightClass="h-1.5" />
      <div class="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>{statusMessage || 'Processing enrichment batch...'}</span>
        <span>{enrichedCount}/{totalTargetCount} tracks</span>
      </div>
    </div>
  {:else if statusMessage}
    <div class="flex items-center gap-2 text-[11px] font-mono text-[#b8bb26] bg-[#b8bb26]/10 border border-[#b8bb26]/25 px-3 py-1.5 rounded-lg">
      <CheckCircle2 class="h-3.5 w-3.5 shrink-0" />
      <span>{statusMessage}</span>
    </div>
  {/if}

  {#if errorMessage}
    <div class="flex items-center gap-2 text-[11px] font-mono text-destructive bg-destructive/10 border border-destructive/25 px-3 py-1.5 rounded-lg">
      <WifiOff class="h-3.5 w-3.5 shrink-0" />
      <span>{errorMessage}</span>
    </div>
  {/if}
</GlassCard>
