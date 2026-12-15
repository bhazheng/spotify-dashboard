<script lang="ts">
  import { untrack } from 'svelte';
  import {
    Activity,
    CheckCircle2,
    Clock,
    FastForward,
    Laptop,
    Music,
    Play,
    Trophy,
    Zap
  } from 'lucide-svelte';
  import { spotifyApi } from '$lib/api/client';
  import { formatNumber } from '$lib/utils/format';
  import { ApiErrorCard, Badge, M3Card, M3Shape, Skeleton } from '$lib/components/ui';
  import type { BehaviorAnalytics, BehaviorTrackStat, DateRangeFilter } from '$lib/types';
  import { fetchChartMetric } from './analytics-cache';
  import { resolveM3EColor } from './m3e-palette';

  interface Props {
    data?: BehaviorAnalytics | null;
    loading?: boolean;
    error?: string | null;
    dateRange?: DateRangeFilter | null;
    userId?: string;
    autoFetch?: boolean;
    onRetry?: () => void;
    onSelectTrack?: (track: { name: string; artist: string; uri?: string }) => void;
  }

  let {
    data = undefined,
    loading = undefined,
    error = undefined,
    dateRange = null,
    userId = undefined,
    autoFetch = false,
    onRetry,
    onSelectTrack
  }: Props = $props();

  let hoveredReason = $state<number | null>(null);
  let hoveredPlatform = $state<number | null>(null);
  let hoveredDepth = $state<number | null>(null);
  let resolvedImages = $state<Record<string, string>>({});
  const requestedTracks = new Set<string>();

  let internalData = $state<BehaviorAnalytics | null>(null);
  let internalLoading = $state(false);
  let internalError = $state<string | null>(null);

  let effectiveData = $derived(data !== undefined ? data : internalData);
  let effectiveLoading = $derived(loading !== undefined ? loading : internalLoading);
  let effectiveError = $derived(error !== undefined ? error : internalError);

  let reasonData = $derived(effectiveData?.reasonData ?? []);
  let platformData = $derived(effectiveData?.platformData ?? []);
  let completionRate = $derived(effectiveData?.completionRate ?? 0);
  let skipDepthData = $derived(effectiveData?.skipDepthData ?? []);
  let startReasonData = $derived(effectiveData?.startReasonData ?? []);
  let topSkippedTracks = $derived(effectiveData?.topSkippedTracks ?? []);
  let topCompletedTracks = $derived(effectiveData?.topCompletedTracks ?? []);

  interface DonutSegment {
    name: string;
    value: number;
    color: string;
    pct: number;
    dashArray: string;
    dashOffset: number;
  }

  const RADIUS = 44;
  const CIRC = 2 * Math.PI * RADIUS;

  function buildDonutSegments(items: Array<{ name: string; value: number; color: string }>): DonutSegment[] {
    const total = items.reduce((acc, item) => acc + Math.max(0, item.value), 0);
    if (total <= 0) return [];
    let offset = 0;
    return items.map((item, idx) => {
      const val = Math.max(0, item.value);
      const frac = val / total;
      const len = frac * CIRC;
      const seg: DonutSegment = {
        name: item.name,
        value: val,
        color: resolveM3EColor(item.color, idx, item.name),
        pct: Math.round(frac * 100),
        dashArray: `${Math.max(0, len - 1.5)} ${CIRC}`,
        dashOffset: -offset
      };
      offset += len;
      return seg;
    });
  }

  function cleanLegendLabel(raw: string): string {
    return raw.replace(/\s*\([^)]*\)\s*/g, '').trim();
  }

  function shortDonutLabel(raw: string): string {
    const clean = cleanLegendLabel(raw);
    const lower = clean.toLowerCase();
    if (lower.includes('windows')) return 'Windows';
    if (lower.includes('macos')) return 'macOS';
    if (lower.includes('android')) return 'Android';
    if (lower.includes('ios')) return 'iOS';
    if (lower.includes('web')) return 'Web';
    if (lower.includes('smart tv')) return 'Cast / TV';
    if (lower.includes('paused')) return 'Paused';
    if (lower.includes('other')) return 'Other';
    return clean.split(' ')[0] || clean;
  }

  function formatDurationShort(ms: number): string {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  let reasonSegments = $derived(buildDonutSegments(reasonData));
  let platformSegments = $derived(buildDonutSegments(platformData));

  let depthTotal = $derived(
    skipDepthData.reduce((acc, item) => acc + Math.max(0, item.value), 0)
  );
  let depthSegments = $derived(
    skipDepthData.map((item, idx) => {
      const val = Math.max(0, item.value);
      const pct = depthTotal > 0 ? (val / depthTotal) * 100 : 0;
      return {
        name: item.name,
        value: val,
        pct,
        color: resolveM3EColor(item.color, idx, item.name)
      };
    })
  );
  let instantSkipStat = $derived(depthSegments[0] ?? null);

  let startTotal = $derived(
    startReasonData.reduce((acc, item) => acc + Math.max(0, item.value), 0)
  );
  let startRows = $derived(
    startReasonData.slice(0, 6).map((item, idx) => {
      const val = Math.max(0, item.value);
      const pct = startTotal > 0 ? (val / startTotal) * 100 : 0;
      return {
        name: cleanLegendLabel(item.name),
        rawName: item.name,
        value: val,
        pct,
        color: resolveM3EColor(item.color, idx, item.name)
      };
    })
  );

  let maxSkippedMetric = $derived(Math.max(1, ...topSkippedTracks.map((t) => t.skips)));
  let maxCompletedMetric = $derived(Math.max(1, ...topCompletedTracks.map((t) => t.completions)));

  async function loadStandalone() {
    internalLoading = true;
    internalError = null;
    try {
      internalData = await fetchChartMetric<BehaviorAnalytics>('behavior', { userId, dateRange });
    } catch (err) {
      internalError = err instanceof Error ? err.message : 'Failed to load behavior data';
    } finally {
      internalLoading = false;
    }
  }

  $effect(() => {
    const shouldFetch = autoFetch && data === undefined;
    const uid = userId;
    const start = dateRange?.start;
    const end = dateRange?.end;
    if (shouldFetch) {
      untrack(() => {
        void uid;
        void start;
        void end;
        void loadStandalone();
      });
    }
  });

  function handleRetry() {
    if (onRetry) {
      onRetry();
    } else if (autoFetch) {
      void loadStandalone();
    }
  }

  function handleSelectTrack(track: BehaviorTrackStat) {
    onSelectTrack?.({
      name: track.name,
      artist: track.artist,
      uri: track.uri || undefined
    });
  }

  function trackImageKey(track: BehaviorTrackStat): string {
    return track.uri || `${track.artist}:::${track.name}`;
  }

  function resolveTrackImage(track: BehaviorTrackStat): string | null {
    return track.albumImageUrl || resolvedImages[trackImageKey(track)] || null;
  }

  async function hydrateTrackArtwork(track: BehaviorTrackStat, idx: number) {
    const key = trackImageKey(track);
    if (track.albumImageUrl || resolvedImages[key] || requestedTracks.has(key)) {
      return;
    }
    requestedTracks.add(key);

    await new Promise((r) => setTimeout(r, 150 + idx * 120));

    try {
      const cleanId = (track.uri || '').replace('spotify:track:', '').trim();
      const params =
        cleanId.length === 22 && !cleanId.startsWith('local:')
          ? { id: cleanId }
          : { track: track.name, artist: track.artist };

      const payload = await spotifyApi.getTrackPreview(params);
      if (payload?.albumImageUrl) {
        resolvedImages = {
          ...resolvedImages,
          [key]: payload.albumImageUrl
        };
      }
    } catch {
      // keep music-icon fallback silently
    }
  }

  function observeArtwork(node: HTMLElement, params: { track: BehaviorTrackStat; idx: number }) {
    if (params.track.albumImageUrl || resolvedImages[trackImageKey(params.track)]) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void hydrateTrackArtwork(params.track, params.idx);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return {
      destroy() {
        observer.disconnect();
      }
    };
  }
</script>

<M3Card variant="filled" radius="xl" padding="none" class="overflow-hidden h-full flex flex-col justify-between">
  <!-- Header -->
  <div class="p-5 sm:p-6 pb-4 bg-surface-container-low flex flex-wrap items-center justify-between gap-3">
    <div class="flex items-start gap-3">
      <M3Shape shape="cookie4" size={44} tone="tertiary">
        <Activity class="h-4 w-4" />
      </M3Shape>
      <div>
        <h3 class="type-title-large text-on-surface">
          Listening Behavior, Skip Depth &amp; Top 10
        </h3>
        <p class="type-body-medium text-xs text-on-surface-variant mt-0.5">
          Completion habits, instant-skip spectrum (&lt;10s), start triggers, devices, and Top 10 track leaderboards.
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Badge variant="primary" class="px-3 py-1 text-[11px] tabular-nums">
        <CheckCircle2 class="h-3 w-3" />
        <span>{completionRate.toFixed(1)}% Completed</span>
      </Badge>
      {#if instantSkipStat && instantSkipStat.value > 0}
        <Badge variant="destructive" class="px-3 py-1 text-[11px] tabular-nums">
          <Zap class="h-3 w-3" />
          <span>{formatNumber(instantSkipStat.value)} Instant Skips ({instantSkipStat.pct.toFixed(1)}%)</span>
        </Badge>
      {/if}
    </div>
  </div>

  <div class="p-4 sm:p-6 flex-1 flex flex-col gap-5">
    {#if effectiveError}
      <ApiErrorCard
        statusCode={500}
        error="Behavior Breakdown Failed"
        message={effectiveError}
        endpoint="/api/vault/analytics/behavior"
        onRetry={handleRetry}
      />
    {:else if effectiveLoading}
      <div class="space-y-4">
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton class="h-56 w-full rounded-[20px]" />
          <Skeleton class="h-56 w-full rounded-[20px]" />
          <Skeleton class="h-56 w-full rounded-[20px]" />
        </div>
        <Skeleton class="h-24 w-full rounded-[20px]" />
        <Skeleton class="h-64 w-full rounded-[20px]" />
      </div>
    {:else if reasonSegments.length > 0 || platformSegments.length > 0}
      <!-- Row 1: 3 Visual Analytics Cards (End Reasons, Hardware, Start Triggers) -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <!-- Card 1: End Reasons Donut -->
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex flex-col items-center space-y-3">
          <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
            <FastForward class="h-3.5 w-3.5 text-error" />
            <span>End Reasons (Skip Rate)</span>
          </span>

          <div class="relative w-36 h-36 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Track end reasons distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--md-sys-color-surface-container-highest)" stroke-width="14" />
              {#each reasonSegments as seg, idx (seg.name)}
                <circle
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width={hoveredReason === idx ? 16 : 14}
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                  class="cursor-pointer transition-all duration-150"
                  role="button"
                  tabindex="0"
                  aria-label="{seg.name}: {seg.pct}%"
                  onmouseenter={() => (hoveredReason = idx)}
                  onmouseleave={() => (hoveredReason = null)}
                  onfocus={() => (hoveredReason = idx)}
                  onblur={() => (hoveredReason = null)}
                />
              {/each}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              {#if hoveredReason !== null && reasonSegments[hoveredReason]}
                <span class="text-base font-bold tabular-nums text-on-surface leading-tight">{reasonSegments[hoveredReason].pct}%</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[78px]">
                  {shortDonutLabel(reasonSegments[hoveredReason].name)}
                </span>
              {:else}
                <span class="text-base font-bold tabular-nums text-primary leading-tight">{completionRate.toFixed(0)}%</span>
                <span class="text-[10px] text-on-surface-variant">Completed</span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1.5 text-[11px]">
            {#each reasonSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-full transition-colors {hoveredReason === idx ? 'bg-surface-container-highest text-on-surface' : 'text-on-surface-variant'}">
                <span class="flex items-center gap-1.5 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate" title={seg.name}>{cleanLegendLabel(seg.name)}</span>
                </span>
                <span class="tabular-nums font-bold shrink-0 text-on-surface">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </M3Card>

        <!-- Card 2: Hardware & Platform Donut -->
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex flex-col items-center space-y-3">
          <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
            <Laptop class="h-3.5 w-3.5 text-secondary" />
            <span>Hardware &amp; Platform</span>
          </span>

          <div class="relative w-36 h-36 flex items-center justify-center">
            <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" role="img" aria-label="Listening platform distribution">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--md-sys-color-surface-container-highest)" stroke-width="14" />
              {#each platformSegments as seg, idx (seg.name)}
                <circle
                  cx="60"
                  cy="60"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width={hoveredPlatform === idx ? 16 : 14}
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                  class="cursor-pointer transition-all duration-150"
                  role="button"
                  tabindex="0"
                  aria-label="{seg.name}: {seg.pct}%"
                  onmouseenter={() => (hoveredPlatform = idx)}
                  onmouseleave={() => (hoveredPlatform = null)}
                  onfocus={() => (hoveredPlatform = idx)}
                  onblur={() => (hoveredPlatform = null)}
                />
              {/each}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              {#if hoveredPlatform !== null && platformSegments[hoveredPlatform]}
                <span class="text-base font-bold tabular-nums text-on-surface leading-tight">{platformSegments[hoveredPlatform].pct}%</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[78px]">
                  {shortDonutLabel(platformSegments[hoveredPlatform].name)}
                </span>
              {:else if platformSegments[0]}
                <span class="text-base font-bold tabular-nums text-secondary leading-tight">{platformSegments[0].pct}%</span>
                <span class="text-[10px] text-on-surface-variant truncate max-w-[78px]">
                  {shortDonutLabel(platformSegments[0].name)}
                </span>
              {/if}
            </div>
          </div>

          <div class="w-full space-y-1.5 text-[11px]">
            {#each platformSegments as seg, idx (seg.name)}
              <div class="flex items-center justify-between gap-2 px-2.5 py-1 rounded-full transition-colors {hoveredPlatform === idx ? 'bg-surface-container-highest text-on-surface' : 'text-on-surface-variant'}">
                <span class="flex items-center gap-1.5 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate" title={seg.name}>{seg.name}</span>
                </span>
                <span class="tabular-nums font-bold shrink-0 text-on-surface">{seg.pct}% ({formatNumber(seg.value)})</span>
              </div>
            {/each}
          </div>
        </M3Card>

        <!-- Card 3: Playback Start Triggers Horizontal Bar Chart -->
        <M3Card variant="elevated" radius="lg" padding="sm" class="flex flex-col justify-between space-y-3 md:col-span-2 lg:col-span-1">
          <div class="flex items-center justify-between gap-2">
            <span class="type-label-medium text-on-surface-variant flex items-center gap-1.5">
              <Play class="h-3.5 w-3.5 text-primary" />
              <span>How Tracks Start</span>
            </span>
            <span class="text-[10px] font-mono tabular-nums text-on-surface-variant">
              {formatNumber(startTotal)} triggers
            </span>
          </div>

          {#if startRows.length > 0}
            <div class="flex-1 flex flex-col justify-center space-y-2.5">
              {#each startRows as row (row.rawName)}
                <div class="space-y-1">
                  <div class="flex items-center justify-between gap-2 text-[11px]">
                    <span class="truncate text-on-surface font-medium" title={row.rawName}>{row.name}</span>
                    <span class="font-mono tabular-nums text-on-surface-variant shrink-0">
                      <strong class="text-on-surface">{row.pct.toFixed(1)}%</strong> · {formatNumber(row.value)}
                    </span>
                  </div>
                  <div class="h-2.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                    <div
                      class="h-full rounded-full transition-all duration-300"
                      style:width="{Math.max(2, row.pct)}%"
                      style:background-color={row.color}
                    ></div>
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            <div class="flex-1 flex items-center justify-center text-xs text-on-surface-variant">
              No start-trigger telemetry recorded.
            </div>
          {/if}
        </M3Card>
      </div>

      <!-- Row 2: Listen Depth & Instant-Skip Spectrum (Proportional Stacked Bar) -->
      {#if depthSegments.length > 0 && depthTotal > 0}
        <M3Card variant="elevated" radius="lg" padding="md" class="space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Zap class="h-4 w-4 text-tertiary" />
              <span class="type-title-small text-on-surface">Listen Depth &amp; Instant-Skip Spectrum</span>
            </div>
            <span class="text-[11px] font-mono tabular-nums text-on-surface-variant">
              {formatNumber(depthTotal)} total streams analyzed
            </span>
          </div>

          <!-- Proportional Stacked Pill Bar -->
          <div
            class="h-5 w-full rounded-full overflow-hidden bg-surface-container-highest flex gap-0.5 p-0.5"
            role="img"
            aria-label="Listen depth distribution across instant skip, early skip, partial listen, and full listen"
          >
            {#each depthSegments as seg, idx (seg.name)}
              {#if seg.pct > 0}
                <button
                  type="button"
                  aria-label="{seg.name}: {seg.pct.toFixed(1)}% ({formatNumber(seg.value)} plays)"
                  onmouseenter={() => (hoveredDepth = idx)}
                  onmouseleave={() => (hoveredDepth = null)}
                  onfocus={() => (hoveredDepth = idx)}
                  onblur={() => (hoveredDepth = null)}
                  style:width="{Math.max(seg.pct, 1.5)}%"
                  style:background-color={seg.color}
                  class="h-full first:rounded-l-full last:rounded-r-full transition-all duration-200 cursor-pointer {hoveredDepth !== null && hoveredDepth !== idx ? 'opacity-40' : 'opacity-100'}"
                ></button>
              {/if}
            {/each}
          </div>

          <!-- 4 Depth Breakdown Stat Tiles -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {#each depthSegments as seg, idx (seg.name)}
              <div
                role="presentation"
                onmouseenter={() => (hoveredDepth = idx)}
                onmouseleave={() => (hoveredDepth = null)}
                class="rounded-[16px] px-3.5 py-2.5 transition-colors border {hoveredDepth === idx ? 'bg-surface-container-highest border-outline' : 'bg-surface-container-low border-outline-variant/40'}"
              >
                <div class="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style:background-color={seg.color}></span>
                  <span class="truncate font-medium">{seg.name}</span>
                </div>
                <div class="mt-1 flex items-baseline justify-between gap-2">
                  <span class="type-title-medium font-mono tabular-nums text-on-surface">
                    {seg.pct.toFixed(1)}%
                  </span>
                  <span class="text-[11px] font-mono tabular-nums text-on-surface-variant">
                    {formatNumber(seg.value)}
                  </span>
                </div>
              </div>
            {/each}
          </div>
        </M3Card>
      {/if}

      <!-- Row 3: Side-by-Side Scrollable Top 10 Behavior Leaderboards -->
      {#if topSkippedTracks.length > 0 || topCompletedTracks.length > 0}
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- Left: Top 10 Most Skipped Tracks -->
          <M3Card variant="elevated" radius="lg" padding="md" class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <FastForward class="h-4 w-4 text-error shrink-0" />
                <div class="min-w-0">
                  <h4 class="type-title-medium text-on-surface truncate">
                    Top 10 Most Skipped Tracks
                  </h4>
                  <p class="text-[11px] text-on-surface-variant truncate">
                    Ranked by skips (inner bar shows &lt;10s instant skips).
                  </p>
                </div>
              </div>
              <Badge variant="destructive" class="px-2.5 py-0.5 text-[10px] tabular-nums shrink-0">
                {topSkippedTracks.length} Tracks
              </Badge>
            </div>

            {#if topSkippedTracks.length > 0}
              <div class="max-h-[420px] overflow-y-auto pr-1 space-y-2">
                {#each topSkippedTracks as track, idx (track.uri + '-skipped')}
                  {@const barPct = Math.max(4, (track.skips / maxSkippedMetric) * 100)}
                  {@const instantPct =
                    track.skips > 0 ? Math.min(100, (track.instantSkips / track.skips) * 100) : 0}
                  {@const coverUrl = resolveTrackImage(track)}
                  <button
                    type="button"
                    use:observeArtwork={{ track, idx }}
                    onclick={() => handleSelectTrack(track)}
                    class="w-full group text-left rounded-[16px] p-2.5 bg-surface-container-low hover:bg-surface-container-high border border-outline-variant/35 hover:border-outline transition-all duration-200 flex flex-col gap-2 cursor-pointer"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span
                        class="w-6 text-center text-xs font-mono font-bold tabular-nums shrink-0 {idx < 3 ? 'text-error' : 'text-on-surface-variant'}"
                      >
                        #{idx + 1}
                      </span>

                      {#if coverUrl}
                        <img
                          src={coverUrl}
                          alt="{track.name} cover"
                          loading="lazy"
                          class="w-10 h-10 rounded-[10px] object-cover shrink-0 bg-surface-container-highest"
                        />
                      {:else}
                        <div class="w-10 h-10 rounded-[10px] bg-surface-container-highest flex items-center justify-center shrink-0 text-on-surface-variant">
                          <Music class="h-4 w-4" />
                        </div>
                      {/if}

                      <div class="min-w-0 flex-1">
                        <div class="text-sm font-semibold text-on-surface truncate group-hover:text-error transition-colors">
                          {track.name}
                        </div>
                        <div class="text-xs text-on-surface-variant truncate">
                          {track.artist}
                        </div>
                      </div>

                      <div class="text-right shrink-0">
                        <div class="text-sm font-mono font-bold tabular-nums text-error">
                          {formatNumber(track.skips)}
                          <span class="text-[10px] font-normal text-on-surface-variant">
                            / {formatNumber(track.totalPlays)}
                          </span>
                        </div>
                        <div class="text-[10px] font-mono tabular-nums text-on-surface-variant flex items-center justify-end gap-1.5">
                          <span>{track.skipRate}% skip</span>
                          <span>·</span>
                          <span class="inline-flex items-center gap-0.5">
                            <Clock class="h-2.5 w-2.5" />
                            {formatDurationShort(track.avgMsPlayed)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 pl-8">
                      <div class="flex-1 h-2 rounded-full bg-surface-container-highest overflow-hidden">
                        <div
                          class="h-full rounded-full relative overflow-hidden transition-all duration-300"
                          style:width="{barPct}%"
                          style:background-color="#ffb599"
                        >
                          {#if instantPct > 0}
                            <div
                              class="h-full rounded-l-full"
                              style:width="{instantPct}%"
                              style:background-color="#ffb4ab"
                            ></div>
                          {/if}
                        </div>
                      </div>
                      {#if track.instantSkips > 0}
                        <span class="text-[10px] font-mono tabular-nums text-error shrink-0">
                          {formatNumber(track.instantSkips)} &lt;10s
                        </span>
                      {/if}
                    </div>
                  </button>
                {/each}
              </div>
            {:else}
              <div class="h-32 flex items-center justify-center text-xs text-on-surface-variant">
                No skipped tracks in this range.
              </div>
            {/if}
          </M3Card>

          <!-- Right: Top 10 Most Completed Tracks -->
          <M3Card variant="elevated" radius="lg" padding="md" class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <Trophy class="h-4 w-4 text-primary shrink-0" />
                <div class="min-w-0">
                  <h4 class="type-title-medium text-on-surface truncate">
                    Top 10 Most Completed Tracks
                  </h4>
                  <p class="text-[11px] text-on-surface-variant truncate">
                    Tracks you consistently play through to completion.
                  </p>
                </div>
              </div>
              <Badge variant="primary" class="px-2.5 py-0.5 text-[10px] tabular-nums shrink-0">
                {topCompletedTracks.length} Tracks
              </Badge>
            </div>

            {#if topCompletedTracks.length > 0}
              <div class="max-h-[420px] overflow-y-auto pr-1 space-y-2">
                {#each topCompletedTracks as track, idx (track.uri + '-completed')}
                  {@const barPct = Math.max(4, (track.completions / maxCompletedMetric) * 100)}
                  {@const coverUrl = resolveTrackImage(track)}
                  <button
                    type="button"
                    use:observeArtwork={{ track, idx }}
                    onclick={() => handleSelectTrack(track)}
                    class="w-full group text-left rounded-[16px] p-2.5 bg-surface-container-low hover:bg-surface-container-high border border-outline-variant/35 hover:border-outline transition-all duration-200 flex flex-col gap-2 cursor-pointer"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span
                        class="w-6 text-center text-xs font-mono font-bold tabular-nums shrink-0 {idx < 3 ? 'text-primary' : 'text-on-surface-variant'}"
                      >
                        #{idx + 1}
                      </span>

                      {#if coverUrl}
                        <img
                          src={coverUrl}
                          alt="{track.name} cover"
                          loading="lazy"
                          class="w-10 h-10 rounded-[10px] object-cover shrink-0 bg-surface-container-highest"
                        />
                      {:else}
                        <div class="w-10 h-10 rounded-[10px] bg-surface-container-highest flex items-center justify-center shrink-0 text-on-surface-variant">
                          <Music class="h-4 w-4" />
                        </div>
                      {/if}

                      <div class="min-w-0 flex-1">
                        <div class="text-sm font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                          {track.name}
                        </div>
                        <div class="text-xs text-on-surface-variant truncate">
                          {track.artist}
                        </div>
                      </div>

                      <div class="text-right shrink-0">
                        <div class="text-sm font-mono font-bold tabular-nums text-primary">
                          {formatNumber(track.completions)}
                          <span class="text-[10px] font-normal text-on-surface-variant">
                            / {formatNumber(track.totalPlays)}
                          </span>
                        </div>
                        <div class="text-[10px] font-mono tabular-nums text-on-surface-variant flex items-center justify-end gap-1.5">
                          <span>{track.completionRate}% done</span>
                          <span>·</span>
                          <span class="inline-flex items-center gap-0.5">
                            <Clock class="h-2.5 w-2.5" />
                            {formatDurationShort(track.avgMsPlayed)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 pl-8">
                      <div class="flex-1 h-2 rounded-full bg-surface-container-highest overflow-hidden">
                        <div
                          class="h-full rounded-full transition-all duration-300"
                          style:width="{barPct}%"
                          style:background-color="#6de09f"
                        ></div>
                      </div>
                    </div>
                  </button>
                {/each}
              </div>
            {:else}
              <div class="h-32 flex items-center justify-center text-xs text-on-surface-variant">
                No completed tracks in this range.
              </div>
            {/if}
          </M3Card>
        </div>
      {/if}
    {:else}
      <div class="h-44 flex items-center justify-center text-xs text-on-surface-variant">
        No listening behavior data available for this range.
      </div>
    {/if}
  </div>
</M3Card>
