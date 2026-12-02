<script lang="ts">
  import JSZip from 'jszip';
  import {
    AlertTriangle,
    ChevronDown,
    ChevronUp,
    Cloud,
    Database,
    ExternalLink,
    FileArchive,
    HelpCircle,
    Trash2,
    Upload
  } from 'lucide-svelte';
  import { ApiError, apiFetch, vaultApi } from '$lib/api/client';
  import { authStore } from '$lib/stores/auth.svelte';
  import { formatNumber } from '$lib/utils/format';
  import {
    parseSpotifyExportFiles,
    preprocessStreamingHistory,
    type RawSpotifyStreamRecord
  } from '$lib/utils/vault-preprocess';
  import {
    ApiErrorCard,
    Badge,
    Button,
    M3Card,
    M3LoadingIndicator,
    M3Shape,
    M3WavyProgress
  } from '$lib/components/ui';
  import { clearAnalyticsCache } from '$lib/components/vault-stats';
  import type { VaultStats } from '$lib/types';

  interface Props {
    userId?: string;
    hasExistingData?: boolean;
    onDataParsed?: (stats: VaultStats) => void;
    onVaultReset?: () => void;
  }

  let {
    userId = undefined,
    hasExistingData = false,
    onDataParsed,
    onVaultReset
  }: Props = $props();

  let effectiveUserId = $derived(
    userId || authStore.user?.id || authStore.user?.email || 'default-user'
  );

  let isDragActive = $state(false);
  let isProcessing = $state(false);
  let isResetting = $state(false);
  let confirmReset = $state(false);
  let progressText = $state('');
  let uploadProgress = $state(0);
  let errorDetails = $state<{ statusCode: number; error: string; message: string } | null>(null);
  let isCloudAvailable = $state<boolean | null>(null);
  let showTutorial = $state(false);
  let fileInputEl = $state<HTMLInputElement | null>(null);

  $effect(() => {
    let cancelled = false;
    vaultApi
      .getHealth()
      .then((res) => {
        if (!cancelled) isCloudAvailable = res?.status === 'ok';
      })
      .catch(() => {
        if (!cancelled) isCloudAvailable = false;
      });
    return () => {
      cancelled = true;
    };
  });

  async function extractWithFallback(files: File[]): Promise<RawSpotifyStreamRecord[]> {
    const primary = await parseSpotifyExportFiles(files);
    if (primary.length > 0) return primary;

    // Also inspect `endsong_*.json` inside ZIP archives if standard streaming_history names weren't matched
    const collected: RawSpotifyStreamRecord[] = [];
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith('.zip')) continue;
      const zip = await JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter((entry) => {
        const lower = entry.name.toLowerCase();
        return (
          !entry.dir &&
          lower.endsWith('.json') &&
          (lower.includes('endsong_') ||
            lower.includes('streaming_history') ||
            lower.includes('streaminghistory'))
        );
      });
      for (const entry of entries) {
        const text = await entry.async('text');
        try {
          const parsed = JSON.parse(text) as unknown;
          if (Array.isArray(parsed)) {
            collected.push(...(parsed as RawSpotifyStreamRecord[]));
          }
        } catch {
          // Skip malformed JSON chunk
        }
      }
    }
    return collected;
  }

  async function processFiles(files: File[]) {
    if (files.length === 0 || isProcessing) return;
    isProcessing = true;
    uploadProgress = 5;
    errorDetails = null;
    progressText = 'Reading and extracting your Spotify archive...';

    try {
      const rawRecords = await extractWithFallback(files);
      if (rawRecords.length === 0) {
        throw new Error(
          'No streaming history JSON records found. Drop your official Spotify Extended Streaming History .zip or Streaming_History_Audio_*.json files.'
        );
      }

      uploadProgress = 25;
      progressText = `Cleaning and deduplicating ${formatNumber(rawRecords.length)} plays...`;
      await new Promise((r) => setTimeout(r, 0));

      const processed = preprocessStreamingHistory(rawRecords);
      const { validPlays, catalogArtists, catalogAlbums } = processed;
      uploadProgress = 35;

      if (validPlays.length === 0) {
        throw new Error('Archive contained 0 valid music playback events.');
      }

      // Pre-ingestion check against existing D1 vault state
      progressText = 'Checking existing vault records to skip duplicates...';
      let existingCount = 0;
      let latestTimestamp = 0;
      try {
        const existingData = await vaultApi.getStats({ userId: effectiveUserId });
        existingCount = existingData?.totalPlays || 0;
        latestTimestamp =
          existingData?.lastPlayDate && existingData.lastPlayDate !== 'Unknown'
            ? new Date(existingData.lastPlayDate).getTime()
            : 0;
      } catch {
        // Proceed with full ingest if stats check fails
      }

      let playsToIngest = validPlays;
      if (existingCount > 0 && latestTimestamp > 0) {
        const genuinelyNewPlays = validPlays.filter((p) => p.timestamp > latestTimestamp);
        if (genuinelyNewPlays.length > 0) {
          progressText = `Found ${formatNumber(genuinelyNewPlays.length)} new plays (${formatNumber(existingCount)} already saved)...`;
          playsToIngest = genuinelyNewPlays;
        } else if (existingCount >= validPlays.length) {
          progressText = `All ${formatNumber(validPlays.length)} plays are already in your vault.`;
          uploadProgress = 90;
          playsToIngest = [];
        }
      }

      // Phase 1/3: Sync unique artists in 300-record chunks
      if (playsToIngest.length > 0 && catalogArtists.length > 0) {
        const ARTIST_CHUNK = 300;
        for (let i = 0; i < catalogArtists.length; i += ARTIST_CHUNK) {
          const batch = catalogArtists.slice(i, i + ARTIST_CHUNK);
          const currentCount = Math.min(catalogArtists.length, i + batch.length);
          progressText = `Step 1 of 3: Saving artists ${formatNumber(currentCount)} of ${formatNumber(catalogArtists.length)}...`;

          await apiFetch('/api/vault/catalog-sync', {
            method: 'POST',
            body: JSON.stringify({ artists: batch.map((a) => ({ name: a.name })) })
          }).catch(() => {});

          uploadProgress = Math.min(43, 35 + Math.round((currentCount / catalogArtists.length) * 8));
          await new Promise((r) => setTimeout(r, 10));
        }
      }

      // Phase 2/3: Sync unique albums in 300-record chunks
      if (playsToIngest.length > 0 && catalogAlbums.length > 0) {
        const ALBUM_CHUNK = 300;
        for (let i = 0; i < catalogAlbums.length; i += ALBUM_CHUNK) {
          const batch = catalogAlbums.slice(i, i + ALBUM_CHUNK);
          const currentCount = Math.min(catalogAlbums.length, i + batch.length);
          progressText = `Step 2 of 3: Saving albums ${formatNumber(currentCount)} of ${formatNumber(catalogAlbums.length)}...`;

          await apiFetch('/api/vault/catalog-sync', {
            method: 'POST',
            body: JSON.stringify({
              albums: batch.map((alb) => ({ id: alb.id, name: alb.name, artist: alb.artist }))
            })
          }).catch(() => {});

          uploadProgress = Math.min(50, 43 + Math.round((currentCount / catalogAlbums.length) * 7));
          await new Promise((r) => setTimeout(r, 10));
        }
      }

      // Phase 3/3: Batch ingest plays in 500-record chunks
      if (playsToIngest.length > 0) {
        const BATCH_SIZE = 500;
        const totalBatches = Math.ceil(playsToIngest.length / BATCH_SIZE);
        let completedPlays = 0;

        for (let b = 0; b < totalBatches; b++) {
          const chunk = playsToIngest.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
          await vaultApi.batchIngest({ userId: effectiveUserId, records: chunk });
          completedPlays += chunk.length;

          progressText = `Step 3 of 3: Saving play ${formatNumber(completedPlays)} of ${formatNumber(playsToIngest.length)} (${b + 1}/${totalBatches})...`;
          uploadProgress = Math.min(94, 50 + Math.round((completedPlays / playsToIngest.length) * 44));
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      progressText = 'Finalizing your listening totals...';
      uploadProgress = 96;
      clearAnalyticsCache();

      const summaryData = await vaultApi.getStats({ userId: effectiveUserId });
      await new Promise((r) => setTimeout(r, 140));
      const topArtists = await vaultApi.getTopArtists({
        userId: effectiveUserId,
        sortBy: 'ms',
        limit: 50
      });
      await new Promise((r) => setTimeout(r, 140));
      const topTracks = await vaultApi.getTopTracks({
        userId: effectiveUserId,
        sortBy: 'ms',
        limit: 50
      });

      uploadProgress = 100;
      progressText = 'Import complete! Opening your vault...';

      const summary: VaultStats = {
        totalPlays: summaryData?.totalPlays || validPlays.length,
        totalMsPlayed: summaryData?.totalMsPlayed || 0,
        firstPlayDate: summaryData?.firstPlayDate || new Date().toISOString(),
        lastPlayDate: summaryData?.lastPlayDate || new Date().toISOString(),
        userId: effectiveUserId,
        topArtists: Array.isArray(topArtists) ? topArtists : [],
        topTracks: Array.isArray(topTracks) ? topTracks : [],
        isDataInDatabase: true,
        storageTarget: 'cloudflare-d1-r2'
      };

      onDataParsed?.(summary);
    } catch (err) {
      if (err instanceof ApiError) {
        errorDetails = {
          statusCode: err.statusCode,
          error: (err.details.error as string) || 'Server Ingest Failed',
          message: err.message
        };
      } else {
        errorDetails = {
          statusCode: 500,
          error: 'Archive Processing Failed',
          message: err instanceof Error ? err.message : 'Failed to parse Spotify export archive.'
        };
      }
    } finally {
      isProcessing = false;
      progressText = '';
      uploadProgress = 0;
    }
  }

  async function handleResetVault() {
    if (isResetting) return;
    isResetting = true;
    errorDetails = null;
    try {
      await vaultApi.clearPlays(effectiveUserId);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(`spotify_vault_cached_session_${effectiveUserId}`);
        localStorage.removeItem('spotify_vault_cached_session');
      }
      clearAnalyticsCache();
      confirmReset = false;
      onVaultReset?.();
    } catch (err) {
      errorDetails = {
        statusCode: err instanceof ApiError ? err.statusCode : 500,
        error: 'Vault Reset Failed',
        message: err instanceof Error ? err.message : 'Failed to delete vault records.'
      };
    } finally {
      isResetting = false;
    }
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    isDragActive = false;
    if (isProcessing || !e.dataTransfer?.files?.length) return;
    void processFiles(Array.from(e.dataTransfer.files));
  }

  function handleFileSelect(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files?.length) {
      void processFiles(Array.from(input.files));
      input.value = '';
    }
  }
