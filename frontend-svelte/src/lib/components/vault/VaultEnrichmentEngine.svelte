<script lang="ts">
  import { CheckCircle2, RefreshCw, Sparkles, WifiOff } from 'lucide-svelte';
  import { ApiError, apiFetch, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    Badge,
    Button,
    M3Card,
    M3LoadingIndicator,
    M3Shape,
    M3WavyProgress
  } from '$lib/components/ui';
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

  export function syncRecent() {
    return handleSyncRecent();
  }

  export function enrichMetadata() {
    return handleEnrichMetadata();
  }

  async function handleSyncRecent() {
    if (isSyncing) return;
    isSyncing = true;
    errorMessage = null;
    statusMessage = 'Synchronizing recently played tracks from Spotify...';

    try {
      const res = await vaultApi.syncRecent(authStore.accessToken);
      statusMessage = res?.message || `Synchronized ${formatNumber(res?.synced || 0)} recent plays.`;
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
        statusMessage = 'Catalog artwork and previews are already up to date.';
        return;
      }

      totalTargetCount = ids.length;
      const CHUNK_SIZE = 50;
      const allEnriched: EnrichedTrackPayload[] = [];

      for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
        const chunk = ids.slice(i, i + CHUNK_SIZE);
        statusMessage = `Enriching tracks ${i + 1}-${Math.min(ids.length, i + chunk.length)} of ${ids.length}...`;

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
            accessToken: authStore.accessToken,
            body: JSON.stringify({
              album_image_url: imgUrl ?? null,
              audio_preview_url: previewUrl ?? null,
              needs_enrichment: 0
            })
          }).catch(() => {});

          // Also persist album cover art into D1 albums table so Top Albums & Album Deep Dive load instantly
          if (imgUrl && item.album?.name && item.artists?.[0]?.name) {
            await apiFetch('/api/vault/albums', {
              method: 'POST',
              accessToken: authStore.accessToken,
              body: JSON.stringify({
                name: item.album.name,
                artist: item.artists[0].name,
                imageUrl: imgUrl
              })
            }).catch(() => {});
          }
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
          : 'Metadata enrichment paused. Reconnect Spotify to refresh access.';
    } finally {
      isEnriching = false;
    }
  }
</script>

<M3Card variant="filled" radius="xl" padding="md" class="space-y-3">
  <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="sunny" size={42} tone="primary">
        <Sparkles class="h-4 w-4" />
      </M3Shape>
      <div class="space-y-0.5">
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="type-title-medium text-on-surface">
            Catalog Enrichment &amp; Recent Sync
          </h3>
          {#if userId}
            <Badge variant="muted" class="hidden sm:inline-flex px-2.5 py-0.5 text-[10px] normal-case tracking-normal">
              {userId}
            </Badge>
          {/if}
        </div>
        <p class="type-body-medium text-xs text-on-surface-variant">
          Fetch missing album covers and 30-second previews, or pull your latest Spotify plays.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2 shrink-0">
      <Button
        variant="tonal"
        size="sm"
        disabled={isEnriching || isSyncing}
        onclick={handleEnrichMetadata}
      >
        {#if isEnriching}
          <M3LoadingIndicator size="sm" contained={false} />
        {:else}
          <Sparkles class="h-3.5 w-3.5" />
        {/if}
        <span class="tabular-nums">{isEnriching ? `Enriching (${enrichProgress}%)` : 'Enrich Catalog'}</span>
      </Button>

      <Button
        variant="filled"
        size="sm"
        disabled={isSyncing || isEnriching}
        onclick={handleSyncRecent}
      >
        {#if isSyncing}
          <M3LoadingIndicator size="sm" contained={false} />
        {:else}
          <RefreshCw class="h-3.5 w-3.5" />
        {/if}
        <span>{isSyncing ? 'Syncing...' : 'Sync Recent Plays'}</span>
      </Button>
    </div>
  </div>

  {#if isEnriching || (enrichProgress > 0 && enrichProgress < 100)}
    <div class="space-y-2 pt-1">
      <M3WavyProgress
        value={enrichProgress}
        max={100}
        animated={true}
        height={12}
      />
      <div class="flex items-center justify-between text-[11px] text-on-surface-variant">
        <span>{statusMessage || 'Updating track artwork and previews...'}</span>
        <span class="tabular-nums font-medium">{enrichedCount}/{totalTargetCount} tracks</span>
      </div>
    </div>
  {:else if statusMessage}
    <div class="flex items-center gap-2 text-xs text-on-primary-container bg-primary-container/60 px-3.5 py-2.5 rounded-2xl">
      <CheckCircle2 class="h-4 w-4 shrink-0" />
      <span>{statusMessage}</span>
    </div>
  {/if}

  {#if errorMessage}
    <div class="flex items-center gap-2 text-xs text-on-error-container bg-error-container/70 px-3.5 py-2.5 rounded-2xl">
      <WifiOff class="h-4 w-4 shrink-0" />
      <span>{errorMessage}</span>
    </div>
  {/if}
</M3Card>
