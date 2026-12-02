<script lang="ts">
  import type { Component } from 'svelte';
  import { cn } from '$lib/utils/cn';

  export interface M3ButtonGroupOption {
    value: string;
    label: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    icon?: Component<any>;
  }

  interface Props {
    options: M3ButtonGroupOption[];
    value?: string;
    onchange?: (val: string) => void;
    size?: 'sm' | 'md';
    variant?: 'primary' | 'tonal';
    class?: string;
    ariaLabel?: string;
  }

  let {
    options,
    value = $bindable(options[0]?.value ?? ''),
    onchange,
    size = 'md',
    variant = 'tonal',
    class: className = '',
    ariaLabel = 'Options'
  }: Props = $props();

  function handleSelect(val: string) {
    value = val;
    onchange?.(val);
  }

  const sizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-8 text-xs',
    md: 'h-10 text-xs sm:text-sm'
  };
</script>

<div
  role="group"
  aria-label={ariaLabel}
  class={cn('inline-flex items-center gap-[2px]', className)}
>
  {#each options as opt, idx (opt.value)}
    {@const active = value === opt.value}
    {@const isFirst = idx === 0}
    {@const isLast = idx === options.length - 1}
    {@const Icon = opt.icon}
    <button
      type="button"
      aria-pressed={active}
      onclick={() => handleSelect(opt.value)}
      class={cn(
        'm3-state-layer inline-flex items-center justify-center gap-1.5 font-sans font-semibold select-none cursor-pointer transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] active:scale-95 whitespace-nowrap',
        sizeClasses[size],
        active
          ? cn(
              'rounded-full z-10 shadow-sm',
              size === 'sm' ? 'px-4' : 'px-5',
              variant === 'primary'
                ? 'bg-primary text-on-primary'
                : 'bg-secondary-container text-on-secondary-container'
            )
          : cn(
              'bg-surface-container-high text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest',
              size === 'sm' ? 'px-3' : 'px-3.5',
              isFirst && isLast && 'rounded-full',
              isFirst && !isLast && 'rounded-l-full rounded-r-[8px]',
              !isFirst && isLast && 'rounded-l-[8px] rounded-r-full',
              !isFirst && !isLast && 'rounded-[8px]'
            )
      )}
    >
      {#if Icon}
        <Icon class="h-3.5 w-3.5 shrink-0" />
      {/if}
      <span>{opt.label}</span>
    </button>
  {/each}
</div>
