export const M3E_CHART_PALETTE = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)'
] as const;

export const M3E_SESSION_PALETTE = [
  'var(--chart-6)', // Micro Bursts
  'var(--chart-4)', // Commute Flow
  'var(--chart-2)', // Deep Work
  'var(--chart-3)' // Marathons
] as const;

export const M3E_HEATMAP_SCALE = [
  'var(--md-sys-color-surface-container-high)', // 0h
  'color-mix(in srgb, var(--md-sys-color-primary) 26%, var(--md-sys-color-surface-container))', // Low
  'color-mix(in srgb, var(--md-sys-color-primary) 50%, var(--md-sys-color-surface-container))', // Medium
  'color-mix(in srgb, var(--md-sys-color-primary) 75%, var(--md-sys-color-surface-container))', // High
  'var(--md-sys-color-primary)' // Peak
] as const;

const LEGACY_HEX_TO_TOKEN: Record<string, string> = {
  '#6de09f': 'var(--chart-1)',
  '#72e2a5': 'var(--chart-1)',
  '#8afdb9': 'var(--chart-1)',
  '#1db954': 'var(--chart-1)',
  '#10b981': 'var(--chart-1)',
  '#22c55e': 'var(--chart-1)',
  '#b7c4ff': 'var(--chart-2)',
  '#b5c4ff': 'var(--chart-2)',
  '#818cf8': 'var(--chart-2)',
  '#6366f1': 'var(--chart-2)',
  '#3b82f6': 'var(--chart-2)',
  '#ffb599': 'var(--chart-3)',
  '#ffb59a': 'var(--chart-3)',
  '#fb923c': 'var(--chart-3)',
  '#f97316': 'var(--chart-3)',
  '#ffd97d': 'var(--chart-4)',
  '#fbbf24': 'var(--chart-4)',
  '#f59e0b': 'var(--chart-4)',
  '#eab308': 'var(--chart-4)',
  '#f2a2e8': 'var(--chart-5)',
  '#d0bcff': 'var(--chart-5)',
  '#a855f7': 'var(--chart-5)',
  '#ec4899': 'var(--chart-5)',
  '#7ad4f0': 'var(--chart-6)',
  '#38bdf8': 'var(--chart-6)',
  '#06b6d4': 'var(--chart-6)',
  '#ffb4ab': 'var(--md-sys-color-error)',
  '#f2b8b5': 'var(--md-sys-color-error)',
  '#ef4444': 'var(--md-sys-color-error)',
  '#f87171': 'var(--md-sys-color-error)',
  '#8a938b': 'var(--md-sys-color-outline)',
  '#6b7280': 'var(--md-sys-color-outline)',
  '#9ca3af': 'var(--md-sys-color-outline)'
};

/**
 * Maps any legacy palette hex (from cached payloads or backend responses)
 * to dynamic Material Design 3 Expressive CSS custom properties so charts
 * adapt live across all seed palettes.
 */
export function resolveM3EColor(
  rawColor: string | undefined,
  index: number,
  label?: string,
  palette: readonly string[] = M3E_CHART_PALETTE
): string {
  if (label) {
    const lower = label.toLowerCase();
    if (lower.includes('completed') || lower.includes('trackdone')) {
      return 'var(--md-sys-color-primary)';
    }
    if (lower.includes('skipped') || lower.includes('fwdbtn')) {
      return 'var(--md-sys-color-error)';
    }
    if (lower.includes('paused') || lower.includes('endplay')) {
      return 'var(--chart-4)';
    }
    if (lower.includes('back')) {
      return 'var(--chart-5)';
    }
    if (lower.includes('micro')) {
      return 'var(--chart-6)';
    }
    if (lower.includes('commute')) {
      return 'var(--chart-4)';
    }
    if (lower.includes('deep')) {
      return 'var(--chart-2)';
    }
    if (lower.includes('marathon')) {
      return 'var(--chart-3)';
    }
  }

  const normalized = rawColor?.trim().toLowerCase();
  if (normalized) {
    if (normalized.startsWith('var(--')) {
      return rawColor!.trim();
    }
    const mapped = LEGACY_HEX_TO_TOKEN[normalized];
    if (mapped) return mapped;
  }

  return palette[index % palette.length];
}

/**
 * Builds an SVG path for a vertical bar with rounded top corners and a flat baseline.
 */
export function roundedTopBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 6
): string {
  const h = Math.max(0, height);
  const w = Math.max(0, width);
  const r = Math.min(radius, w / 2, h / 2);
  if (r <= 0.1) {
    return `M ${x.toFixed(1)} ${y.toFixed(1)} h ${w.toFixed(1)} v ${h.toFixed(1)} h ${(-w).toFixed(1)} Z`;
  }
  const x2 = x + w;
  const y2 = y + h;
  return [
    `M ${x.toFixed(1)} ${y2.toFixed(1)}`,
    `V ${(y + r).toFixed(1)}`,
    `Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + r).toFixed(1)} ${y.toFixed(1)}`,
    `H ${(x2 - r).toFixed(1)}`,
    `Q ${x2.toFixed(1)} ${y.toFixed(1)} ${x2.toFixed(1)} ${(y + r).toFixed(1)}`,
    `V ${y2.toFixed(1)}`,
    'Z'
  ].join(' ');
}
