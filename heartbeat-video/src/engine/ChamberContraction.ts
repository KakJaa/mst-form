/**
 * ChamberContraction — a smooth, small-amplitude displacement field.
 * Every anatomical point (walls, valves, vessels' roots, particles, conduction
 * fibres) is warped by the SAME field, so blood stays inside its chamber while the
 * muscle deforms locally. Cavities move more than the epicardium → the walls
 * visibly thicken in systole (no uniform scaling of the whole heart).
 */
import {CHAMBER_FIELD} from './anatomy';
import type {CardiacState} from './CardiacCycleController';
import {smoothstep, type P} from './geometry';

export type Activation = {ra: number; la: number; rv: number; lv: number};

export const activationFrom = (s: Pick<CardiacState, 'atrial' | 'ventricular'>, gain = 1): Activation => ({
  ra: s.atrial * gain,
  la: s.atrial * gain,
  rv: s.ventricular * gain,
  lv: s.ventricular * gain,
});

const ZERO: Activation = {ra: 0, la: 0, rv: 0, lv: 0};

export const warp = (p: P, act: Activation = ZERO): P => {
  let dx = 0;
  let dy = 0;
  for (const key of ['ra', 'la', 'rv', 'lv'] as const) {
    const a = act[key];
    if (!a) continue;
    const {c, r, s} = CHAMBER_FIELD[key];
    const vx = c.x - p.x;
    const vy = c.y - p.y;
    const d = Math.hypot(vx, vy);
    // local cavity field (strong, compact) + myocardial mass field (weak, broad)
    const local = smoothstep(1.55 * r, 0.55 * r, d);
    const broad = smoothstep(2.4 * r, 0.8 * r, d) * 0.28;
    const k = a * s * (local + broad);
    dx += vx * k;
    dy += vy * k;
  }
  // Ventricular systole also draws the AV plane (base) toward the apex slightly.
  const v = Math.max(act.rv, act.lv);
  if (v) {
    const band = smoothstep(780, 620, p.y) * smoothstep(400, 520, p.y) * smoothstep(120, 200, p.x) * smoothstep(900, 840, p.x);
    dx += 0.18 * 22 * v * band;
    dy += 22 * v * band;
  }
  return {x: p.x + dx, y: p.y + dy};
};

export const warpAll = (pts: P[], act: Activation) => pts.map((p) => warp(p, act));
