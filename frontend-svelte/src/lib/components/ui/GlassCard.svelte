<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import M3Card from './M3Card.svelte';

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
</script>

<M3Card
  variant="filled"
  radius="xl"
  {padding}
  interactive={hoverable}
  class={className}
  {...rest}
>
  {@render children?.()}
</M3Card>
