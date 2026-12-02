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

<GlassCard
  padding="md"
  class="rounded-[28px] bg-[#191d1a] border border-[#404942]/40 shadow-none backdrop-blur-none space-y-3"
>
  <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <div class="rounded-2xl p-2.5 bg-[#00522f] text-[#8afdb9] shrink-0">
        <Sparkles class="h-4 w-4" />
      </div>
      <div class="space-y-0.5">
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="text-sm sm:text-base font-bold tracking-tight text-[#e2e3df]">
            Vault Enrichment &amp; Live Sync Engine
          </h3>
          {#if userId}
            <Badge
              variant="muted"
              class="rounded-full bg-[#272c28] text-[#c0c9c0] border-[#404942]/50 font-mono text-[10px] hidden sm:inline-flex px-2.5 py-0.5"
            >
              ID: {userId}
            </Badge>
          {/if}
        </div>
        <p class="text-xs text-[#c0c9c0]">
          Hydrate missing album covers &amp; 30s audio previews or pull your latest Spotify streams into D1.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2 shrink-0">
      <Button
        variant="outline"
        size="sm"
        class="rounded-full bg-[#272c28] text-[#e2e3df] border-[#404942]/50 hover:bg-[#323733] px-4"
        disabled={isEnriching || isSyncing}
        onclick={handleEnrichMetadata}
      >
        {#if isEnriching}
          <Loader2 class="h-3.5 w-3.5 animate-spin text-[#6de09f]" />
        {:else}
          <Sparkles class="h-3.5 w-3.5 text-[#6de09f]" />
        {/if}
        <span>{isEnriching ? `Enriching (${enrichProgress}%)` : 'Enrich Metadata'}</span>
      </Button>

      <Button
        variant="primary"
        size="sm"
        class="rounded-full bg-[#6de09f] text-[#00391f] border-[#6de09f] hover:bg-[#8afdb9] font-semibold px-4"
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
      <ProgressBar
        value={enrichProgress}
        max={100}
        colorClass="bg-[#6de09f]"
        heightClass="h-2"
        class="bg-[#0c0f0d] rounded-full"
      />
      <div class="flex items-center justify-between text-[11px] text-[#c0c9c0]">
        <span>{statusMessage || 'Processing enrichment batch...'}</span>
        <span class="font-mono tabular-nums">{enrichedCount}/{totalTargetCount} tracks</span>
      </div>
    </div>
  {:else if statusMessage}
    <div class="flex items-center gap-2 text-xs text-[#8afdb9] bg-[#00522f]/45 border border-[#6de09f]/35 px-3.5 py-2 rounded-2xl">
      <CheckCircle2 class="h-4 w-4 shrink-0" />
      <span>{statusMessage}</span>
    </div>
  {/if}

  {#if errorMessage}
    <div class="flex items-center gap-2 text-xs text-[#ffb4ab] bg-[#ffb4ab]/10 border border-[#ffb4ab]/30 px-3.5 py-2 rounded-2xl">
      <WifiOff class="h-4 w-4 shrink-0" />
      <span>{errorMessage}</span>
    </div>
  {/if}
</GlassCard>
