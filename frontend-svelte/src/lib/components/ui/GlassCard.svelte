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
    sm: 'p-4 sm:p-5',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-7'
  };
</script>

<div
  class={cn(
    'm3-card liquid-glass-card text-on-surface',
    hoverable && 'liquid-glass-card-hover',
    paddingClasses[padding],
    className
  )}
  {...rest}
>
  {@render children?.()}
</div>
