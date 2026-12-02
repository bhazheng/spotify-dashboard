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
  class="border-b border-outline-variant/40 bg-surface-container-low/95 sticky top-0 z-40 transition-colors"
>
  <div
    class="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 min-h-[4rem] py-2 flex items-center justify-between gap-2 sm:gap-6"
  >
    <!-- Left: Brand Logo & Title -->
    <a href="/" class="flex items-center gap-2.5 sm:gap-3 min-w-0 group">
      <div
        class="h-9 w-9 sm:h-10 sm:w-10 rounded-2xl bg-primary-container flex items-center justify-center border border-primary/25 text-on-primary-container shrink-0 transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] group-hover:rounded-[14px] group-hover:scale-105"
      >
        <AudioWaveform class="h-4 w-4 sm:h-5 sm:w-5" />
      </div>
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span
            class="font-heading font-extrabold tracking-[-0.025em] text-sm sm:text-base text-on-surface truncate group-hover:text-primary transition-colors"
          >
            spotify://analytics
          </span>
          <Badge variant="primary" class="hidden sm:inline-flex text-[9px]">
            PRO
          </Badge>
        </div>
        <p class="text-[11px] text-on-surface-variant hidden xl:block font-sans truncate">
          Material 3 Expressive Audio OS
        </p>
      </div>
    </a>

    <!-- Center: Connected Pill Segmented Navigation (Tablet & Desktop >= 640px) -->
    <nav
      aria-label="Primary navigation"
      class="hidden sm:flex items-center gap-1 p-1 bg-surface-container border border-outline-variant/50 rounded-full shrink-0"
    >
      <a
        href="/"
        class="px-3.5 py-1.5 text-xs font-sans font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex items-center gap-1.5 active:scale-95 {isLiveActive
          ? 'pill-active rounded-[14px] shadow-sm'
          : 'rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-transparent'}"
      >
        <Radio class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden lg:inline">Live API Dashboard</span>
        <span class="lg:hidden">Live API</span>
      </a>
      <a
        href="/vault"
        class="px-3.5 py-1.5 text-xs font-sans font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex items-center gap-1.5 active:scale-95 {isVaultActive
          ? 'pill-active rounded-[14px] shadow-sm'
          : 'rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-transparent'}"
      >
        <Database class="h-3.5 w-3.5 shrink-0" />
        <span class="hidden lg:inline">Offline Data Vault</span>
        <span class="lg:hidden">Data Vault</span>
      </a>
    </nav>

    <!-- Right: Desktop & Tablet Controls (>= 640px) -->
    <div class="hidden sm:flex items-center gap-3 shrink-0">
      {#if isLoggedIn && currentUser}
        <div
          class="flex items-center gap-2.5 pl-3 border-l border-outline-variant/40"
        >
          <div class="text-right flex flex-col items-end justify-center min-w-0">
            <div class="flex items-center justify-end gap-1.5 flex-wrap">
              <span
                class="text-xs sm:text-sm font-semibold font-sans text-on-surface truncate max-w-[110px] md:max-w-[150px] lg:max-w-[180px]"
              >
                {displayName}
              </span>
              <Badge variant="primary" class="text-[9px]">LIVE</Badge>
            </div>
            <p class="text-[11px] text-on-surface-variant font-sans truncate hidden md:block">
              {product} • {country}
            </p>
          </div>

          <div
            class="h-9 w-9 border border-outline-variant/60 shadow-sm shrink-0 rounded-full overflow-hidden bg-surface-container-high flex items-center justify-center"
          >
            {#if avatarUrl}
              <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
            {:else}
              <span class="font-sans text-xs font-bold text-on-surface-variant">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            {/if}
          </div>

          <button
            type="button"
            onclick={() => authStore.logout()}
            title="Sign Out"
            aria-label="Sign Out"
            class="bg-surface-container-high text-on-surface-variant hover:text-on-error-container hover:bg-error-container h-9 w-9 rounded-full hover:rounded-[12px] flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] shrink-0 cursor-pointer active:scale-95"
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
    <div class="flex sm:hidden items-center gap-2 shrink-0">
      {#if isLoggedIn && currentUser}
        <div
          class="h-8 w-8 border border-outline-variant/60 shadow-sm shrink-0 rounded-full overflow-hidden bg-surface-container-high flex items-center justify-center"
        >
          {#if avatarUrl}
            <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
          {:else}
            <span class="font-sans text-[10px] font-bold text-on-surface-variant">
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
        class="h-8 w-8"
      >
        {#if mobileMenuOpen}
          <X class="h-4 w-4" />
        {:else}
          <Menu class="h-4 w-4" />
        {/if}
      </Button>
    </div>
  </div>

  <!-- Mobile Dropdown Drawer -->
  {#if mobileMenuOpen}
    <div
      class="sm:hidden border-t border-outline-variant/40 bg-surface-container px-4 py-4 space-y-3.5 shadow-xl"
    >
      {#if isLoggedIn && currentUser}
        <div class="p-3 rounded-2xl bg-surface-container-high border border-outline-variant/40 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div
              class="h-9 w-9 border border-outline-variant/60 shadow-sm shrink-0 rounded-full overflow-hidden bg-surface-container-highest flex items-center justify-center"
            >
              {#if avatarUrl}
                <img src={avatarUrl} alt={displayName} class="h-full w-full object-cover" />
              {:else}
                <span class="font-sans text-xs font-bold text-on-surface-variant">
                  {displayName.slice(0, 2).toUpperCase()}
                </span>
              {/if}
            </div>
            <div class="min-w-0">
              <span class="text-xs font-sans font-bold text-on-surface block truncate">
                {displayName}
              </span>
              <span class="text-[11px] font-sans text-on-surface-variant block">
                {product} • {country}
              </span>
            </div>
          </div>
          <Badge variant="primary" class="text-[9px]">LIVE</Badge>
        </div>
      {/if}

      <div class="grid grid-cols-2 gap-2 pt-1">
        <a
          href="/"
          onclick={() => (mobileMenuOpen = false)}
          class="p-2.5 text-xs font-sans font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex items-center justify-center gap-1.5 {isLiveActive
            ? 'pill-active rounded-[14px]'
            : 'rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline-variant/40'}"
        >
          <Radio class="h-3.5 w-3.5" />
          Live Dashboard
        </a>
        <a
          href="/vault"
          onclick={() => (mobileMenuOpen = false)}
          class="p-2.5 text-xs font-sans font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex items-center justify-center gap-1.5 {isVaultActive
            ? 'pill-active rounded-[14px]'
            : 'rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline-variant/40'}"
        >
          <Database class="h-3.5 w-3.5" />
          Offline Vault
        </a>
      </div>

      {#if isLoggedIn}
        <div class="pt-2 border-t border-outline-variant/30 flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onclick={() => {
              mobileMenuOpen = false;
              authStore.logout();
            }}
            class="hover:text-error"
          >
            <LogOut class="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      {:else}
        <div class="pt-2 border-t border-outline-variant/30 flex justify-end">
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
