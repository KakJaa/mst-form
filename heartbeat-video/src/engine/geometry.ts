// Deterministic geometry helpers (no Math.random, no timers).
export type P = {x: number; y: number};

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => {
  const k = clamp(t);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
/** 0→1 over [a,b] with smooth easing; frame helper. */
export const ramp = (x: number, a: number, b: number) => easeInOut((x - a) / (b - a));
export const window01 = (x: number, a: number, b: number, c: number, d: number) =>
  Math.min(ramp(x, a, b), 1 - ramp(x, c, d));

/** Seeded PRNG (mulberry32) — identical sequence on every render. */
export const prng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const f = (n: number) => (Math.round(n * 10) / 10).toString();

/** Closed Catmull-Rom spline through points → SVG cubic Bézier path. */
export const closedPath = (pts: P[], tension = 1): string => {
  const n = pts.length;
  let d = `M${f(pts[0].x)},${f(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = {x: p1.x + ((p2.x - p0.x) / 6) * tension, y: p1.y + ((p2.y - p0.y) / 6) * tension};
    const c2 = {x: p2.x - ((p3.x - p1.x) / 6) * tension, y: p2.y - ((p3.y - p1.y) / 6) * tension};
    d += `C${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(p2.x)},${f(p2.y)}`;
  }
  return d + 'Z';
};

/** Open Catmull-Rom spline (endpoints duplicated) → SVG path. */
export const openPath = (pts: P[], tension = 1): string => {
  const n = pts.length;
  let d = `M${f(pts[0].x)},${f(pts[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const c1 = {x: p1.x + ((p2.x - p0.x) / 6) * tension, y: p1.y + ((p2.y - p0.y) / 6) * tension};
    const c2 = {x: p2.x - ((p3.x - p1.x) / 6) * tension, y: p2.y - ((p3.y - p1.y) / 6) * tension};
    d += `C${f(c1.x)},${f(c1.y)} ${f(c2.x)},${f(c2.y)} ${f(p2.x)},${f(p2.y)}`;
  }
  return d;
};

const bez = (p1: P, c1: P, c2: P, p2: P, t: number): P => {
  const u = 1 - t;
  return {
    x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x,
    y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y,
  };
};

/** Sample a Catmull-Rom spline densely into a polyline. */
export const sampleSpline = (pts: P[], closed: boolean, perSeg = 16): P[] => {
  const n = pts.length;
  const out: P[] = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const p1 = pts[i % n];
    const p2 = pts[(i + 1) % n];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)];
    const c1 = {x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6};
    const c2 = {x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6};
    for (let k = 0; k < perSeg; k++) out.push(bez(p1, c1, c2, p2, k / perSeg));
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
};

/** Arc-length parameterised polyline. */
export class Polyline {
  pts: P[];
  cum: number[];
  length: number;
  constructor(pts: P[]) {
    this.pts = pts;
    this.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    this.length = this.cum[this.cum.length - 1];
  }
  /** position + unit tangent at arc length s */
  at(s: number): {x: number; y: number; tx: number; ty: number} {
    const L = this.length;
    const ss = clamp(s, 0, L);
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= ss) lo = mid;
      else hi = mid;
    }
    const a = this.pts[lo];
    const b = this.pts[hi];
    const seg = this.cum[hi] - this.cum[lo] || 1;
    const t = (ss - this.cum[lo]) / seg;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return {x: a.x + dx * t, y: a.y + dy * t, tx: dx / len, ty: dy / len};
  }
  /** arc length of the vertex closest to p */
  project(p: P): number {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < this.pts.length; i++) {
      const d = (this.pts[i].x - p.x) ** 2 + (this.pts[i].y - p.y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return this.cum[best];
  }
  toPath(): string {
    return this.pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)},${f(p.y)}`).join('');
  }
}

/** Even-odd point-in-polygon. */
export const pointInPolygon = (p: P, poly: P[]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
};

/** Signed distance-ish: min distance from p to polygon edges. */
export const distToPolygon = (p: P, poly: P[]): number => {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1));
    best = Math.min(best, Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y));
  }
  return best;
};

/** Thick tube outline around a centreline (for vessel lumens as polygons). */
export const tubePolygon = (center: P[], halfWidths: number[] | number): P[] => {
  const line = sampleSpline(center, false, 12);
  const n = line.length;
  const hw = (i: number) => {
    if (typeof halfWidths === 'number') return halfWidths;
    const t = (i / (n - 1)) * (halfWidths.length - 1);
    const k = Math.floor(t);
    const r = t - k;
    return lerp(halfWidths[k], halfWidths[Math.min(halfWidths.length - 1, k + 1)], r);
  };
  const left: P[] = [];
  const right: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const w = hw(i);
    left.push({x: line[i].x + nx * w, y: line[i].y + ny * w});
    right.push({x: line[i].x - nx * w, y: line[i].y - ny * w});
  }
  return [...left, ...right.reverse()];
};

export const polyPath = (poly: P[]) =>
  poly.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)},${f(p.y)}`).join('') + 'Z';
