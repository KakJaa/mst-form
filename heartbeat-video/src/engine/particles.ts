/**
 * Deterministic procedural blood-particle simulation.
 * • Seeded initial conditions, fixed integration steps in cycle-space (φ), no wall clock.
 * • Speeds come from CardiacCycleController flows (never negative → no backflow).
 * • A particle approaching a CLOSED valve slows and parks at its own seeded depth upstream,
 *   so chambers visibly fill; it can cross a valve plane only while that valve is open.
 * • Results are memoised per (routes, frame window) so every frame renders identically.
 */
import {phiAt, stateAtPhi, type CardiacState} from './CardiacCycleController';
import {getRoute, type Layer, type Route, type ValveId} from './flowRoutes';
import {clamp, prng} from './geometry';

export type Particle = {
  route: number;
  s: number;
  lane: number;
  depth: number;
  seed: number;
};

export type ParticleFrame = {
  x: number;
  y: number;
  angle: number;
  speed: number;
  layer: Layer;
  alpha: number;
  route: number;
  /** true inside chambers (atrium/ventricle): follows the myocardial deformation field */
  warp: boolean;
  /** distance travelled since start; used for oxygenation transitions */
  s: number;
  seed: number;
}[];

export const GAIN = {
  venous: 260,
  atrialAv: 900,
  fill: 1250,
  eject: 2300,
  arterial: 700,
};

const GATE_PARK_GAP = 14;
const PILE_SPAN: Record<ValveId, number> = {tricuspid: 230, mitral: 210, pulmonary: 480, aortic: 500};

const speedFor = (r: Route, p: Particle, st: CardiacState): number => {
  const sec = r.sectionAt(p.s);
  let v: number;
  if (sec === 'vein') v = st.flow.venous * GAIN.venous;
  else if (sec === 'atrium') v = st.flow.venous * GAIN.venous * 0.6 + st.flow.av * GAIN.atrialAv;
  else if (sec === 'ventricle') v = st.flow.av * GAIN.fill + st.flow.eject * GAIN.eject;
  else v = st.flow.arterial * GAIN.arterial;
  // gate ahead?
  const gate = r.gates.find((g) => g.s > p.s - 0.001);
  if (gate) {
    const open = st.valves[gate.valve];
    const stop = gate.s - GATE_PARK_GAP - p.depth * PILE_SPAN[gate.valve];
    const pile = clamp((stop - p.s) / 45);
    const nearPlane = gate.s - p.s < GATE_PARK_GAP + 2;
    const eff = open < 0.05 && nearPlane ? 0 : open + (1 - open) * pile;
    v *= eff;
  }
  return Math.max(0, v);
};

export type SimSpec = {
  routes: string[];
  perRoute: number;
  from: number;
  to: number;
  seed: number;
  warmupCycles?: number;
};

const MEMO = new Map<string, ParticleFrame[]>();

export const simulate = (spec: SimSpec): ParticleFrame[] => {
  const key = JSON.stringify(spec);
  const hit = MEMO.get(key);
  if (hit) return hit;
  const rnd = prng(spec.seed);
  const routes = spec.routes.map(getRoute);
  const parts: Particle[] = [];
  routes.forEach((r, ri) => {
    const n = Math.round(spec.perRoute * r.weight);
    for (let i = 0; i < n; i++) {
      parts.push({route: ri, s: ((i + rnd()) / n) * r.line.length, lane: rnd() * 2 - 1, depth: rnd(), seed: rnd()});
    }
  });
  const step = (phiA: number, phiB: number) => {
    const n = Math.max(1, Math.ceil((phiB - phiA) / 0.0025));
    const d = (phiB - phiA) / n;
    for (let k = 0; k < n; k++) {
      const st = stateAtPhi(phiA + d * (k + 0.5));
      for (const p of parts) {
        const r = routes[p.route];
        p.s += speedFor(r, p, st) * d;
        if (p.s >= r.line.length) {
          p.s -= r.line.length;
          p.depth = (p.depth + 0.618034) % 1; // deterministic re-seeding of parking depth
        }
      }
    }
  };
  const phi0 = phiAt(spec.from);
  step(phi0 - (spec.warmupCycles ?? 4), phi0);
  const frames: ParticleFrame[] = [];
  for (let fr = spec.from; fr <= spec.to; fr++) {
    if (fr > spec.from) step(phiAt(fr - 1), phiAt(fr));
    const st = stateAtPhi(phiAt(fr));
    const dphi = phiAt(fr + 1) - phiAt(fr);
    frames.push(
      parts.map((p) => {
        const r = routes[p.route];
        const c = r.line.at(p.s);
        const hw = r.hwAt(p.s);
        const wob = 0.12 * Math.sin(p.s * 0.02 + p.seed * 40);
        const lane = clamp(p.lane * 0.86 + wob, -0.92, 0.92);
        const x = c.x - c.ty * lane * hw;
        const y = c.y + c.tx * lane * hw;
        const L = r.line.length;
        const alpha = clamp(p.s / 50) * clamp((L - p.s) / 50);
        return {
          x,
          y,
          angle: (Math.atan2(c.ty, c.tx) * 180) / Math.PI,
          speed: speedFor(r, p, st) * dphi,
          layer: r.layerAt(p.s),
          alpha,
          route: p.route,
          warp: (() => {
            const sec = r.sectionAt(p.s);
            return sec === 'atrium' || sec === 'ventricle';
          })(),
          s: p.s,
          seed: p.seed,
        };
      }),
    );
  }
  MEMO.set(key, frames);
  return frames;
};

/** Raw particle state stepping for validation (exposes s before/after per step). */
export const debugSim = simulate;
