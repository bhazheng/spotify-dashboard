<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'primary' | 'secondary' | 'tertiary' | 'accent' | 'destructive' | 'outline' | 'muted';
    children?: Snippet;
  }

  let {
    variant = 'primary',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const variantClasses: Record<NonNullable<Props['variant']>, string> = {
    primary: 'bg-primary-container text-on-primary-container font-semibold',
    secondary: 'bg-secondary-container text-on-secondary-container font-semibold',
    tertiary: 'bg-tertiary-container text-on-tertiary-container font-semibold',
    accent: 'bg-tertiary-container text-on-tertiary-container font-semibold',
    destructive: 'bg-error-container text-on-error-container font-semibold',
    outline: 'bg-transparent text-primary border border-outline/60 font-semibold',
    muted: 'bg-surface-container-high text-on-surface-variant font-medium'
  };
</script>

<span
  class={cn(
    'inline-flex items-center gap-1 rounded-full font-sans text-[10px] tracking-wide uppercase px-2.5 py-0.5 leading-none shrink-0',
    variantClasses[variant],
    className
  )}
  {...rest}
>
  {@render children?.()}
</span>
