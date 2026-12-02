<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import { Search, X } from 'lucide-svelte';
  import { cn } from '$lib/utils/cn';

  interface Props extends Omit<HTMLInputAttributes, 'value' | 'onsubmit'> {
    value?: string;
    placeholder?: string;
    onclear?: () => void;
    onsubmit?: (value: string) => void;
    trailing?: Snippet;
    containerClass?: string;
  }

  let {
    value = $bindable(''),
    placeholder = 'Search tracks, artists, or albums...',
    onclear,
    onsubmit,
    trailing,
    containerClass = '',
    class: className = '',
    ...rest
  }: Props = $props();

  function handleClear() {
    value = '';
    onclear?.();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && onsubmit) {
      onsubmit(value);
    }
  }
</script>

<div
  class={cn(
    'h-14 w-full rounded-full bg-surface-container-high hover:bg-surface-container-highest focus-within:bg-surface-container-highest focus-within:ring-2 focus-within:ring-primary/50 transition-all duration-200 ease-[var(--md-sys-motion-spring-effects)] flex items-center gap-3 px-5 shadow-sm',
    containerClass
  )}
>
  <Search class="h-5 w-5 text-on-surface-variant shrink-0" />

  <input
    type="search"
    bind:value
    {placeholder}
    onkeydown={handleKeydown}
    class={cn(
      'w-full bg-transparent text-on-surface placeholder:text-on-surface-variant/75 type-body-large focus:outline-none [&::-webkit-search-cancel-button]:appearance-none',
      className
    )}
    {...rest}
  />

  {#if value}
    <button
      type="button"
      onclick={handleClear}
      aria-label="Clear search"
      class="m3-state-layer h-8 w-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer shrink-0"
    >
      <X class="h-4 w-4" />
    </button>
  {/if}

  {#if trailing}
    <div class="shrink-0 flex items-center gap-1.5">
      {@render trailing()}
    </div>
  {/if}
</div>
