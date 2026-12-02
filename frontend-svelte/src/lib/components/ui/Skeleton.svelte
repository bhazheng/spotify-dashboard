<script lang="ts">
  import { cn } from '$lib/utils/cn';

  interface Props {
    class?: string;
  }

  let { class: className = 'h-4 w-full' }: Props = $props();
</script>

<div
  class={cn('animate-pulse rounded-lg bg-white/8 border border-white/5', className)}
  aria-hidden="true"
></div>
