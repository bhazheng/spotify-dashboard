<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLAttributes<HTMLDivElement> {
    hoverable?: boolean;
    padding?: 'none' | 'sm' | 'md' | 'lg';
    children?: Snippet;
  }

  let {
    hoverable = false,
    padding = 'md',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const paddingClasses: Record<NonNullable<Props['padding']>, string> = {
    none: '',
    sm: 'p-3 sm:p-4',
    md: 'p-4 sm:p-5',
    lg: 'p-4 sm:p-6'
  };
</script>

<div
  class={cn(
    'liquid-glass-card text-card-foreground',
    hoverable && 'liquid-glass-card-hover',
    paddingClasses[padding],
    className
  )}
  {...rest}
>
  {@render children?.()}
</div>