</script>

<div class="max-w-2xl mx-auto space-y-4">
  <M3Card variant="filled" radius="2xl" padding="lg" class="space-y-5">
    <div class="text-center space-y-3">
      <M3Shape shape="cookie9" size={60} tone="primary" class="mx-auto">
        <Database class="h-6 w-6" />
      </M3Shape>

      <h2 class="type-headline-small text-on-surface">
        Import Your Listening History
      </h2>
      <p class="type-body-medium text-on-surface-variant max-w-lg mx-auto">
        Drop your official <strong class="text-on-surface font-semibold">my_spotify_data.zip</strong> or streaming history JSON files. Everything is cleaned in your browser before saving to your private cloud archive.
      </p>

      <div class="pt-1 flex items-center justify-center gap-2 text-xs">
        {#if isCloudAvailable === true}
          <Badge variant="primary" class="px-3 py-1">
            <Cloud class="h-3 w-3" />
            <span>Cloud Vault Connected</span>
          </Badge>
        {:else}
          <Badge variant="muted" class="px-3 py-1">
            Archive Importer Ready
          </Badge>
        {/if}
      </div>
    </div>

    <!-- Expressive Tonal Dashed Dropzone -->
    <div
      role="button"
      tabindex="0"
      aria-label="Upload Spotify Extended Streaming History ZIP or JSON"
      ondragover={(e) => {
        e.preventDefault();
        isDragActive = true;
      }}
      ondragleave={() => (isDragActive = false)}
      ondrop={handleDrop}
      onclick={() => !isProcessing && fileInputEl?.click()}
      onkeydown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
          e.preventDefault();
          fileInputEl?.click();
        }
      }}
      class="border-2 border-dashed rounded-[32px] p-8 sm:p-10 text-center cursor-pointer transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex flex-col items-center justify-center gap-4 {isDragActive
        ? 'border-primary bg-primary-container/25 scale-[0.99]'
        : 'border-outline-variant/60 bg-surface-container-low hover:border-primary/70 hover:bg-surface-container-high'} {isProcessing
        ? 'pointer-events-none'
        : ''}"
    >
      <input
        bind:this={fileInputEl}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        multiple
        class="hidden"
        onchange={handleFileSelect}
      />

      {#if isProcessing}
        <div class="flex flex-col items-center gap-4 w-full max-w-sm mx-auto">
          <M3LoadingIndicator size="lg" contained />

          <span class="type-display-small tabular-nums text-primary">
            {uploadProgress}%
          </span>

          <M3WavyProgress
            value={uploadProgress}
            max={100}
            animated={true}
            height={14}
          />

          <div class="space-y-1 w-full text-center">
            <p class="type-label-large {uploadProgress >= 100 ? 'text-primary' : 'text-tertiary'}">
              {progressText}
            </p>
            <p class="type-label-medium text-on-surface-variant">
              {uploadProgress >= 100 ? 'Finalizing vault records' : 'Saving streams to your vault'}
            </p>
          </div>
        </div>
      {:else}
        <M3Shape shape="softBurst" size={64} tone={isDragActive ? 'primary' : 'surface'}>
          {#if isDragActive}
            <Upload class="h-7 w-7 animate-bounce" />
          {:else}
            <FileArchive class="h-7 w-7" />
          {/if}
        </M3Shape>
        <div class="space-y-1">
          <p class="type-title-medium text-on-surface">
            {isDragActive ? 'Drop your ZIP or JSON files here' : 'Drag & drop my_spotify_data.zip or JSON'}
          </p>
          <p class="type-body-medium text-xs text-on-surface-variant">
            or click to browse from your computer
          </p>
        </div>
        <Badge variant="secondary" class="px-4 py-1 text-[11px] normal-case tracking-normal">
          Supports Extended Streaming History archives
        </Badge>
      {/if}
    </div>

    {#if errorDetails}
      <ApiErrorCard
        statusCode={errorDetails.statusCode}
        error={errorDetails.error}
        message={errorDetails.message}
        endpoint="/api/vault/batch-ingest"
      />
    {/if}

    {#if hasExistingData}
      <div class="pt-4 border-t border-outline-variant/30 flex flex-wrap items-center justify-between gap-3">
        <span class="type-body-medium text-xs text-on-surface-variant">
          Need a clean slate? Clear all saved plays for this account.
        </span>

        {#if confirmReset}
          <div class="flex items-center gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={isResetting}
              onclick={handleResetVault}
            >
              {#if isResetting}
                <M3LoadingIndicator size="sm" contained={false} />
              {:else}
                <AlertTriangle class="h-3.5 w-3.5" />
              {/if}
              <span>{isResetting ? 'Clearing...' : 'Confirm Reset'}</span>
            </Button>
            <Button
              variant="tonal"
              size="sm"
              onclick={() => (confirmReset = false)}
            >
              Cancel
            </Button>
          </div>
        {:else}
          <Button
            variant="destructive"
            size="sm"
            onclick={() => (confirmReset = true)}
          >
            <Trash2 class="h-3.5 w-3.5" />
            <span>Delete / Reset Vault</span>
          </Button>
        {/if}
      </div>
    {/if}
  </M3Card>

  <!-- Interactive Step-by-Step Guide Card -->
  <M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden">
    <button
      type="button"
      onclick={() => (showTutorial = !showTutorial)}
      class="m3-state-layer w-full p-4 sm:p-5 flex items-center justify-between cursor-pointer hover:bg-surface-container-high transition-colors text-left"
    >
      <div class="flex items-center gap-2.5">
        <HelpCircle class="h-4 w-4 text-primary shrink-0" />
        <span class="type-title-medium text-xs sm:text-sm text-on-surface">
          Don&apos;t have your Spotify Data ZIP yet? (How to download)
        </span>
      </div>
      {#if showTutorial}
        <ChevronUp class="h-4 w-4 text-on-surface-variant shrink-0" />
      {:else}
        <ChevronDown class="h-4 w-4 text-on-surface-variant shrink-0" />
      {/if}
    </button>

    {#if showTutorial}
      <div class="p-4 sm:p-6 space-y-4 bg-surface-container-low text-xs">
        <div class="flex items-start gap-3">
          <span class="h-6 w-6 rounded-full bg-primary text-on-primary font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
            1
          </span>
          <div>
            <strong class="text-on-surface block">Open Spotify Privacy Page</strong>
            <span class="text-on-surface-variant text-xs block mt-0.5">
              Log in to your Spotify Account and open the Privacy &amp; Data Request settings.
            </span>
            <a
              href="https://www.spotify.com/account/privacy/"
              target="_blank"
              rel="noreferrer"
              class="inline-flex items-center gap-1.5 bg-primary text-on-primary font-semibold px-4 py-1.5 rounded-full mt-2.5 text-[11px] hover:opacity-90 transition-opacity"
            >
              <span>Open Spotify Privacy Settings</span>
              <ExternalLink class="h-3 w-3" />
            </a>
          </div>
        </div>

        <div class="flex items-start gap-3">
          <span class="h-6 w-6 rounded-full bg-primary text-on-primary font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
            2
          </span>
          <div>
            <strong class="text-on-surface block">Select &quot;Extended streaming history&quot;</strong>
            <span class="text-on-surface-variant text-xs block mt-0.5">
              Scroll down to Download your data and check Extended streaming history for complete timestamped audio logs.
            </span>
          </div>
        </div>

        <div class="flex items-start gap-3">
          <span class="h-6 w-6 rounded-full bg-primary text-on-primary font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
            3
          </span>
          <div>
            <strong class="text-on-surface block">Submit &amp; Confirm Email</strong>
            <span class="text-on-surface-variant text-xs block mt-0.5">
              Click Request data and confirm the verification link Spotify sends to your inbox.
            </span>
          </div>
        </div>

        <div class="flex items-start gap-3">
          <span class="h-6 w-6 rounded-full bg-primary text-on-primary font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
            4
          </span>
          <div>
            <strong class="text-on-surface block">Download my_spotify_data.zip</strong>
            <span class="text-on-surface-variant text-xs block mt-0.5">
              Download the archive once Spotify finishes preparing your export.
            </span>
          </div>
        </div>

        <div class="flex items-start gap-3">
          <span class="h-6 w-6 rounded-full bg-primary text-on-primary font-bold flex items-center justify-center shrink-0 text-xs tabular-nums">
            5
          </span>
          <div>
            <strong class="text-on-surface block">Drop Archive into Vault</strong>
            <span class="text-on-surface-variant text-xs block mt-0.5">
              Drag and drop the ZIP or JSON files above to explore your charts and personal insights.
            </span>
          </div>
        </div>
      </div>
    {/if}
  </M3Card>
</div>
