<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLAttributes<HTMLDivElement> {
    variant?:
      | 'filled'
      | 'elevated'
      | 'tonal-primary'
      | 'tonal-secondary'
      | 'tonal-tertiary'
      | 'outlined';
    radius?: 'lg' | 'xl' | '2xl';
    padding?: 'none' | 'sm' | 'md' | 'lg';
    interactive?: boolean;
    children?: Snippet;
  }

  let {
    variant = 'filled',
    radius = 'xl',
    padding = 'md',
    interactive = false,
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const variantClasses: Record<NonNullable<Props['variant']>, string> = {
    filled: 'bg-surface-container text-on-surface',
    elevated:
      'bg-surface-container-low text-on-surface shadow-[0_6px_24px_-4px_rgba(0,0,0,0.42)]',
    'tonal-primary': 'bg-primary-container text-on-primary-container',
    'tonal-secondary': 'bg-secondary-container text-on-secondary-container',
    'tonal-tertiary': 'bg-tertiary-container text-on-tertiary-container',
    outlined: 'bg-surface-container-low text-on-surface border border-outline-variant/60'
  };

  const radiusClasses: Record<NonNullable<Props['radius']>, string> = {
    lg: 'rounded-[20px]',
    xl: 'rounded-[28px]',
    '2xl': 'rounded-[32px]'
  };

  const paddingClasses: Record<NonNullable<Props['padding']>, string> = {
    none: '',
    sm: 'p-4 sm:p-5',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8'
  };
</script>

<div
  class={cn(
    'relative transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
    variantClasses[variant],
    radiusClasses[radius],
    paddingClasses[padding],
    interactive &&
      'm3-state-layer cursor-pointer hover:-translate-y-0.5 active:scale-[0.985] active:rounded-[20px]',
    className
  )}
  {...rest}
>
  {@render children?.()}
</div>
