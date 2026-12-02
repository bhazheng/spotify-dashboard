<script lang="ts">
  import { AudioWaveform, LogIn, ShieldCheck } from 'lucide-svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Badge, Button, GlassCard } from '$lib/components/ui';
  import { SectionDock } from '$lib/components/shell';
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

  const AUTH_SCOPES = ['/v1/me/top/*', '/v1/me/player', '/v1/me/tracks', '/v1/search'];
</script>

{#if authStore.authenticated}
  <SectionDock />

  <div class="space-y-6 sm:space-y-8">
    <!-- Hero Overview Header -->
    <section id="section-overview" class="flex flex-col gap-5 sm:gap-6">
      <GlassCard
        padding="lg"
        class="flex flex-col md:flex-row md:items-center justify-between gap-5"
      >
        <div class="space-y-1.5">
          <div class="flex items-center gap-2">
            <span class="font-sans text-xs text-primary font-bold uppercase tracking-wider">
              Live Telemetry Deck
            </span>
            <Badge variant="primary" class="text-[9px]">Audio OS</Badge>
          </div>
          <h1 class="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-[-0.025em] text-on-surface font-heading">
            Spotify Listening Analytics
          </h1>
          <p class="text-xs sm:text-sm font-sans text-on-surface-variant">
            Real-time top charts, sound spectrum distribution, and listening history.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 shrink-0">
          <div class="bg-surface-container-high rounded-2xl px-4 py-2.5 border border-outline-variant/40 text-right">
            <span class="text-[10px] font-sans font-semibold text-on-surface-variant uppercase tracking-wide block">
              Audio Engine
            </span>
            <span class="text-xs font-mono tabular-nums font-bold text-primary flex items-center gap-1.5 justify-end mt-0.5">
              <span class="h-2 w-2 rounded-full bg-primary animate-pulse"></span>
              Ready (30s)
            </span>
          </div>
          <div class="bg-surface-container-high rounded-2xl px-4 py-2.5 border border-outline-variant/40 text-right">
            <span class="text-[10px] font-sans font-semibold text-on-surface-variant uppercase tracking-wide block">
              Data Mode
            </span>
            <span class="text-xs font-mono font-bold text-on-surface block mt-0.5">
              Live PKCE
            </span>
          </div>
        </div>
      </GlassCard>

      <UserProfileCard user={authStore.user} />
    </section>

    <!-- 1. Live Telemetry Studio (Taste Radar & Popularity Matrix) -->
    <section id="section-telemetry" class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7">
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
    <section id="section-top-items" class="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7">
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
  <!-- Spotify OAuth Login Hero Gate -->
  <div class="py-12 sm:py-20 max-w-xl mx-auto space-y-6">
    <GlassCard
      padding="none"
      class="border border-outline-variant/50 rounded-[28px] shadow-2xl overflow-hidden"
    >
      <div class="pt-10 pb-10 px-6 sm:px-12 text-center space-y-6">
        <div
          class="h-16 w-16 mx-auto rounded-[22px] bg-primary-container flex items-center justify-center border border-primary/30 text-on-primary-container shadow-sm"
        >
          <AudioWaveform class="h-8 w-8" />
        </div>

        <div class="space-y-2.5">
          <h1 class="text-2xl sm:text-3xl font-extrabold font-heading tracking-[-0.025em] text-on-surface">
            spotify://analytics
          </h1>
          <p class="text-sm font-sans text-on-surface-variant max-w-md mx-auto leading-relaxed">
            A Material 3 Expressive audio dashboard for your personal Spotify listening history, acoustic telemetry, and lifetime vault analytics.
          </p>
        </div>

        <!-- API Telemetry Scope Badges (Tonal M3 Expressive Chips) -->
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          {#each AUTH_SCOPES as scope (scope)}
            <Badge variant="primary" class="font-mono px-2.5 py-1">{scope}</Badge>
          {/each}
        </div>

        <div class="pt-4 flex items-center justify-center">
          <Button
            size="lg"
            variant="primary"
            disabled={authStore.loading}
            onclick={() => authStore.login('/')}
            class="w-full sm:w-auto shadow-md"
          >
            <LogIn class="h-4 w-4" />
            <span>{authStore.loading ? 'Checking session...' : 'Connect with Spotify'}</span>
          </Button>
        </div>

        {#if authStore.error}
          <p class="text-xs font-sans font-medium text-error">{authStore.error}</p>
        {/if}

        <div class="flex items-center justify-center gap-2 text-xs font-sans text-on-surface-variant pt-2">
          <ShieldCheck class="h-4 w-4 text-primary" />
          <span>OAuth 2.0 PKCE • Strict read-only tokens</span>
        </div>
      </div>
    </GlassCard>
  </div>
{/if}
