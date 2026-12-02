<script lang="ts">
  import { cn } from '$lib/utils/cn';

  interface Props {
    value?: number;
    max?: number;
    colorClass?: string;
    heightClass?: string;
    class?: string;
  }

  let {
    value = 0,
    max = 100,
    colorClass = 'bg-primary',
    heightClass = 'h-1.5',
    class: className = ''
  }: Props = $props();

  let pct = $derived(
    max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
  );
</script>

<div
  role="progressbar"
  aria-valuenow={value}
  aria-valuemin={0}
  aria-valuemax={max}
  class={cn('w-full bg-surface-container-highest rounded-full overflow-hidden', heightClass, className)}
>
  <div
    class={cn('h-full rounded-full transition-all duration-300 ease-[var(--md-sys-motion-spring-effects)]', colorClass)}
    style:width="{pct}%"
  ></div>
</div>
