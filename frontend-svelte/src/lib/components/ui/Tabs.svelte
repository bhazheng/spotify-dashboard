<script lang="ts">
  import { cn } from '$lib/utils/cn';

  export interface TabOption {
    id: string;
    label: string;
  }

  interface Props {
    items: TabOption[];
    value?: string;
    onchange?: (id: string) => void;
    size?: 'sm' | 'md';
    fullWidthOnMobile?: boolean;
    class?: string;
  }

  let {
    items,
    value = $bindable(items[0]?.id ?? ''),
    onchange,
    size = 'sm',
    fullWidthOnMobile = false,
    class: className = ''
  }: Props = $props();

  function selectTab(id: string) {
    value = id;
    onchange?.(id);
  }
</script>

<div
  role="tablist"
  class={cn(
    'flex items-center gap-1 p-1 bg-surface-container-lowest/80 border border-outline-variant/60 rounded-full shrink-0',
    fullWidthOnMobile && 'w-full sm:w-auto justify-between sm:justify-start',
    className
  )}
>
  {#each items as item (item.id)}
    {@const active = value === item.id}
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onclick={() => selectTab(item.id)}
      class={cn(
        'relative text-center font-sans font-semibold cursor-pointer active:scale-95 transition-all duration-300 ease-[var(--md-sys-motion-spring-spatial)]',
        fullWidthOnMobile && 'flex-1 sm:flex-initial',
        size === 'sm' ? 'px-3 sm:px-3.5 py-1 text-[11px]' : 'px-4 py-1.5 text-xs',
        active
          ? 'pill-active rounded-[14px] shadow-sm'
          : 'rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border border-transparent'
      )}
    >
      {item.label}
    </button>
  {/each}
</div>
