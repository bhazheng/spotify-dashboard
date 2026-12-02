<script lang="ts">
  import { page } from '$app/state';
  import {
    AudioWaveform,
    Database,
    LogIn,
    LogOut,
    Menu,
    Radio,
    X
  } from 'lucide-svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { Badge, Button } from '$lib/components/ui';

  let mobileMenuOpen = $state(false);

  let currentUser = $derived(authStore.user);
  let isLoggedIn = $derived(authStore.authenticated);
  let displayName = $derived(
    currentUser?.display_name || currentUser?.name || 'Spotify Listener'
  );
  let product = $derived(currentUser?.product || 'premium');
  let country = $derived(currentUser?.country || 'US');
  let avatarUrl = $derived(
    currentUser?.images?.[0]?.url || currentUser?.image || ''
  );

  let pathname = $derived(page.url.pathname);
  let isLiveActive = $derived(pathname === '/');
  let isVaultActive = $derived(pathname.startsWith('/vault'));
</script>

<header
  class="border-b border-[rgba(168,153,132,0.18)] bg-[#282828]/90 backdrop-blur-2xl sticky top-0 z-40 transition-all"
>
  <div
    class="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 min-h-[3.75rem] py-2 flex items-center justify-between gap-2 sm:gap-6"
  >
    <!-- Left: Brand Logo & Title -->
    <a href="/" class="flex items-center gap-2 sm:gap-3 min-w-0 group">
      <div
        class="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/40 text-primary shrink-0"
      >
        <AudioWaveform class="h-4 w-4 sm:h-5 sm:w-5 animate-pulse" />
      </div>
      <div class="min-w-0">
        <div class="flex items-center gap-1.5 sm:gap-2">
          <span
            class="font-mono font-bold tracking-tight text-xs sm:text-base text-foreground truncate group-hover:text-primary transition-colors"
          >
            spotify://analytics
          </span>
          <Badge variant="primary" class="hidden sm:inline-flex text-[8px] sm:text-[9px]">
            PRO
          </Badge>
        </div>
        <p class="text-[10px] text-muted-foreground hidden xl:block font-mono truncate">
          Liquid Acrylic Audio Telemetry &amp; Listening Engine
        </p>
      </div>
    </a>

    <!-- Center: Navigation Quick Links (Tablet & Desktop >= 640px) -->
    <nav
      aria-label="Primary navigation"
      class="hidden sm:flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-xl shrink-0"
    >
      <a
        href="/"
        class="px-2.5 sm:px-3 py-1.5 text-xs font-mono rounded-lg transition-all flex items-center gap-1.5 {isLiveActive
          ? 'pill-active shadow-sm shadow-primary/20'
          : 'text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent'}"
      >
        <Radio class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden lg:inline">Live API Dashboard</span>
        <span class="lg:hidden">Live API</span>
      </a>
      <a
        href="/vault"
        class="px-2.5 sm:px-3 py-1.5 text-xs font-mono rounded-lg transition-all flex items-center gap-1.5 {isVaultActive
          ? 'pill-active shadow-sm shadow-primary/20'
          : 'text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent'}"
      >
        <Database class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden lg:inline">Offline Data Vault</span>
        <span class="lg:hidden">Data Vault</span>
      </a>
    </nav>

    <!-- Right: Desktop & Tablet Controls (>= 640px) -->
    <div class="hidden sm:flex items-center gap-2.5 shrink-0">
      {#if isLoggedIn && currentUser}
        <div
          class="flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-2.5 border-l border-[rgba(168,153,132,0.2)]"
        >
          <div class="text-right flex flex-col items-end justify-center min-w-0">
            <div class="flex items-center justify-end gap-1.5 flex-wrap">
              <span
                class="text-xs sm:text-sm font-bold font-mono text-foreground truncate max-w-[100px] md:max-w-[150px] lg:max-w-[180px]"
              >
                {displayName}
              </span>
              <Badge variant="primary" class="text-[8px]">LIVE</Badge>
            </div>
            <p class="text-[10px] text-muted-foreground font-mono truncate hidden md:block">
              {product} • {country}
            </p>
          </div>

          <div
            class="h-8 w-8 sm:h-9 sm:w-9 border border-white/15 shadow-sm shrink-0 rounded-xl overflow-hidden bg-muted flex items-center justify-center"
          >
            {#if avatarUrl}
              <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
            {:else}
              <span class="font-mono text-xs font-semibold text-muted-foreground">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            {/if}
          </div>

          <button
            type="button"
            onclick={() => authStore.logout()}
            title="Sign Out"
            aria-label="Sign Out"
            class="text-muted-foreground hover:text-destructive h-8 w-8 rounded-lg flex items-center justify-center transition-colors shrink-0 hover:bg-destructive/10 cursor-pointer"
          >
            <LogOut class="h-4 w-4" />
          </button>
        </div>
      {:else}
        <Button size="sm" variant="primary" onclick={() => authStore.login()}>
          <LogIn class="h-3.5 w-3.5" />
          <span>Connect</span>
        </Button>
      {/if}
    </div>

    <!-- Mobile Right Controls (< 640px) -->
    <div class="flex sm:hidden items-center gap-1.5 shrink-0">
      {#if isLoggedIn && currentUser}
        <div
          class="h-7 w-7 border border-white/15 shadow-sm shrink-0 rounded-lg overflow-hidden bg-muted flex items-center justify-center"
        >
          {#if avatarUrl}
            <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
          {:else}
            <span class="font-mono text-[9px] font-semibold text-muted-foreground">
              {displayName.slice(0, 2).toUpperCase()}
            </span>
          {/if}
        </div>
      {/if}

      <Button
        variant="outline"
        size="icon"
        onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
        aria-label="Toggle navigation menu"
        class="h-7 w-7"
      >
        {#if mobileMenuOpen}
          <X class="h-3.5 w-3.5" />
        {:else}
          <Menu class="h-3.5 w-3.5" />
        {/if}
      </Button>
    </div>
  </div>

  <!-- Mobile Dropdown Drawer -->
  {#if mobileMenuOpen}
    <div
      class="sm:hidden border-t border-white/10 bg-[#282828]/95 backdrop-blur-3xl px-4 py-3.5 space-y-3.5 shadow-2xl"
    >
      {#if isLoggedIn && currentUser}
        <div class="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div
              class="h-9 w-9 border border-white/15 shadow-sm shrink-0 rounded-xl overflow-hidden bg-muted flex items-center justify-center"
            >
              {#if avatarUrl}
                <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
              {:else}
                <span class="font-mono text-xs font-semibold text-muted-foreground">
                  {displayName.slice(0, 2).toUpperCase()}
                </span>
              {/if}
            </div>
            <div class="min-w-0">
              <span class="text-xs font-mono font-bold text-foreground block truncate">
                {displayName}
              </span>
              <span class="text-[10px] font-mono text-muted-foreground block">
                {product} • {country}
              </span>
            </div>
          </div>
          <Badge variant="primary" class="text-[8px]">LIVE</Badge>
        </div>
      {/if}

      <div class="grid grid-cols-2 gap-2 pt-1">
        <a
          href="/"
          onclick={() => (mobileMenuOpen = false)}
          class="p-2.5 rounded-lg text-xs font-mono transition-all flex items-center justify-center gap-1.5 {isLiveActive
            ? 'pill-active'
            : 'bg-white/5 text-muted-foreground hover:text-foreground border border-white/5'}"
        >
          <Radio class="h-3.5 w-3.5" />
          Live Dashboard
        </a>
        <a
          href="/vault"
          onclick={() => (mobileMenuOpen = false)}
          class="p-2.5 rounded-lg text-xs font-mono transition-all flex items-center justify-center gap-1.5 {isVaultActive
            ? 'pill-active'
            : 'bg-white/5 text-muted-foreground hover:text-foreground border border-white/5'}"
        >
          <Database class="h-3.5 w-3.5" />
          Offline Vault
        </a>
      </div>

      {#if isLoggedIn}
        <div class="pt-2 border-t border-white/5 flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onclick={() => {
              mobileMenuOpen = false;
              authStore.logout();
            }}
            class="hover:text-destructive"
          >
            <LogOut class="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      {:else}
        <div class="pt-2 border-t border-white/5 flex justify-end">
          <Button
            variant="primary"
            size="sm"
            onclick={() => {
              mobileMenuOpen = false;
              authStore.login();
            }}
          >
            <LogIn class="h-3.5 w-3.5" />
            <span>Connect with Spotify</span>
          </Button>
        </div>
      {/if}
    </div>
  {/if}
</header>
