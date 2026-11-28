/**
 * CardiacCycleController — the single physiological model used by every scene.
 *
 * EDUCATIONAL TIME vs PHYSIOLOGICAL TIME
 *   The video clock (frames) is mapped onto a cumulative cycle coordinate φ
 *   (φ = beat index + fraction). Scenes slow the mapping down for teaching;
 *   the *order* and *relative structure* of the canonical cycle never change.
 *   Nothing here is a quantitative pressure or fluid-dynamics simulation —
 *   curves are schematic shapes chosen to show the correct sequence.
 *
 * CANONICAL CYCLE (fraction f of one beat, starting when the AV valves open)
 *   0.00–0.48  Ventricular filling (rapid + slow). AV valves OPEN, semilunar CLOSED.
 *   0.48–0.62  Atrial systole. AV OPEN, semilunar CLOSED.
 *   0.62–0.68  Isovolumetric contraction. ALL FOUR CLOSED. (AV closure → S1)
 *   0.68–0.92  Ventricular ejection. AV CLOSED, semilunar OPEN.
 *   0.92–1.00  Isovolumetric relaxation. ALL FOUR CLOSED. (semilunar closure → S2)
 *   Both ventricles contract together; right and left valves move together.
 */
import {clamp, smoothstep} from './geometry';

export const PHASE = {
  fillEnd: 0.48,
  atrialEnd: 0.62, // AV valves close here (S1)
  ivcEnd: 0.68, // semilunar valves open here
  ejectEnd: 0.92, // semilunar valves close here (S2)
} as const;

/** (frame, φ) keyframes. Fractions chosen so each scene's choreography lands on the right phase. */
export const PHI_KEYS: [number, number][] = [
  [0, 0.3],
  [30, 0.62],
  [180, 4.0], // S01 steady rhythm
  [420, 8.8], // S02 calm rhythm (slowed)
  // S03 right heart (educational slow motion)
  [510, 9.0], // 17 s tricuspid opens
  [600, 9.48], // 20 s atrial contraction begins
  [660, 9.62], // 22 s tricuspid closes
  [675, 9.68], // 22.5 s pulmonary valve opens
  [720, 9.8],
  // S04 lungs (heart off-focus)
  [960, 10.8],
  // S05 left heart
  [1050, 11.0], // 35 s mitral opens
  [1110, 11.62], // 37 s mitral closes
  [1140, 11.68], // 38 s aortic opens
  [1260, 11.92], // 42 s aortic closes
  // S06 detailed cycle synchronised with conduction overlay
  [1275, 12.0],
  [1365, 12.48], // 45.5 s atria contract (after atrial depolarisation 44–46 s)
  [1410, 12.6],
  [1470, 12.62], // 49 s AV valves close; isovolumetric contraction
  [1485, 12.68], // 49.5 s semilunar valves open
  [1545, 12.92], // 51.5 s semilunar close; isovolumetric relaxation
  [1560, 13.0], // 52 s AV valves open; filling
  [1620, 13.35],
  // S07 continuous rhythm
  [1800, 18.35],
];

export const phiAt = (frame: number): number => {
  const k = PHI_KEYS;
  if (frame <= k[0][0]) return k[0][1] + (frame - k[0][0]) * ((k[1][1] - k[0][1]) / (k[1][0] - k[0][0]));
  for (let i = 1; i < k.length; i++) {
    if (frame <= k[i][0]) {
      const [f0, p0] = k[i - 1];
      const [f1, p1] = k[i];
      return p0 + ((frame - f0) / (f1 - f0)) * (p1 - p0);
    }
  }
  const [fa, pa] = k[k.length - 2];
  const [fb, pb] = k[k.length - 1];
  return pb + (frame - fb) * ((pb - pa) / (fb - fa));
};

export type PhaseName =
  | 'Ventricular filling'
  | 'Atrial contraction'
  | 'Isovolumetric contraction'
  | 'Ventricular ejection'
  | 'Isovolumetric relaxation';

export const phaseName = (f: number): PhaseName =>
  f < PHASE.fillEnd
    ? 'Ventricular filling'
    : f < PHASE.atrialEnd
      ? 'Atrial contraction'
      : f < PHASE.ivcEnd
        ? 'Isovolumetric contraction'
        : f < PHASE.ejectEnd
          ? 'Ventricular ejection'
          : 'Isovolumetric relaxation';

