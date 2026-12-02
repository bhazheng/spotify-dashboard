<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils/cn';

  interface Props {
    href?: string;
    target?: string;
    rel?: string;
    onclick?: (e: MouseEvent) => void;
    interactive?: boolean;
    active?: boolean;
    title?: string;
    subtitle?: string;
    leading?: Snippet;
    trailing?: Snippet;
    children?: Snippet;
    class?: string;
  }

  let {
    href,
    target,
    rel,
    onclick,
    interactive = false,
    active = false,
    title,
    subtitle,
    leading,
    trailing,
    children,
    class: className = ''
  }: Props = $props();

  let isClickable = $derived(Boolean(href || onclick || interactive));

  let baseClasses = $derived(
    cn(
      'm3-list-item w-full text-left px-4 py-3.5 rounded-[6px] first:rounded-t-[24px] last:rounded-b-[24px] transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)] flex items-center gap-3.5',
      active
        ? 'bg-secondary-container text-on-secondary-container rounded-[16px]'
        : 'bg-surface-container text-on-surface hover:bg-surface-container-high hover:rounded-[16px]',
      isClickable && 'm3-state-layer cursor-pointer active:scale-[0.99] active:rounded-[16px]',
      className
    )
  );
</script>

{#snippet innerContent()}
  {#if leading}
    <div class="shrink-0 flex items-center justify-center">
      {@render leading()}
    </div>
  {/if}

  <div class="min-w-0 flex-1">
    {#if children}
      {@render children()}
    {:else}
      {#if title}
        <p class="type-title-medium text-on-surface truncate">{title}</p>
      {/if}
      {#if subtitle}
        <p class="type-body-medium text-on-surface-variant truncate text-xs mt-0.5">{subtitle}</p>
      {/if}
    {/if}
  </div>

  {#if trailing}
    <div class="shrink-0 flex items-center gap-2">
      {@render trailing()}
    </div>
  {/if}
{/snippet}

{#if href}
  <a
    {href}
    {target}
    rel={rel ?? (target === '_blank' ? 'noreferrer' : undefined)}
    {onclick}
    class={baseClasses}
  >
    {@render innerContent()}
  </a>
{:else if onclick || interactive}
  <button
    type="button"
    {onclick}
    class={baseClasses}
  >
    {@render innerContent()}
  </button>
{:else}
  <div class={baseClasses}>
    {@render innerContent()}
  </div>
{/if}
