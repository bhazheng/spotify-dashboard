<script lang="ts">
  import { cn } from '$lib/utils/cn';

  interface Props {
    value?: number;
    max?: number;
    animated?: boolean;
    height?: number;
    class?: string;
  }

  let {
    value = 0,
    max = 100,
    animated = true,
    height = 12,
    class: className = ''
  }: Props = $props();

  const uid = $props.id();
  const WAVELENGTH = 24;
  let containerWidth = $state(240);

  let pct = $derived(
    max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  );

  let midY = $derived(height / 2);
  let amplitude = $derived(Math.max(1.8, Math.min(4.2, (height - 4) * 0.36)));
  let activeX = $derived((pct / 100) * containerWidth);
  let clipId = $derived(`m3-wavy-clip-${uid}`);

  let wavePath = $derived.by(() => {
    const totalW = Math.max(containerWidth, WAVELENGTH * 2) + WAVELENGTH * 2;
    const step = 3;
    let d = `M 0 ${midY.toFixed(2)}`;
    for (let x = step; x <= totalW; x += step) {
      const y = midY + Math.sin((x / WAVELENGTH) * Math.PI * 2) * amplitude;
      d += ` L ${x.toFixed(1)} ${y.toFixed(2)}`;
    }
    return d;
  });
</script>

<div
  role="progressbar"
  aria-valuenow={Math.round(value)}
  aria-valuemin={0}
  aria-valuemax={max}
  bind:clientWidth={containerWidth}
  class={cn('relative w-full flex items-center select-none', className)}
  style:height="{height}px"
>
  <svg
    width={containerWidth}
    {height}
    viewBox="0 0 {containerWidth} {height}"
    class="block w-full overflow-visible"
    aria-hidden="true"
  >
    <defs>
      <clipPath id={clipId}>
        <rect x="0" y="0" width={Math.max(0, activeX)} {height} rx="2" />
      </clipPath>
    </defs>

    <!-- Inactive flat track -->
    {#if activeX < containerWidth - 4}
      <line
        x1={Math.max(2, activeX + (pct > 0 ? 5 : 0))}
        y1={midY}
        x2={Math.max(2, containerWidth - 2)}
        y2={midY}
        stroke="var(--md-sys-color-surface-container-highest)"
        stroke-width="3"
        stroke-linecap="round"
      />
    {/if}

    <!-- Active sinusoidal wavy track -->
    {#if pct > 0}
      <g clip-path="url(#{clipId})">
        <path
          d={wavePath}
          fill="none"
          stroke="var(--md-sys-color-primary)"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          class={animated ? 'animate-m3-wave' : ''}
        />
      </g>
    {/if}

    <!-- M3 End Stop Dot -->
    <circle
      cx={Math.max(2, containerWidth - 2)}
      cy={midY}
      r="2"
      fill="var(--md-sys-color-primary)"
      opacity={pct >= 99 ? 1 : 0.7}
    />
  </svg>
</div>
