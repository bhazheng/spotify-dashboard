<script lang="ts">
  import {
    Laptop,
    Pause,
    Play,
    SkipBack,
    SkipForward,
    Smartphone,
    Speaker,
    Volume2
  } from 'lucide-svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { spotifyApi } from '$lib/api/client';
  import { formatTime } from '$lib/utils/format';
  import { Badge, ProgressBar } from '$lib/components/ui';
  import type { SpotifyPlaybackState } from '$lib/types';

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300';

  let lastKnownPlayback = $state<SpotifyPlaybackState | null>(null);
  let isPending = $state(false);
  let currentProgressMs = $state(0);
  let lastSyncTime = Date.now();
  let serverProgressBase = 0;

  async function refreshPlayback() {
    if (!authStore.authenticated) return;
    const state = await spotifyApi.getPlaybackState(authStore.accessToken);
    if (state?.item) {
      lastKnownPlayback = state;
      serverProgressBase = state.progress_ms || 0;
      currentProgressMs = serverProgressBase;
      lastSyncTime = Date.now();
    }
  }

  $effect(() => {
    if (!authStore.authenticated) {
      lastKnownPlayback = null;
      return;
    }

    refreshPlayback();
    const poll = setInterval(refreshPlayback, 5000);
    return () => clearInterval(poll);
  });

  let activeTrack = $derived(lastKnownPlayback?.item ?? null);
  let isPlaying = $derived(lastKnownPlayback?.is_playing ?? false);
  let durationMs = $derived(activeTrack?.duration_ms || 1);

  $effect(() => {
    if (!isPlaying || !activeTrack) return;
    const timer = setInterval(() => {
      const elapsed = Date.now() - lastSyncTime;
      currentProgressMs = Math.min(durationMs, serverProgressBase + elapsed);
    }, 200);
    return () => clearInterval(timer);
  });

  async function handleAction(action: 'play' | 'pause' | 'next' | 'previous') {
    if (isPending) return;
    isPending = true;
    try {
      await spotifyApi.controlPlayback(action, authStore.accessToken);
      setTimeout(refreshPlayback, 300);
    } finally {
      isPending = false;
    }
  }

  let albumArt = $derived(activeTrack?.album?.images?.[0]?.url || FALLBACK_ART);
</script>

