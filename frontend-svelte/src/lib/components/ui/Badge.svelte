<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'primary' | 'secondary' | 'accent' | 'destructive' | 'outline' | 'muted';
    children?: Snippet;
  }

  let {
    variant = 'primary',
    class: className = '',
    children,
    ...rest
  }: Props = $props();

  const variantClasses: Record<NonNullable<Props['variant']>, string> = {
    primary: 'bg-primary text-primary-foreground border border-primary font-bold shadow-sm shadow-primary/20',
    secondary: 'bg-secondary text-secondary-foreground border border-secondary font-bold',
    accent: 'bg-accent text-accent-foreground border border-accent font-bold',
    destructive: 'bg-destructive text-white border border-destructive font-bold',
    outline: 'bg-primary/10 text-primary border border-primary/40 font-bold',
    muted: 'bg-white/5 text-muted-foreground border border-white/10 font-medium'
  };
</script>

<span
  class={cn(
    'inline-flex items-center gap-1 rounded-md font-mono text-[9px] uppercase px-1.5 py-0.5 leading-none shrink-0',
    variantClasses[variant],
    className
  )}
  {...rest}
>
  {@render children?.()}
</span>
