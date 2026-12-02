<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLButtonAttributes {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
    size?: 'sm' | 'md' | 'lg' | 'icon';
    children?: Snippet;
  }

  let {
    variant = 'primary',
    size = 'md',
    type = 'button',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const variantClasses: Record<NonNullable<Props['variant']>, string> = {
    primary: 'bg-primary text-on-primary hover:brightness-105 font-semibold border border-primary shadow-sm',
    secondary: 'bg-secondary-container text-on-secondary-container hover:brightness-110 font-semibold border border-secondary/30',
    outline: 'bg-surface-container-high text-on-surface hover:bg-surface-container-highest border border-outline-variant font-medium',
    ghost: 'bg-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-transparent font-medium',
    destructive: 'bg-error-container text-on-error-container hover:brightness-110 border border-error/35 font-semibold'
  };

  const sizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-8 px-3.5 text-xs rounded-full active:rounded-[12px]',
    md: 'h-10 px-5 text-xs sm:text-sm rounded-full active:rounded-[14px]',
    lg: 'h-12 px-7 text-sm rounded-full active:rounded-[16px]',
    icon: 'h-9 w-9 p-0 rounded-full active:rounded-[12px]'
  };
</script>

<button
  {type}
  class={cn(
    'inline-flex items-center justify-center gap-2 font-sans transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] cursor-pointer active:scale-95 disabled:opacity-45 disabled:pointer-events-none',
    variantClasses[variant],
    sizeClasses[size],
    className
  )}
  {...rest}
>
  {@render children?.()}
</button>
