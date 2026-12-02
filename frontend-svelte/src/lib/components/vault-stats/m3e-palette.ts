export const M3E_CHART_PALETTE = [
  '#6de09f', // Spring Mint (Primary)
  '#b7c4ff', // Periwinkle (Secondary)
  '#ffb599', // Warm Coral (Tertiary)
  '#ffd97d', // Marigold
  '#f2a2e8', // Orchid
  '#7ad4f0' // Sky
] as const;

export const M3E_SESSION_PALETTE = [
  '#6de09f', // Micro Bursts
  '#b7c4ff', // Commute Flow
  '#ffd97d', // Deep Work
  '#ffb599' // Marathons
] as const;

export const M3E_HEATMAP_SCALE = [
  '#191d1a', // 0h (Container Low)
  '#0d3b26', // Low
  '#176841', // Medium
  '#38a86d', // High
  '#6de09f' // Peak (Spring Mint)
] as const;

const M3E_VALID_COLORS = new Set<string>([
  ...M3E_CHART_PALETTE,
  '#ffb4ab', // Error
  '#8a938b' // Outline
]);

/**
 * Maps any legacy palette hex (from cached payloads or older API responses)
 * to the canonical Material Design 3 Expressive chart palette.
 */
export function resolveM3EColor(
  rawColor: string | undefined,
  index: number,
  label?: string,
  palette: readonly string[] = M3E_CHART_PALETTE
): string {
  const normalized = rawColor?.trim().toLowerCase();
  if (normalized && M3E_VALID_COLORS.has(normalized)) {
    return normalized;
  }

  if (label) {
    const lower = label.toLowerCase();
    if (lower.includes('completed') || lower.includes('trackdone')) return '#6de09f';
    if (lower.includes('skipped') || lower.includes('fwdbtn')) return '#ffb4ab';
    if (lower.includes('paused') || lower.includes('endplay')) return '#ffd97d';
    if (lower.includes('back')) return '#ffb599';
    if (lower.includes('marathon')) return '#ffb599';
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
