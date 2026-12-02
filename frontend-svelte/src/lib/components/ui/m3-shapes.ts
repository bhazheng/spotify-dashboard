export type M3ShapeKind =
  | 'cookie4'
  | 'cookie6'
  | 'cookie7'
  | 'cookie9'
  | 'cookie12'
  | 'softBurst'
  | 'clover4'
  | 'sunny'
  | 'flower'
  | 'squircle'
  | 'pill'
  | 'arch';

interface Point {
  x: number;
  y: number;
}

const SAMPLES = 72;

function samplePolar(radiusFn: (theta: number) => number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const theta = (i / SAMPLES) * Math.PI * 2 - Math.PI / 2;
    const r = radiusFn(theta);
    pts.push({
      x: 50 + r * Math.cos(theta),
      y: 50 + r * Math.sin(theta)
    });
  }
  return pts;
}

function sampleRoundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  rTop: number,
  rBottom: number
): Point[] {
  // Sample perimeter clockwise starting from top-center (12 o'clock)
  const cx = x + w / 2;
  const topY = y;
  const bottomY = y + h;
  const leftX = x;
  const rightX = x + w;
  const rt = Math.min(rTop, w / 2, h / 2);
  const rb = Math.min(rBottom, w / 2, h / 2);

  type Seg = { len: number; sample: (t: number) => Point };
  const rawSegs: Seg[] = [
    // Top-right flat
    {
      len: Math.max(0, w / 2 - rt),
      sample: (t) => ({ x: cx + t * (w / 2 - rt), y: topY })
    },
    // Top-right corner
    {
      len: (Math.PI / 2) * rt,
      sample: (t) => {
        const a = -Math.PI / 2 + t * (Math.PI / 2);
        return { x: rightX - rt + rt * Math.cos(a), y: topY + rt + rt * Math.sin(a) };
      }
    },
    // Right vertical
    {
      len: Math.max(0, h - rt - rb),
      sample: (t) => ({ x: rightX, y: topY + rt + t * (h - rt - rb) })
    },
    // Bottom-right corner
    {
      len: (Math.PI / 2) * rb,
      sample: (t) => {
        const a = t * (Math.PI / 2);
        return { x: rightX - rb + rb * Math.cos(a), y: bottomY - rb + rb * Math.sin(a) };
      }
    },
    // Bottom horizontal
    {
      len: Math.max(0, w - 2 * rb),
      sample: (t) => ({ x: rightX - rb - t * (w - 2 * rb), y: bottomY })
    },
    // Bottom-left corner
    {
      len: (Math.PI / 2) * rb,
      sample: (t) => {
        const a = Math.PI / 2 + t * (Math.PI / 2);
        return { x: leftX + rb + rb * Math.cos(a), y: bottomY - rb + rb * Math.sin(a) };
      }
    },
    // Left vertical
    {
      len: Math.max(0, h - rt - rb),
      sample: (t) => ({ x: leftX, y: bottomY - rb - t * (h - rt - rb) })
    },
    // Top-left corner
    {
      len: (Math.PI / 2) * rt,
      sample: (t) => {
        const a = Math.PI + t * (Math.PI / 2);
        return { x: leftX + rt + rt * Math.cos(a), y: topY + rt + rt * Math.sin(a) };
      }
    },
    // Top-left flat back to cx
    {
      len: Math.max(0, w / 2 - rt),
      sample: (t) => ({ x: leftX + rt + t * (w / 2 - rt), y: topY })
    }
  ];
  const segs = rawSegs.filter((s) => s.len > 0.0001);

  const totalLen = segs.reduce((acc, s) => acc + s.len, 0);
  const pts: Point[] = [];

  for (let i = 0; i < SAMPLES; i++) {
    let target = (i / SAMPLES) * totalLen;
    for (const seg of segs) {
      if (target <= seg.len) {
        pts.push(seg.sample(target / seg.len));
        break;
      }
      target -= seg.len;
    }
  }
  return pts;
}

export function pointsToSmoothSvgPath(pts: Point[]): string {
  const n = pts.length;
  if (n === 0) return '';
  const f = (v: number) => v.toFixed(2);
  let d = `M ${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${f(cp1x)} ${f(cp1y)}, ${f(cp2x)} ${f(cp2y)}, ${f(p2.x)} ${f(p2.y)}`;
  }
  return `${d} Z`;
}

const SHAPE_POINTS: Record<M3ShapeKind, Point[]> = {
  cookie4: samplePolar((t) => 41 + 6.4 * Math.cos(4 * (t - Math.PI / 4))),
  cookie6: samplePolar((t) => 42.5 + 5.2 * Math.cos(6 * t)),
  cookie7: samplePolar((t) => 43 + 4.8 * Math.cos(7 * (t + Math.PI / 2))),
  cookie9: samplePolar((t) => 43.5 + 4.1 * Math.cos(9 * (t + Math.PI / 2))),
  cookie12: samplePolar((t) => 44.2 + 3.4 * Math.cos(12 * t)),
  softBurst: samplePolar((t) => 38.5 + 9.2 * Math.pow(0.5 + 0.5 * Math.cos(10 * t), 1.35)),
  clover4: samplePolar((t) => 32.5 + 14.5 * Math.pow(0.5 + 0.5 * Math.cos(4 * (t - Math.PI / 4)), 0.85)),
  sunny: samplePolar((t) => 40 + 8.0 * Math.pow(0.5 + 0.5 * Math.cos(8 * t), 1.6)),
  flower: samplePolar((t) => 34 + 13.5 * Math.pow(0.5 + 0.5 * Math.cos(6 * t), 0.72)),
  squircle: samplePolar((t) => {
    const c = Math.abs(Math.cos(t));
    const s = Math.abs(Math.sin(t));
    const denom = Math.pow(Math.pow(c, 4.2) + Math.pow(s, 4.2), 1 / 4.2);
    return 46 / (denom || 1);
  }),
  pill: sampleRoundedRect(4, 18, 92, 64, 32, 32),
  arch: sampleRoundedRect(8, 6, 84, 88, 42, 16)
};

export const M3_SHAPE_PATHS: Record<M3ShapeKind, string> = Object.fromEntries(
  (Object.keys(SHAPE_POINTS) as M3ShapeKind[]).map((key) => [
    key,
    pointsToSmoothSvgPath(SHAPE_POINTS[key])
  ])
) as Record<M3ShapeKind, string>;

export function interpolateM3ShapePath(from: M3ShapeKind, to: M3ShapeKind, progress: number): string {
  const a = SHAPE_POINTS[from] ?? SHAPE_POINTS.softBurst;
  const b = SHAPE_POINTS[to] ?? SHAPE_POINTS.cookie9;
  const t = Math.max(0, Math.min(1, progress));
  const blended: Point[] = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    blended[i] = {
      x: a[i].x + (b[i].x - a[i].x) * t,
      y: a[i].y + (b[i].y - a[i].y) * t
    };
  }
  return pointsToSmoothSvgPath(blended);
}
