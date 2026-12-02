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
    primary: 'bg-primary text-primary-foreground hover:bg-primary/90 font-bold border border-primary',
    secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold border border-secondary',
    outline: 'bg-white/5 text-foreground hover:bg-white/10 border border-white/10',
    ghost: 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent',
    destructive: 'bg-destructive/15 text-destructive hover:bg-destructive/25 border border-destructive/30 font-bold'
  };

  const sizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-8 px-3 text-xs rounded-lg',
    md: 'h-9 px-4 text-xs rounded-xl',
    lg: 'h-12 px-8 text-xs rounded-xl',
    icon: 'h-8 w-8 p-0 rounded-lg'
  };
</script>

<button
  {type}
  class={cn(
    'inline-flex items-center justify-center gap-1.5 font-mono transition-all cursor-pointer active:scale-95 disabled:opacity-45 disabled:pointer-events-none',
    variantClasses[variant],
    sizeClasses[size],
    className
  )}
  {...rest}
>
  {@render children?.()}
</button>
