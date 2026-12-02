<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  type ButtonVariant =
    | 'filled'
    | 'tonal'
    | 'elevated'
    | 'outlined'
    | 'text'
    | 'primary'
    | 'secondary'
    | 'outline'
    | 'ghost'
    | 'destructive';

  type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'icon';

  interface Props extends HTMLButtonAttributes {
    variant?: ButtonVariant;
    size?: ButtonSize;
    children?: Snippet;
  }

  let {
    variant = 'filled',
    size = 'md',
    type = 'button',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const variantClasses: Record<ButtonVariant, string> = {
    filled: 'bg-primary text-on-primary font-semibold shadow-sm',
    primary: 'bg-primary text-on-primary font-semibold shadow-sm',
    tonal: 'bg-secondary-container text-on-secondary-container font-semibold',
    secondary: 'bg-secondary-container text-on-secondary-container font-semibold',
    elevated:
      'bg-surface-container-low text-primary font-semibold shadow-[0_4px_16px_-2px_rgba(0,0,0,0.42)]',
    outlined:
      'bg-transparent text-on-surface border border-outline-variant hover:bg-surface-container-high font-medium',
    outline:
      'bg-transparent text-on-surface border border-outline-variant hover:bg-surface-container-high font-medium',
    text: 'bg-transparent text-primary font-semibold',
    ghost: 'bg-transparent text-on-surface-variant hover:text-on-surface font-medium',
    destructive: 'bg-error-container text-on-error-container font-semibold'
  };

  const sizeClasses: Record<ButtonSize, string> = {
    xs: 'h-7 px-3 text-[11px] rounded-full active:rounded-[10px]',
    sm: 'h-8 px-3.5 text-xs rounded-full active:rounded-[12px]',
    md: 'h-10 px-5 text-xs sm:text-sm rounded-full active:rounded-[14px]',
    lg: 'h-12 px-6 text-sm rounded-full active:rounded-[16px]',
    xl: 'h-14 px-8 text-base rounded-full active:rounded-[20px]',
    icon: 'h-9 w-9 p-0 rounded-full active:rounded-[12px]'
  };
</script>

<button
  {type}
  class={cn(
    'm3-state-layer inline-flex items-center justify-center gap-2 font-sans transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] cursor-pointer active:scale-95 disabled:opacity-45 disabled:pointer-events-none select-none',
    variantClasses[variant],
    sizeClasses[size],
    className
  )}
  {...rest}
>
  {@render children?.()}
</button>
