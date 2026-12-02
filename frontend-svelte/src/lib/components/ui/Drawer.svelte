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
    class="fixed inset-0 z-50 flex justify-end bg-black/65 transition-opacity duration-200 ease-[var(--md-sys-motion-emphasized)]"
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
        'relative h-full w-full bg-surface-container-low border-l border-outline-variant/60 rounded-l-[28px] shadow-2xl flex flex-col overflow-hidden',
        widthClass
      )}
    >
      <div class="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-outline-variant/40 shrink-0">
        {#if header}
          <div class="min-w-0 flex-1">
            {@render header()}
          </div>
        {:else}
          <div class="min-w-0 flex-1">
            {#if title}
              <h2 class="text-lg sm:text-xl font-heading font-bold tracking-[-0.025em] text-on-surface truncate">
                {title}
              </h2>
            {/if}
            {#if subtitle}
              <p class="text-xs font-sans text-on-surface-variant mt-0.5 truncate">
                {subtitle}
              </p>
            {/if}
          </div>
        {/if}

        <button
          type="button"
          onclick={close}
          aria-label="Close drawer"
          class="h-9 w-9 rounded-full bg-surface-container-high border border-outline-variant/50 hover:bg-surface-container-highest hover:rounded-[14px] flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] shrink-0 cursor-pointer active:scale-95"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-5 sm:p-6 custom-scrollbar">
        {@render children?.()}
      </div>
    </aside>
  </div>
{/if}
