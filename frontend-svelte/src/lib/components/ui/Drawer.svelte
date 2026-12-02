<script lang="ts">
  import type { Snippet } from 'svelte';
  import { X } from 'lucide-svelte';
  import { cn } from '$lib/utils/cn';

  interface Props {
    open?: boolean;
    title?: string;
    subtitle?: string;
    onclose?: () => void;
    widthClass?: string;
    header?: Snippet;
    children?: Snippet;
  }

  let {
    open = $bindable(false),
    title = '',
    subtitle = '',
    onclose,
    widthClass = 'max-w-2xl',
    header,
    children
  }: Props = $props();

  function close() {
    open = false;
    onclose?.();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') {
      close();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <div
    class="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity"
    role="dialog"
    aria-modal="true"
  >
    <button
      type="button"
      aria-label="Close drawer backdrop"
      class="flex-1 h-full cursor-default"
      onclick={close}
    ></button>

    <aside
      class={cn(
        'relative h-full w-full bg-[#1d2021]/95 backdrop-blur-2xl border-l border-[rgba(235,219,178,0.12)] shadow-2xl flex flex-col overflow-hidden',
        widthClass
      )}
    >
      <div class="flex items-start justify-between gap-4 p-4 sm:p-6 border-b border-white/10 shrink-0">
        {#if header}
          <div class="min-w-0 flex-1">
            {@render header()}
          </div>
        {:else}
          <div class="min-w-0 flex-1">
            {#if title}
              <h2 class="text-base sm:text-lg font-mono font-bold text-foreground truncate">
                {title}
              </h2>
            {/if}
            {#if subtitle}
              <p class="text-xs font-mono text-muted-foreground mt-0.5 truncate">
                {subtitle}
              </p>
            {/if}
          </div>
        {/if}

        <button
          type="button"
          onclick={close}
          aria-label="Close drawer"
          class="h-8 w-8 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
        {@render children?.()}
      </div>
    </aside>
  </div>
{/if}
