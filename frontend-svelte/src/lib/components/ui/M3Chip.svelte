<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { Check } from 'lucide-svelte';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLButtonAttributes {
    selected?: boolean;
    active?: boolean;
    variant?: 'filter' | 'assist' | 'suggestion';
    size?: 'sm' | 'md';
    showCheck?: boolean;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    icon?: Component<any>;
    children?: Snippet;
  }

  let {
    selected,
    active = false,
    variant = 'filter',
    size = 'sm',
    showCheck = false,
    icon,
    type = 'button',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  let isSelected = $derived(selected ?? active);
  let Icon = $derived(icon);

  const sizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-8 px-3.5 text-xs',
    md: 'h-9 px-4 text-xs sm:text-sm'
  };
</script>

<button
  {type}
  aria-pressed={isSelected}
  class={cn(
    'm3-state-layer inline-flex items-center justify-center gap-1.5 font-sans font-semibold select-none cursor-pointer transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-95',
    sizeClasses[size],
    isSelected
      ? 'rounded-full bg-secondary-container text-on-secondary-container shadow-sm'
      : variant === 'assist'
        ? 'rounded-xl bg-surface-container-low text-on-surface border border-outline-variant/60 hover:bg-surface-container-high'
        : 'rounded-xl bg-surface-container-high text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest',
    className
  )}
  {...rest}
>
  {#if isSelected && showCheck}
    <Check class="h-3.5 w-3.5 shrink-0" />
  {:else if Icon}
    <Icon class="h-3.5 w-3.5 shrink-0" />
  {/if}
  {@render children?.()}
</button>
