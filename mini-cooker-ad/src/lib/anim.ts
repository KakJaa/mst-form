import {interpolate, Easing, random} from 'remotion';
export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const easeIO = Easing.bezier(0.45, 0, 0.2, 1);
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
export const easeIn = Easing.bezier(0.5, 0, 0.9, 0.4);
/** clamped tween with easing */
export const tw = (f: number, a: number, b: number, from = 0, to = 1, ease = easeIO) =>
  interpolate(f, [a, b], [from, to], {...clamp, easing: ease});
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rnd = (seed: string | number) => random(seed);
export const deg = (d: number) => (d * Math.PI) / 180;
/** damped overshoot 0..1 */
export const settle = (t: number, k = 7, w = 13) => {
  if (t <= 0) return 0;
  if (t >= 3) return 1;
  return 1 - Math.exp(-k * t) * Math.cos(w * t);
};
export const mixColor = (c1: string, c2: string, t: number) => {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  const m = a.map((v, i) => Math.round(lerp(v, b[i], Math.max(0, Math.min(1, t)))));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
};
/** irregular closed blob path (deterministic) */
export const blobPath = (r: number, seed: number, wob = 0.08, n = 48, sx = 1, sy = 1) => {
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + wob * Math.sin(3 * a + seed) + wob * 0.6 * Math.sin(5 * a + seed * 2.1) + wob * 0.35 * Math.sin(9 * a + seed * 0.7));
    pts.push(`${(Math.cos(a) * rr * sx).toFixed(1)},${(Math.sin(a) * rr * sy).toFixed(1)}`);
  }
  return 'M' + pts.join('L') + 'Z';
};
