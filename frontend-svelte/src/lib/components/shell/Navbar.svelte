<script lang="ts">
  import { page } from '$app/state';
  import {
    AudioWaveform,
    Compass,
    Database,
    LogIn,
    LogOut,
    PanelLeftClose,
    PanelLeftOpen,
    Radio
  } from 'lucide-svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { SEED_PRESETS, themeStore } from '$lib/stores/theme.svelte';
  import { M3Shape } from '$lib/components/ui';
  import { cn } from '$lib/utils/cn';

  interface Props {
    expanded?: boolean;
  }

  let { expanded = $bindable(false) }: Props = $props();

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

  const NAV_ITEMS = [
    { href: '/', label: 'Live Studio', shortLabel: 'Studio', icon: Radio },
    { href: '/vault', label: 'Lifetime Vault', shortLabel: 'Vault', icon: Database }
  ] as const;

  function isRouteActive(href: string): boolean {
    return href === '/' ? isLiveActive : isVaultActive;
  }
</script>

<!-- ========================================================================
     Desktop M3 Expressive Navigation Rail (md+)
     ======================================================================== -->
<aside
  aria-label="Primary navigation rail"
  class={cn(
    'hidden md:flex flex-col justify-between sticky top-0 h-screen shrink-0 bg-surface-container-low border-r border-outline-variant/30 z-40 transition-[width] duration-300 ease-[var(--md-sys-motion-spring-spatial)] select-none',
    expanded ? 'w-[232px] px-3.5 py-5' : 'w-[88px] px-2.5 py-5 items-center'
  )}
