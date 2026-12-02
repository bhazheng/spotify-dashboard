<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils/cn';

  interface Props extends HTMLAttributes<HTMLDivElement> {
    gap?: 'tight' | 'normal';
    children?: Snippet;
  }

  let {
    gap = 'tight',
    class: className = '',
    children,
    ...rest
  }: Props = $props();
</script>

<div
  class={cn(
    'flex flex-col',
    gap === 'tight' ? 'gap-[3px]' : 'gap-1.5',
    className
  )}
  {...rest}
>
  {@render children?.()}
</div>
