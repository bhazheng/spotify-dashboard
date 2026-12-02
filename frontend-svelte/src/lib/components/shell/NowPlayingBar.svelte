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
  import { M3Shape, M3WavyProgress } from '$lib/components/ui';
  import { cn } from '$lib/utils/cn';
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
    class="fixed bottom-20 md:bottom-5 left-3 right-3 md:left-[calc(var(--m3-rail-w,88px)+1.5rem)] md:right-6 z-50 pointer-events-none flex justify-center transition-[left] duration-300 ease-[var(--md-sys-motion-spring-spatial)]"
  >
    <div
      class="pointer-events-auto w-full max-w-4xl bg-surface-container-high rounded-full shadow-[0_12px_36px_rgba(0,0,0,0.45)] px-3 sm:px-5 py-2.5 flex items-center justify-between gap-3 sm:gap-5"
    >
      <!-- Left: Cookie7 Album Art + Track Info -->
      <div class="flex items-center gap-3 min-w-0 flex-1 sm:max-w-[260px]">
        <div class="relative shrink-0">
          <M3Shape
            shape="cookie7"
            src={albumArt}
            alt={activeTrack.name}
            size={44}
            imgClass={cn(
              'transition-transform duration-500 ease-[var(--md-sys-motion-spring-spatial)]',
              isPlaying ? 'scale-105' : 'grayscale-30'
            )}
          />
          {#if isPlaying}
            <span
              class="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-primary ring-2 ring-surface-container-high animate-pulse"
              aria-hidden="true"
            ></span>
          {/if}
        </div>

        <div class="min-w-0 flex-1">
          <a
            href={activeTrack.external_urls?.spotify || '#'}
            target="_blank"
            rel="noreferrer"
            class="type-label-large text-on-surface hover:text-primary transition-colors block truncate leading-tight"
          >
            {activeTrack.name}
          </a>
          <p class="text-[11px] text-on-surface-variant truncate font-sans mt-0.5">
            {activeTrack.artists?.map((a) => a.name).join(', ')}
          </p>
        </div>
      </div>

      <!-- Center: M3 Expressive Playback Controls + Wavy Progress -->
      <div class="flex items-center gap-3 sm:gap-4 shrink-0 sm:flex-1 max-w-md">
        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            disabled={isPending}
            onclick={() => handleAction('previous')}
            title="Previous Track"
            aria-label="Previous Track"
            class="m3-state-layer text-on-surface-variant hover:text-on-surface h-9 w-9 rounded-full flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] disabled:opacity-40 hover:bg-surface-container-highest active:scale-90 cursor-pointer"
          >
            <SkipBack class="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={isPending}
            onclick={() => handleAction(isPlaying ? 'pause' : 'play')}
            title={isPlaying ? 'Pause Playback' : 'Resume Playback'}
            aria-label={isPlaying ? 'Pause Playback' : 'Resume Playback'}
            class={cn(
              'm3-state-layer bg-primary text-on-primary h-11 w-11 shadow-md transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-90 flex items-center justify-center disabled:opacity-40 cursor-pointer',
              isPlaying ? 'rounded-[14px]' : 'rounded-full'
            )}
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
            class="m3-state-layer text-on-surface-variant hover:text-on-surface h-9 w-9 rounded-full flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] disabled:opacity-40 hover:bg-surface-container-highest active:scale-90 cursor-pointer"
          >
            <SkipForward class="h-4 w-4" />
          </button>
        </div>

        <div class="hidden sm:flex items-center gap-2.5 flex-1 min-w-[140px] text-[10px] font-mono tabular-nums text-on-surface-variant">
          <span class="w-8 text-right font-semibold text-on-surface/85">
            {formatTime(currentProgressMs)}
          </span>
          <M3WavyProgress
            value={currentProgressMs}
            max={durationMs}
            animated={isPlaying}
            height={12}
            class="flex-1"
          />
          <span class="w-8">{formatTime(durationMs)}</span>
        </div>
      </div>

      <!-- Right: Active Device & Volume Pill -->
      <div class="hidden lg:flex items-center justify-end gap-2.5 shrink-0 text-xs font-sans text-on-surface-variant">
        {#if lastKnownPlayback.device}
          <div
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant"
            title="Streaming Device ({lastKnownPlayback.device.type || 'Active Device'})"
          >
            {#if lastKnownPlayback.device.type === 'Smartphone'}
              <Smartphone class="h-3.5 w-3.5 text-primary" />
            {:else if lastKnownPlayback.device.type === 'Speaker'}
              <Speaker class="h-3.5 w-3.5 text-primary" />
            {:else}
              <Laptop class="h-3.5 w-3.5 text-primary" />
            {/if}
            <span class="truncate max-w-[110px] text-[11px] font-medium">
              {lastKnownPlayback.device.name}
            </span>
          </div>
        {/if}

        {#if typeof lastKnownPlayback.device?.volume_percent === 'number'}
          <div class="flex items-center gap-1 text-[11px] shrink-0 font-mono tabular-nums font-semibold text-on-surface-variant">
            <Volume2 class="h-3.5 w-3.5 text-primary" />
            <span>{lastKnownPlayback.device.volume_percent}%</span>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