>
  <!-- Top: Brand + Collapse Toggle + Expressive FAB + Destinations -->
  <div class={cn('flex flex-col gap-5 w-full', !expanded && 'items-center')}>
    <!-- Brand Header Row -->
    <div
      class={cn(
        'flex items-center w-full',
        expanded ? 'justify-between px-1.5' : 'flex-col gap-2.5'
      )}
    >
      <a href="/" class="flex items-center gap-3 min-w-0 group" title="Soundwave — Spotify Studio">
        <M3Shape
          shape="softBurst"
          size={42}
          tone="primary"
          class="transition-transform duration-300 ease-[var(--md-sys-motion-spring-spatial)] group-hover:scale-105 group-hover:rotate-12"
        >
          <AudioWaveform class="h-5 w-5" />
        </M3Shape>
        {#if expanded}
          <div class="min-w-0">
            <span class="type-title-medium text-on-surface block truncate group-hover:text-primary transition-colors">
              Soundwave
            </span>
            <span class="text-[11px] text-on-surface-variant block truncate">
              Spotify Studio
            </span>
          </div>
        {/if}
      </a>

      <button
        type="button"
        onclick={() => (expanded = !expanded)}
        aria-label={expanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
        title={expanded ? 'Collapse rail' : 'Expand rail'}
        class="m3-state-layer h-9 w-9 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        {#if expanded}
          <PanelLeftClose class="h-4 w-4" />
        {:else}
          <PanelLeftOpen class="h-4 w-4" />
        {/if}
      </button>
    </div>

    <!-- Expressive Primary FAB -->
    {#if isLoggedIn}
      <a
        href="/vault"
        title="Open Lifetime Vault"
        class={cn(
          'm3-state-layer bg-primary-container text-on-primary-container shadow-md flex items-center justify-center font-sans font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] rounded-[20px] hover:rounded-[16px] active:scale-95',
          expanded ? 'h-14 w-full px-4 gap-3 justify-start' : 'h-14 w-14'
        )}
      >
        <Compass class="h-5 w-5 shrink-0" />
        {#if expanded}
          <span class="type-label-large truncate">Open Vault</span>
        {/if}
      </a>
    {:else}
      <button
        type="button"
        onclick={() => authStore.login('/')}
        title="Connect Spotify"
        class={cn(
          'm3-state-layer bg-primary-container text-on-primary-container shadow-md flex items-center justify-center font-sans font-semibold transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] rounded-[20px] hover:rounded-[16px] active:scale-95 cursor-pointer',
          expanded ? 'h-14 w-full px-4 gap-3 justify-start' : 'h-14 w-14'
        )}
      >
        <LogIn class="h-5 w-5 shrink-0" />
        {#if expanded}
          <span class="type-label-large truncate">Connect Spotify</span>
        {/if}
      </button>
    {/if}

    <!-- Primary Destinations -->
    <nav aria-label="Main sections" class={cn('flex flex-col gap-2 w-full', !expanded && 'items-center')}>
      {#each NAV_ITEMS as item (item.href)}
        {@const active = isRouteActive(item.href)}
        {@const Icon = item.icon}
        <a
          href={item.href}
          aria-current={active ? 'page' : undefined}
          title={item.label}
          class={cn(
            'group flex transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
            expanded
              ? cn(
                  'm3-state-layer h-12 w-full rounded-full px-4 items-center gap-3',
                  active
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                )
              : 'flex-col items-center gap-1 w-full py-1'
          )}
        >
          {#if expanded}
            <Icon class="h-5 w-5 shrink-0" />
            <span class="type-label-large truncate">{item.label}</span>
          {:else}
            <span
              class={cn(
                'm3-state-layer h-8 w-14 rounded-full flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
                active
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'text-on-surface-variant group-hover:text-on-surface group-hover:bg-surface-container-high'
              )}
            >
              <Icon class="h-5 w-5" />
            </span>
            <span
              class={cn(
                'text-[11px] font-sans tracking-tight transition-colors',
                active ? 'font-semibold text-on-surface' : 'font-medium text-on-surface-variant'
              )}
            >
              {item.shortLabel}
            </span>
          {/if}
        </a>
      {/each}
    </nav>
  </div>

  <!-- Bottom: 4 Dynamic Seed Swatches + User Avatar / Sign Out -->
  <div class={cn('flex flex-col gap-4 w-full pt-4 border-t border-outline-variant/30', !expanded && 'items-center')}>
    <!-- Dynamic Seed Color Switcher -->
    <div
      role="group"
      aria-label="Dynamic seed palette"
      class={cn(
        'bg-surface-container rounded-[20px] p-2',
        expanded ? 'flex items-center justify-between gap-2 px-3' : 'grid grid-cols-2 gap-1.5'
      )}
    >
      {#each SEED_PRESETS as preset (preset.id)}
        {@const active = themeStore.seed === preset.id}
        <button
          type="button"
          onclick={() => themeStore.setSeed(preset.id)}
          aria-label="{preset.label} palette"
          aria-pressed={active}
          title="{preset.label} theme"
          class={cn(
            'h-6 w-6 cursor-pointer transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-90',
            active
              ? 'rounded-[9px] scale-105 ring-2 ring-on-surface ring-offset-2 ring-offset-surface-container'
              : 'rounded-full opacity-75 hover:opacity-100 hover:scale-105'
          )}
          style:background-color={preset.swatch}
        ></button>
      {/each}
    </div>

    <!-- User Account Footer -->
    {#if isLoggedIn && currentUser}
      <div
        class={cn(
          'flex items-center w-full',
          expanded ? 'justify-between gap-2.5 px-1' : 'flex-col gap-2.5'
        )}
      >
        <div class={cn('flex items-center gap-2.5 min-w-0', !expanded && 'justify-center')}>
          {#if avatarUrl}
            <M3Shape shape="cookie9" src={avatarUrl} alt={displayName} size={40} />
          {:else}
            <M3Shape shape="cookie9" size={40} tone="secondary">
              <span class="type-label-medium font-bold">
                {displayName.slice(0, 2).toUpperCase()}
              </span>
            </M3Shape>
          {/if}

          {#if expanded}
            <div class="min-w-0">
              <p class="type-label-large text-on-surface truncate">{displayName}</p>
              <p class="text-[11px] text-on-surface-variant capitalize truncate">
                {product} • {country}
              </p>
            </div>
          {/if}
        </div>

        <button
          type="button"
          onclick={() => authStore.logout()}
          title="Sign Out"
          aria-label="Sign Out"
          class="m3-state-layer h-9 w-9 rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-error-container hover:bg-error-container hover:rounded-[12px] flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] shrink-0 cursor-pointer active:scale-95"
        >
          <LogOut class="h-4 w-4" />
        </button>
      </div>
    {:else if expanded}
      <button
        type="button"
        onclick={() => authStore.login('/')}
        class="m3-state-layer h-10 w-full rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface type-label-large flex items-center justify-center gap-2 cursor-pointer transition-colors"
      >
        <LogIn class="h-4 w-4 text-primary" />
        <span>Sign in with Spotify</span>
      </button>
    {/if}
  </div>
</aside>

<!-- ========================================================================
     Mobile Compact Top App Bar (< md)
     ======================================================================== -->
<header
  class="md:hidden sticky top-0 z-40 bg-surface-container-low/95 backdrop-blur-md border-b border-outline-variant/25 px-4 h-16 flex items-center justify-between gap-3"
>
  <a href="/" class="flex items-center gap-2.5 min-w-0">
    <M3Shape shape="softBurst" size={36} tone="primary">
      <AudioWaveform class="h-4 w-4" />
    </M3Shape>
    <div class="min-w-0">
      <span class="type-title-medium text-on-surface block truncate leading-tight">
        Soundwave
      </span>
      <span class="text-[11px] text-on-surface-variant block truncate leading-tight">
        Spotify Studio
      </span>
    </div>
  </a>

  <div class="flex items-center gap-2.5 shrink-0">
    <!-- Seed Swatch Pill -->
    <div
      role="group"
      aria-label="Dynamic seed palette"
      class="flex items-center gap-1.5 bg-surface-container rounded-full px-2 py-1.5"
    >
      {#each SEED_PRESETS as preset (preset.id)}
        {@const active = themeStore.seed === preset.id}
        <button
          type="button"
          onclick={() => themeStore.setSeed(preset.id)}
          aria-label="{preset.label} palette"
          aria-pressed={active}
          class={cn(
            'h-4 w-4 cursor-pointer transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
            active
              ? 'rounded-[6px] scale-110 ring-2 ring-on-surface ring-offset-1 ring-offset-surface-container'
              : 'rounded-full opacity-75'
          )}
          style:background-color={preset.swatch}
        ></button>
      {/each}
    </div>

    {#if isLoggedIn && currentUser}
      {#if avatarUrl}
        <M3Shape shape="cookie9" src={avatarUrl} alt={displayName} size={34} />
      {:else}
        <M3Shape shape="cookie9" size={34} tone="secondary">
          <span class="text-[10px] font-bold">
            {displayName.slice(0, 2).toUpperCase()}
          </span>
        </M3Shape>
      {/if}

      <button
        type="button"
        onclick={() => authStore.logout()}
        aria-label="Sign Out"
        title="Sign Out"
        class="m3-state-layer h-8 w-8 rounded-full bg-surface-container-high text-on-surface-variant hover:text-on-error-container hover:bg-error-container flex items-center justify-center cursor-pointer"
      >
        <LogOut class="h-3.5 w-3.5" />
      </button>
    {:else}
      <button
        type="button"
        onclick={() => authStore.login('/')}
        class="m3-state-layer h-8 px-3 rounded-full bg-primary text-on-primary type-label-medium inline-flex items-center gap-1.5 cursor-pointer"
      >
        <LogIn class="h-3.5 w-3.5" />
        <span>Connect</span>
      </button>
    {/if}
  </div>
</header>

<!-- ========================================================================
     Mobile M3 Bottom Navigation Bar (< md)
     ======================================================================== -->
<nav
  aria-label="Mobile navigation"
  class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-container-low/95 backdrop-blur-md border-t border-outline-variant/25 h-[72px] px-4 flex items-center justify-around"
>
  {#each NAV_ITEMS as item (item.href)}
    {@const active = isRouteActive(item.href)}
    {@const Icon = item.icon}
    <a
      href={item.href}
      aria-current={active ? 'page' : undefined}
      class="flex-1 flex flex-col items-center justify-center gap-1 py-1.5"
    >
      <span
        class={cn(
          'm3-state-layer h-8 w-16 rounded-full flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
          active
            ? 'bg-secondary-container text-on-secondary-container'
            : 'text-on-surface-variant'
        )}
      >
        <Icon class="h-5 w-5" />
      </span>
      <span
        class={cn(
          'text-[11px] font-sans tracking-tight',
          active ? 'font-semibold text-on-surface' : 'font-medium text-on-surface-variant'
        )}
      >
        {item.label}
      </span>
    </a>
  {/each}
</nav>
