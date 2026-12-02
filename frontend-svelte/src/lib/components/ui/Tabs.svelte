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
    'flex items-center p-1 bg-white/5 border border-white/10 rounded-xl shrink-0',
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
        'relative text-center font-mono rounded-lg transition-all cursor-pointer',
        fullWidthOnMobile && 'flex-1 sm:flex-initial',
        size === 'sm' ? 'px-2.5 sm:px-3 py-1 text-[10px]' : 'px-3 py-1.5 text-xs',
        active ? 'pill-active shadow-sm shadow-primary/25' : 'text-muted-foreground hover:text-foreground hover:bg-white/5 border border-transparent'
      )}
    >
      {item.label}
    </button>
  {/each}
</div>
