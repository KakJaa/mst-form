/**
 * Director — per-frame world settings for the single continuous world.
 * Every value is a pure function of the global frame (deterministic, seek-safe).
 */
import type {Highlights} from '../components/HeartAnatomy';
import {ramp, window01} from '../engine/geometry';
import {LEFT_ROUTES, LUNG_ROUTES, RIGHT_ROUTES} from '../engine/flowRoutes';

export type SimKey = 'right' | 'lung' | 'left' | 'all';
export type WorldCfg = {
  gain: number;
  exterior: number;
  light: number;
  vesselReveal: number;
  cutR: number;
  cutEdge: number;
  anatomy: number;
  highlight: Highlights;
  valveHighlight: Partial<Record<'tricuspid' | 'mitral' | 'pulmonary' | 'aortic', number>>;
  rvGhost: number;
  particles: Partial<Record<SimKey, number>>;
  lungs: number;
  body: number;
  systemic: number;
  systemicParticles: number;
  conduction: number;
  alveolar: number;
  alveolarPan: number;
  heartScale: number;
};

export const CUT_CENTER = {x: 520, y: 600};

export const director = (f: number): WorldCfg => {
  const cutR = f < 180 ? 0 : 960 * ramp(f, 186, 240);
  const s7ext = ramp(f, 1655, 1695);
  return {
    gain: ramp(f, 24, 46),
    exterior: f < 250 ? 1 : s7ext,
    light: ramp(f, 4, 40),
    vesselReveal: f < 180 ? ramp(f, 58, 122) : 1,
    cutR: f < 250 ? cutR : 0,
    cutEdge: window01(f, 188, 196, 226, 246),
    anatomy: f < 184 ? 0 : 1 - s7ext,
    highlight: {
      ra: Math.max(window01(f, 240, 256, 296, 312), 0.45 * window01(f, 440, 460, 520, 540)),
      la: Math.max(window01(f, 244, 260, 296, 312), 0.45 * window01(f, 975, 995, 1050, 1070)),
      rv: Math.max(window01(f, 300, 316, 356, 372), 0.35 * window01(f, 560, 580, 700, 719)),
      lv: Math.max(window01(f, 304, 320, 356, 372), 0.35 * window01(f, 1075, 1095, 1190, 1210)),
      septum: window01(f, 360, 376, 405, 419),
      wall: 0,
    },
    valveHighlight: {
      tricuspid: window01(f, 500, 515, 700, 719),
      pulmonary: window01(f, 650, 665, 710, 725),
      mitral: window01(f, 1040, 1055, 1150, 1165),
      aortic: window01(f, 1130, 1145, 1245, 1260),
    },
    rvGhost: window01(f, 1110, 1140, 1262, 1290),
    particles: {
      right: window01(f, 420, 440, 722, 745),
      lung: window01(f, 716, 740, 836, 856),
      left: window01(f, 930, 955, 1262, 1285),
      all: 0.85 * window01(f, 1262, 1290, 1640, 1668),
    },
    lungs: Math.max(window01(f, 722, 760, 950, 985), 0.9 * ramp(f, 1652, 1700)),
    body: ramp(f, 1688, 1742),
    systemic: ramp(f, 1696, 1745),
    systemicParticles: ramp(f, 1712, 1750),
    conduction: window01(f, 1262, 1272, 1600, 1619),
    alveolar: window01(f, 812, 842, 928, 956),
    alveolarPan: 300 * ramp(f, 895, 940),
    heartScale: 1,
  };
};

/** Particle simulations (deterministic, memoised) and the frame windows they cover. */
export const SIMS: Record<SimKey, {routes: string[]; perRoute: number; from: number; to: number; seed: number}> = {
  right: {routes: RIGHT_ROUTES, perRoute: 52, from: 405, to: 750, seed: 3},
  lung: {routes: LUNG_ROUTES, perRoute: 70, from: 700, to: 860, seed: 5},
  left: {routes: LEFT_ROUTES, perRoute: 46, from: 920, to: 1290, seed: 9},
  all: {routes: [...RIGHT_ROUTES, ...LEFT_ROUTES], perRoute: 30, from: 1255, to: 1670, seed: 13},
};

