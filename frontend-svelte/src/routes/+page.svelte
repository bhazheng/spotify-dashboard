<script lang="ts">
  import {
    Activity,
    ArrowUpRight,
    AudioWaveform,
    BrainCircuit,
    Database,
    Disc3,
    Headphones,
    LogIn,
    Radio,
    ShieldCheck,
    Sparkles
  } from 'lucide-svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { audioStore } from '$lib/stores/audio.svelte';
  import { Button, M3Card, M3Chip, M3Shape } from '$lib/components/ui';
  import {
    GenreCloud,
    HistoryAndPlaylists,
    LibraryAndSaved,
    LivePopularityMatrix,
    LiveTasteRadar,
    RecommendationsView,
    SpotifySearchBox,
    TopArtists,
    TopTracks,
    UserProfileCard
  } from '$lib/components/live';

  const HERO_FEATURES = [
    { label: 'Live Audio Telemetry', icon: Activity },
    { label: '10-Year D1 Vault', icon: Database },
    { label: '9 ML Insights', icon: BrainCircuit }
  ];
</script>

{#if authStore.authenticated}
  <div class="space-y-8 sm:space-y-10">
    <!-- Editorial M3 Header & Asymmetric Color-Blocked Hero Bento -->
    <section id="section-overview" class="space-y-6">
      <header class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div class="space-y-2">
          <M3Chip selected={true} size="sm">
            <AudioWaveform class="h-3.5 w-3.5 shrink-0" />
            <span>Live Studio</span>
          </M3Chip>
          <h1 class="type-display-small sm:type-headline-large text-on-surface">
            Live Listening Studio
          </h1>
          <p class="type-body-large text-on-surface-variant max-w-2xl">
            Real-time top charts, acoustic radar, catalog discovery, and your recent playback timeline.
          </p>
        </div>
      </header>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <div class="lg:col-span-7">
          <UserProfileCard user={authStore.user} />
        </div>

        <div class="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          <M3Card
            variant="tonal-secondary"
            radius="2xl"
            padding="md"
            class="flex items-center justify-between gap-4"
          >
            <div class="space-y-1 min-w-0">
              <span class="type-label-medium uppercase tracking-wider text-on-secondary-container/75 block">
                Audio Engine
              </span>
              <p class="type-title-large text-on-secondary-container truncate">
                {audioStore.isPlaying ? 'Preview Playing' : '30s Preview Ready'}
              </p>
              <p class="type-body-medium text-on-secondary-container/80 text-xs">
                Tap any track cover or title below to audition
              </p>
            </div>
            <M3Shape
              shape="clover4"
              size={56}
              tone="surface"
              spin={audioStore.isPlaying}
              class="shrink-0"
            >
              <Headphones class="h-6 w-6" />
            </M3Shape>
          </M3Card>

          <a href="/vault" class="block group">
            <M3Card
              variant="tonal-tertiary"
              radius="2xl"
              padding="md"
              interactive={true}
              class="flex items-center justify-between gap-4 h-full"
            >
              <div class="space-y-1 min-w-0">
                <span class="type-label-medium uppercase tracking-wider text-on-tertiary-container/75 block">
                  Lifetime Archive
                </span>
                <p class="type-title-large text-on-tertiary-container flex items-center gap-1.5">
                  <span>Open Audio Vault</span>
                  <ArrowUpRight class="h-4 w-4 transition-transform duration-300 ease-[var(--md-sys-motion-spring-spatial)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </p>
                <p class="type-body-medium text-on-tertiary-container/80 text-xs">
                  Multi-year history &amp; 9 behavioral ML models
                </p>
              </div>
              <M3Shape shape="sunny" size={56} tone="surface" class="shrink-0">
                <Database class="h-6 w-6" />
              </M3Shape>
            </M3Card>
          </a>
        </div>
      </div>
    </section>

    <!-- 1. Live Telemetry Studio (Taste Radar & Popularity Matrix) -->
    <section id="section-telemetry" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-7">
        <LiveTasteRadar />
      </div>
      <div class="lg:col-span-5">
        <LivePopularityMatrix />
      </div>
    </section>

    <!-- 2. Live Catalog Search Discovery -->
    <section id="section-search">
      <SpotifySearchBox />
    </section>

    <!-- 3. Algorithmic Recommendations -->
    <section id="section-recommendations">
      <RecommendationsView />
    </section>

    <!-- 4. Top Items Sections -->
    <section id="section-top-items" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <TopTracks />
      <TopArtists />
    </section>

    <!-- 5. Sound Palette & Genre Spectrum -->
    <section id="section-genres">
      <GenreCloud />
    </section>

    <!-- 6. Library, Saved Songs & Followed Artists -->
    <section id="section-library">
      <LibraryAndSaved />
    </section>

    <!-- 7. History & Playlists -->
    <section id="section-playlists">
      <HistoryAndPlaylists />
    </section>
  </div>
{:else}
  <!-- Material 3 Expressive Asymmetric Editorial Split Hero -->
  <section class="py-8 sm:py-16 lg:py-20">
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
      <!-- Left Editorial Column -->
      <div class="lg:col-span-7 space-y-7">
        <M3Chip selected={true} size="md">
          <Sparkles class="h-3.5 w-3.5 shrink-0" />
          <span>Personal Spotify Studio</span>
        </M3Chip>

        <div class="space-y-4">
          <h1 class="type-display-medium text-on-surface">
            Your listening, expressed.
          </h1>
          <p class="type-body-large text-on-surface-variant max-w-xl">
            Explore your live Spotify rotation, acoustic taste polygon, and multi-year listening archive in a tactile Material 3 Expressive studio.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-4 pt-1">
          <Button
            size="xl"
            variant="filled"
            disabled={authStore.loading}
            onclick={() => authStore.login('/')}
          >
            <LogIn class="h-5 w-5" />
            <span>{authStore.loading ? 'Checking session...' : 'Connect with Spotify'}</span>
          </Button>

          <div class="flex items-center gap-2 text-on-surface-variant type-body-medium text-xs">
            <ShieldCheck class="h-4 w-4 text-primary shrink-0" />
            <span>OAuth 2.0 PKCE • Read-only tokens</span>
          </div>
        </div>

        {#if authStore.error}
          <p class="type-body-medium font-medium text-error">{authStore.error}</p>
        {/if}

        <div class="flex flex-wrap gap-2.5 pt-2">
          {#each HERO_FEATURES as feat (feat.label)}
            {@const Icon = feat.icon}
            <M3Chip variant="suggestion" size="sm">
              <Icon class="h-3.5 w-3.5 shrink-0" />
              <span>{feat.label}</span>
            </M3Chip>
          {/each}
        </div>
      </div>

      <!-- Right Sculptural M3Shape Composition -->
      <div class="lg:col-span-5">
        <M3Card
          variant="filled"
          radius="2xl"
          padding="lg"
          class="min-h-[340px] sm:min-h-[400px] flex items-center justify-center overflow-hidden"
        >
          <div class="relative w-full max-w-[320px] h-[300px] sm:h-[330px]" aria-hidden="true">
            <!-- Primary Soft Burst -->
            <div class="absolute left-2 top-6 transition-transform duration-500 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105">
              <M3Shape shape="softBurst" size={168} tone="primary" spin={true} class="drop-shadow-[0_14px_24px_rgba(0,0,0,0.38)]">
                <AudioWaveform class="h-12 w-12" />
              </M3Shape>
            </div>

            <!-- Secondary Cookie-9 -->
            <div class="absolute right-2 top-2 transition-transform duration-500 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105">
              <M3Shape shape="cookie9" size={126} tone="secondary" class="drop-shadow-[0_14px_24px_rgba(0,0,0,0.38)]">
                <Disc3 class="h-10 w-10" />
              </M3Shape>
            </div>

            <!-- Surface Sunny -->
            <div class="absolute left-8 bottom-2 transition-transform duration-500 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105">
              <M3Shape shape="sunny" size={118} tone="surface" class="drop-shadow-[0_14px_24px_rgba(0,0,0,0.38)]">
                <Radio class="h-9 w-9" />
              </M3Shape>
            </div>

            <!-- Tertiary Clover-4 -->
            <div class="absolute right-4 bottom-6 transition-transform duration-500 ease-[var(--md-sys-motion-spring-spatial)] hover:scale-105">
              <M3Shape shape="clover4" size={136} tone="tertiary" class="drop-shadow-[0_14px_24px_rgba(0,0,0,0.38)]">
                <Sparkles class="h-10 w-10" />
              </M3Shape>
            </div>
          </div>
        </M3Card>
      </div>
    </div>
  </section>
{/if}
