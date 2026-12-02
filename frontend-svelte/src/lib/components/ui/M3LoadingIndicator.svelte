<script lang="ts">
  import { cn } from '$lib/utils/cn';
  import {
    M3_SHAPE_PATHS,
    interpolateM3ShapePath,
    type M3ShapeKind
  } from './m3-shapes';

  interface Props {
    size?: 'sm' | 'md' | 'lg';
    contained?: boolean;
    label?: string;
    class?: string;
  }

  let {
    size = 'md',
    contained = true,
    label,
    class: className = ''
  }: Props = $props();

  const SEQUENCE: M3ShapeKind[] = [
    'softBurst',
    'cookie9',
    'clover4',
    'cookie7',
    'sunny',
    'flower',
    'cookie4'
  ];

  let pathD = $state(M3_SHAPE_PATHS.softBurst);
  let rotationDeg = $state(0);

  // Expressive spring-like easeOutBack-ish easing curve for shape morph steps
  function springStepEase(x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  $effect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      pathD = M3_SHAPE_PATHS.softBurst;
      rotationDeg = 0;
      return;
    }

    let frameId = 0;
    const stepMs = 650;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const totalSteps = elapsed / stepMs;
      const idx = Math.floor(totalSteps) % SEQUENCE.length;
      const nextIdx = (idx + 1) % SEQUENCE.length;
      const localT = totalSteps - Math.floor(totalSteps);

      // Hold slightly on shape, then spring-morph to next
      const morphProgress = localT < 0.25 ? 0 : springStepEase((localT - 0.25) / 0.75);
      pathD = interpolateM3ShapePath(SEQUENCE[idx], SEQUENCE[nextIdx], Math.max(0, Math.min(1.08, morphProgress)));
      rotationDeg = (elapsed / 4200) * 360;
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  });

  const containerSizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-9 w-9',
    md: 'h-12 w-12',
    lg: 'h-16 w-16'
  };

  const svgSizeClasses: Record<NonNullable<Props['size']>, string> = {
    sm: 'h-5 w-5',
    md: 'h-7 w-7',
    lg: 'h-10 w-10'
  };
</script>

<div
  role="status"
  aria-label={label || 'Loading'}
  class={cn('inline-flex flex-col items-center justify-center gap-2.5', className)}
>
  <div
    class={cn(
      'relative inline-flex items-center justify-center rounded-full shrink-0',
      containerSizeClasses[size],
      contained
        ? 'bg-primary-container text-on-primary-container shadow-sm'
        : 'text-primary'
    )}
  >
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      class={cn('fill-current', svgSizeClasses[size])}
      style:transform="rotate({rotationDeg}deg)"
    >
      <path d={pathD} />
    </svg>
  </div>

  {#if label}
    <span class="type-label-medium text-on-surface-variant">{label}</span>
  {/if}
</div>