export type CardiacState = {
  phi: number;
  f: number;
  beat: number;
  phase: PhaseName;
  /** 0 relaxed → 1 fully contracted */
  atrial: number;
  ventricular: number;
  /** valve openness 0 closed → 1 open (pressure-driven by phase) */
  valves: {tricuspid: number; mitral: number; pulmonary: number; aortic: number};
  /** schematic relative flow rates (path units per cycle), all ≥ 0: blood never reverses */
  flow: {venous: number; av: number; eject: number; arterial: number};
};

const frac = (x: number) => x - Math.floor(x);

export const atrialContraction = (f: number) =>
  smoothstep(PHASE.fillEnd, 0.56, f) * (1 - smoothstep(0.58, 0.72, f));

export const ventricularContraction = (f: number) => {
  // isovolumetric: wall tension builds (small shape change, no ejection)
  const ivc = 0.15 * smoothstep(PHASE.atrialEnd, PHASE.ivcEnd, f);
  const ej = 0.85 * smoothstep(PHASE.ivcEnd, PHASE.ejectEnd - 0.02, f);
  const rise = f >= PHASE.atrialEnd ? ivc + ej : 0;
  // relaxation: holds during IVR (volume constant), releases during rapid filling (wraps)
  const relaxTail = f < 0.3 ? 0.85 * (1 - smoothstep(0, 0.28, f)) : 0;
  const ivr = f >= PHASE.ejectEnd ? 1 - 0.15 * smoothstep(PHASE.ejectEnd, 1, f) : 0;
  return f >= PHASE.ejectEnd ? ivr : Math.max(rise, relaxTail);
};

const avOpen = (f: number) =>
  f < PHASE.atrialEnd ? smoothstep(0, 0.025, f) * (1 - smoothstep(PHASE.atrialEnd - 0.02, PHASE.atrialEnd, f)) : 0;
const slOpen = (f: number) =>
  f >= PHASE.ivcEnd && f < PHASE.ejectEnd
    ? smoothstep(PHASE.ivcEnd, PHASE.ivcEnd + 0.025, f) *
      (1 - smoothstep(PHASE.ejectEnd - 0.025, PHASE.ejectEnd, f))
    : 0;

export const stateAtPhi = (phi: number): CardiacState => {
  const f = frac(phi);
  const av = avOpen(f);
  const sl = slOpen(f);
  // E wave (rapid filling) + A wave (atrial kick); diastasis between
  const eWave = Math.exp(-(((f - 0.1) / 0.08) ** 2));
  const aWave = Math.exp(-(((f - 0.56) / 0.04) ** 2));
  const avFlow = av * (0.25 + 1.6 * eWave + 1.4 * aWave);
  const ejShape = sl * (0.35 + 1.4 * Math.exp(-(((f - 0.76) / 0.07) ** 2)));
  // venous return continues while the AV valves are closed (atria fill); dips in atrial systole
  const venous = 0.55 + 0.45 * (f >= PHASE.atrialEnd ? 1 : 0) - 0.4 * aWave;
  return {
    phi,
    f,
    beat: Math.floor(phi),
    phase: phaseName(f),
    atrial: atrialContraction(f),
    ventricular: ventricularContraction(f),
    valves: {tricuspid: av, mitral: av, pulmonary: sl, aortic: sl},
    flow: {venous: clamp(venous, 0.1, 2), av: avFlow, eject: ejShape, arterial: 0.3 + ejShape},
  };
};

export const cardiacState = (frame: number): CardiacState => stateAtPhi(phiAt(frame));

/** Frames at which valve closures occur — used for S1 / S2 heart-sound cues. */
export const valveEvents = (fromFrame = 0, toFrame = 1800) => {
  const out: {frame: number; type: 'S1' | 'S2'; phi: number}[] = [];
  let prev = phiAt(fromFrame);
  for (let fr = fromFrame + 1; fr <= toFrame; fr++) {
    const cur = phiAt(fr);
    for (let b = Math.floor(prev); b <= Math.floor(cur); b++) {
      for (const [x, type] of [
        [PHASE.atrialEnd, 'S1'],
        [PHASE.ejectEnd, 'S2'],
      ] as const) {
        const target = b + x;
        if (prev < target && cur >= target) {
          const sub = (target - prev) / (cur - prev);
          out.push({frame: fr - 1 + sub, type, phi: target});
        }
      }
    }
    prev = cur;
  }
  return out;
};
