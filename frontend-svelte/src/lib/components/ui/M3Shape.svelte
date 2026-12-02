<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils/cn';
  import { M3_SHAPE_PATHS, type M3ShapeKind } from './m3-shapes';

  interface Props {
    shape?: M3ShapeKind;
    src?: string;
    alt?: string;
    size?: number | string;
    tone?: 'primary' | 'secondary' | 'tertiary' | 'surface' | 'none';
    spin?: boolean;
    class?: string;
    imgClass?: string;
    children?: Snippet;
  }

  let {
    shape = 'softBurst',
    src,
    alt = '',
    size = 44,
    tone = 'primary',
    spin = false,
    class: className = '',
    imgClass = '',
    children
  }: Props = $props();

  const uid = $props.id();
  let clipId = $derived(`m3-shape-clip-${uid}`);
  let pathData = $derived(M3_SHAPE_PATHS[shape] ?? M3_SHAPE_PATHS.softBurst);
  let sizeStyle = $derived(typeof size === 'number' ? `${size}px` : size);

  const toneClasses: Record<NonNullable<Props['tone']>, string> = {
    primary: 'text-primary-container [&>.m3-shape-fg]:text-on-primary-container',
    secondary: 'text-secondary-container [&>.m3-shape-fg]:text-on-secondary-container',
    tertiary: 'text-tertiary-container [&>.m3-shape-fg]:text-on-tertiary-container',
    surface: 'text-surface-container-high [&>.m3-shape-fg]:text-on-surface',
    none: 'text-transparent [&>.m3-shape-fg]:text-inherit'
  };
</script>

<div
  class={cn(
    'relative inline-flex items-center justify-center shrink-0 select-none',
    !src && toneClasses[tone],
    className
  )}
  style:width={sizeStyle}
  style:height={sizeStyle}
>
  {#if src}
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      class="absolute pointer-events-none overflow-hidden"
    >
      <defs>
        <clipPath id={clipId} clipPathUnits="objectBoundingBox">
          <path d={pathData} transform="scale(0.01)" />
        </clipPath>
      </defs>
    </svg>
    <div
      class="w-full h-full bg-surface-container-high overflow-hidden"
      style:clip-path="url(#{clipId})"
    >
      <img
        {src}
        {alt}
        class={cn('w-full h-full object-cover', imgClass)}
      />
    </div>
  {:else}
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      class={cn(
        'absolute inset-0 w-full h-full fill-current transition-transform duration-500 ease-[var(--md-sys-motion-spring-spatial)]',
        spin && 'animate-m3-spin'
      )}
    >
      <path d={pathData} />
    </svg>
    {#if children}
      <span class="m3-shape-fg relative z-10 inline-flex items-center justify-center">
        {@render children()}
      </span>
    {/if}
  {/if}
</div>
