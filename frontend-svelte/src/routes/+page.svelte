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
    <section id="section-overview" class="flex flex-col gap-4 sm:gap-6">
      <GlassCard
        padding="lg"
        class="border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs text-primary font-bold uppercase tracking-wider">
              Live Telemetry Deck
            </span>
            <Badge variant="outline" class="text-[9px]">Audio OS</Badge>
          </div>
          <h1 class="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-foreground font-mono">
            Spotify Listening Analytics
          </h1>
          <p class="text-xs sm:text-sm font-mono text-muted-foreground">
            Real-time top charts, sound spectrum distribution, and listening history.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <div class="liquid-glass-card rounded-xl px-3 py-2 border border-white/10 text-right">
            <span class="text-[9px] font-mono text-muted-foreground uppercase block">
              Audio Engine
            </span>
            <span class="text-xs font-mono font-bold text-primary flex items-center gap-1.5 justify-end">
              <span class="h-2 w-2 rounded-full bg-primary animate-pulse"></span>
              Ready (30s)
            </span>
          </div>
          <div class="liquid-glass-card rounded-xl px-3 py-2 border border-white/10 text-right">
            <span class="text-[9px] font-mono text-muted-foreground uppercase block">
              Data Mode
            </span>
            <span class="text-xs font-mono font-bold text-foreground">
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
      class="border border-white/15 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-3xl"
    >
      <div class="pt-10 pb-10 px-6 sm:px-12 text-center space-y-6">
        <div
          class="h-16 w-16 mx-auto rounded-2xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary"
        >
          <AudioWaveform class="h-8 w-8 animate-pulse" />
        </div>

        <div class="space-y-2">
          <h1 class="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-foreground">
            spotify://analytics
          </h1>
          <p class="text-xs sm:text-sm font-mono text-muted-foreground max-w-md mx-auto leading-relaxed">
            A high-precision liquid acrylic audio dashboard for your personal Spotify listening history and analytics.
          </p>
        </div>

        <!-- API Telemetry Scope Badges (Solid Filled Gruvbox Style) -->
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          {#each AUTH_SCOPES as scope (scope)}
            <Badge variant="primary" class="px-2 py-0.5">{scope}</Badge>
          {/each}
        </div>

        <div class="pt-4 flex items-center justify-center">
          <Button
            size="lg"
            variant="primary"
            disabled={authStore.loading}
            onclick={() => authStore.login('/')}
            class="w-full sm:w-auto shadow-lg"
          >
            <LogIn class="h-4 w-4" />
            <span>{authStore.loading ? 'Checking session...' : 'Connect with Spotify'}</span>
          </Button>
        </div>

        {#if authStore.error}
          <p class="text-xs font-mono text-destructive">{authStore.error}</p>
        {/if}

        <div class="flex items-center justify-center gap-2 text-[10px] font-mono text-muted-foreground pt-2">
          <ShieldCheck class="h-3.5 w-3.5 text-primary" />
          <span>OAuth 2.0 PKCE • Strict read-only tokens</span>
        </div>
      </div>
    </GlassCard>
  </div>
{/if}
