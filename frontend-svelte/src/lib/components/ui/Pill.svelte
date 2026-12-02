<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import M3Chip from './M3Chip.svelte';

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
</script>

<M3Chip
  selected={active}
  {size}
  {type}
  class={className}
  {...rest}
>
  {@render children?.()}
</M3Chip>
