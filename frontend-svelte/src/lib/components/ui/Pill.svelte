<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLButtonAttributes {
    active?: boolean;
    size?: 'sm' | 'md';
    children?: Snippet;
  }

  let {
    active = false,
    size = 'sm',
    type = 'button',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const sizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'px-2.5 sm:px-3 py-1 text-[10px] rounded-lg',
    md: 'px-3 py-1.5 text-xs rounded-lg'
  };
</script>

<button
  {type}
  aria-pressed={active}
  class={cn(
    'font-mono transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer select-none',
    sizeClasses[size],
    active ? 'pill-active shadow-sm shadow-primary/25' : 'pill-inactive',
    className
  )}
  {...rest}
>
  {@render children?.()}
</button>