{#if lastKnownPlayback && activeTrack}
  <div
    class="fixed bottom-3 sm:bottom-4 left-0 right-0 z-50 px-2.5 sm:px-6 lg:px-8 max-w-6xl mx-auto pointer-events-none"
  >
    <div
      class="bg-surface-container-high border border-outline-variant/60 shadow-[0_16px_40px_rgba(0,0,0,0.5)] pointer-events-auto rounded-[28px] overflow-hidden p-2.5 sm:p-3.5"
    >
      <div class="flex items-center justify-between gap-3 sm:gap-4">
        <!-- Left: Track Info & Album Art -->
        <div class="flex items-center gap-3 flex-1 min-w-0 sm:max-w-xs md:max-w-sm">
          <div
            class="relative h-11 w-11 sm:h-12 sm:w-12 rounded-2xl overflow-hidden shrink-0 border border-outline-variant/50 bg-surface-container shadow-sm"
          >
            <img
              src={albumArt}
              alt={activeTrack.name}
              class="h-full w-full object-cover transition-transform duration-300 ease-[var(--md-sys-motion-emphasized)] {isPlaying
                ? 'scale-105'
                : 'grayscale-30'}"
            />
            {#if isPlaying}
              <div class="absolute inset-0 bg-black/45 flex items-center justify-center">
                <div class="flex items-end gap-0.5 h-3.5">
                  <span class="w-0.5 bg-primary animate-eq-1"></span>
                  <span class="w-0.5 bg-primary animate-eq-2"></span>
                  <span class="w-0.5 bg-primary animate-eq-3"></span>
                  <span class="w-0.5 bg-primary animate-eq-4"></span>
                </div>
              </div>
            {/if}
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <a
                href={activeTrack.external_urls?.spotify || '#'}
                target="_blank"
                rel="noreferrer"
                class="text-xs sm:text-sm font-heading font-bold truncate leading-tight hover:text-primary transition-colors text-on-surface"
              >
                {activeTrack.name}
              </a>
              <Badge variant={isPlaying ? 'primary' : 'muted'} class="text-[8px] sm:text-[9px]">
                {isPlaying ? 'LIVE' : 'PAUSED'}
              </Badge>
            </div>
            <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5">
              {activeTrack.artists?.map((a) => a.name).join(', ')}
            </p>
          </div>
        </div>

        <!-- Middle: Controls & Smooth Progress Bar -->
        <div class="flex flex-col items-center gap-1.5 shrink-0 sm:flex-1 max-w-[280px] sm:max-w-md">
          <div class="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              disabled={isPending}
              onclick={() => handleAction('previous')}
              title="Previous Track"
              aria-label="Previous Track"
              class="text-on-surface-variant hover:text-on-surface h-8 w-8 rounded-full flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] disabled:opacity-40 hover:bg-surface-container-highest active:scale-90 cursor-pointer"
            >
              <SkipBack class="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={isPending}
              onclick={() => handleAction(isPlaying ? 'pause' : 'play')}
              title={isPlaying ? 'Pause Playback' : 'Resume Playback'}
              aria-label={isPlaying ? 'Pause Playback' : 'Resume Playback'}
              class="bg-primary text-on-primary hover:brightness-105 h-10 w-10 rounded-full hover:rounded-[14px] active:rounded-[12px] shadow-md transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-90 flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              {#if isPlaying}
                <Pause class="h-4 w-4" />
              {:else}
                <Play class="h-4 w-4 ml-0.5" />
              {/if}
            </button>

            <button
              type="button"
              disabled={isPending}
              onclick={() => handleAction('next')}
              title="Next Track"
              aria-label="Next Track"
              class="text-on-surface-variant hover:text-on-surface h-8 w-8 rounded-full flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] disabled:opacity-40 hover:bg-surface-container-highest active:scale-90 cursor-pointer"
            >
              <SkipForward class="h-4 w-4" />
            </button>
          </div>

          <div
            class="w-full hidden sm:flex items-center gap-2.5 text-[10px] font-mono tabular-nums text-on-surface-variant"
          >
            <span class="w-8 text-right font-semibold text-on-surface/85">
              {formatTime(currentProgressMs)}
            </span>
            <ProgressBar value={currentProgressMs} max={durationMs} class="flex-1" />
            <span class="w-8">{formatTime(durationMs)}</span>
          </div>
        </div>

        <!-- Right: Device & Volume info -->
        <div
          class="hidden md:flex items-center justify-end gap-3 sm:w-1/3 text-xs font-sans text-on-surface-variant"
        >
          {#if lastKnownPlayback.device}
            <div
              class="flex items-center gap-1.5 border border-outline-variant/50 px-3 py-1.5 rounded-full bg-surface-container hover:border-primary/40 transition-colors"
              title="Streaming Device ({lastKnownPlayback.device.type || 'Active Device'})"
            >
              {#if lastKnownPlayback.device.type === 'Smartphone'}
                <Smartphone class="h-3.5 w-3.5 text-primary" />
              {:else if lastKnownPlayback.device.type === 'Speaker'}
                <Speaker class="h-3.5 w-3.5 text-primary" />
              {:else}
                <Laptop class="h-3.5 w-3.5 text-primary" />
              {/if}
              <span class="truncate max-w-[100px] lg:max-w-[140px] text-[11px] font-medium">
                {lastKnownPlayback.device.name}
              </span>
            </div>
          {/if}
          {#if typeof lastKnownPlayback.device?.volume_percent === 'number'}
            <div class="flex items-center gap-1.5 text-[11px] shrink-0 font-mono tabular-nums font-semibold text-on-surface-variant">
              <Volume2 class="h-3.5 w-3.5 text-primary" />
              <span>{lastKnownPlayback.device.volume_percent}%</span>
            </div>
          {/if}
        </div>
      </div>

      <!-- Mobile Progress Bar -->
      <div class="w-full sm:hidden pt-2">
        <ProgressBar value={currentProgressMs} max={durationMs} heightClass="h-1" />
      </div>
    </div>
  </div>
{/if}
