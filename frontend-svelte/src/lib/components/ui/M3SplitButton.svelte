<script lang="ts">
  import type { Component } from 'svelte';
  import { ChevronDown } from 'lucide-svelte';
  import { cn } from '$lib/utils/cn';

  export interface M3SplitButtonItem {
    label: string;
    description?: string;
    destructive?: boolean;
    onclick: () => void;
  }

  interface Props {
    label: string;
    onclick: () => void;
    items: M3SplitButtonItem[];
    variant?: 'primary' | 'tonal';
    size?: 'sm' | 'md';
    disabled?: boolean;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    icon?: Component<any>;
    class?: string;
  }

  let {
    label,
    onclick,
    items,
    variant = 'primary',
    size = 'md',
    disabled = false,
    icon,
    class: className = ''
  }: Props = $props();

  let menuOpen = $state(false);
  let rootEl = $state<HTMLDivElement | null>(null);

  function handleWindowClick(e: MouseEvent) {
    if (menuOpen && rootEl && !rootEl.contains(e.target as Node)) {
      menuOpen = false;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (menuOpen && e.key === 'Escape') {
      menuOpen = false;
    }
  }

  function handleItemClick(item: M3SplitButtonItem) {
    menuOpen = false;
    item.onclick();
  }

  const toneClass = $derived(
    variant === 'primary'
      ? 'bg-primary text-on-primary'
      : 'bg-secondary-container text-on-secondary-container'
  );

  const heightClass = $derived(size === 'sm' ? 'h-9 text-xs' : 'h-11 text-sm');
  const Icon = $derived(icon);
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

<div bind:this={rootEl} class={cn('relative inline-flex items-center gap-[2px]', className)}>
  <button
    type="button"
    {disabled}
    {onclick}
    class={cn(
      'm3-state-layer inline-flex items-center justify-center gap-2 font-sans font-semibold rounded-l-full rounded-r-[8px] active:rounded-[14px] transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] cursor-pointer active:scale-95 disabled:opacity-45 disabled:pointer-events-none',
      size === 'sm' ? 'px-4' : 'px-5',
      heightClass,
      toneClass
    )}
  >
    {#if Icon}
      <Icon class="h-4 w-4 shrink-0" />
    {/if}
    <span>{label}</span>
  </button>

  <button
    type="button"
    {disabled}
    aria-haspopup="menu"
    aria-expanded={menuOpen}
    aria-label="More actions"
    onclick={() => (menuOpen = !menuOpen)}
    class={cn(
      'm3-state-layer inline-flex items-center justify-center transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] cursor-pointer active:scale-95 disabled:opacity-45 disabled:pointer-events-none',
      size === 'sm' ? 'w-9' : 'w-11',
      heightClass,
      toneClass,
      menuOpen
        ? 'rounded-full'
        : 'rounded-l-[8px] rounded-r-full active:rounded-[14px]'
    )}
  >
    <ChevronDown
      class={cn(
        'h-4 w-4 transition-transform duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
        menuOpen && 'rotate-180'
      )}
    />
  </button>

  {#if menuOpen && items.length > 0}
    <div
      role="menu"
      class="absolute right-0 top-full mt-2 min-w-[220px] max-w-[280px] z-50 bg-surface-container-high rounded-[20px] p-1.5 shadow-2xl border border-outline-variant/35"
    >
      {#each items as item (item.label)}
        <button
          type="button"
          role="menuitem"
          onclick={() => handleItemClick(item)}
          class={cn(
            'm3-state-layer w-full text-left px-3.5 py-2.5 rounded-[14px] transition-colors duration-150 cursor-pointer flex flex-col gap-0.5',
            item.destructive
              ? 'text-error hover:bg-error-container/60 hover:text-on-error-container'
              : 'text-on-surface hover:bg-surface-container-highest'
          )}
        >
          <span class="type-label-large">{item.label}</span>
          {#if item.description}
            <span class="text-[11px] text-on-surface-variant leading-snug">
              {item.description}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>
