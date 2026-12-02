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
    sm: 'px-3 sm:px-3.5 py-1.5 text-[11px]',
    md: 'px-4 py-2 text-xs'
  };
</script>

<button
  {type}
  aria-pressed={active}
  class={cn(
    'font-sans font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none active:scale-95',
    sizeClasses[size],
    active
      ? 'pill-active rounded-[14px] shadow-sm'
      : 'pill-inactive rounded-full',
    className
  )}
  {...rest}
>
  {@render children?.()}
</button>
