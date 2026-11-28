/**
 * BloodFlowPath definitions — centrelines that stay inside vessel/chamber lumens.
 * Each waypoint: x, y, half-width of the particle band, section, render layer.
 * Gates mark valve planes. The order of waypoints IS the circulation order:
 *   body → vena cava → RA → tricuspid → RV → pulmonary valve → pulmonary arteries → lungs
 *   lungs → pulmonary veins → LA → mitral → LV → aortic valve → aorta → body
 */
import {Polyline, sampleSpline, type P} from './geometry';

export type Section = 'vein' | 'atrium' | 'ventricle' | 'artery';
export type Layer = 'behind' | 'chambers' | 'rv' | 'front' | 'lung';
export type ValveId = 'tricuspid' | 'mitral' | 'pulmonary' | 'aortic';
type WP = [number, number, number, Section, Layer, ValveId?];

export type RouteDef = {id: string; oxy: 'poor' | 'rich'; wps: WP[]; weight: number};

export type Route = RouteDef & {
  line: Polyline;
  hwAt: (s: number) => number;
  sectionAt: (s: number) => Section;
  layerAt: (s: number) => Layer;
  gates: {valve: ValveId; s: number}[];
};

// ── Right heart ────────────────────────────────────────────────────────────
const SVC_IN: WP[] = [
  [262, -110, 20, 'vein', 'chambers'],
  [263, 60, 22, 'vein', 'chambers'],
  [268, 220, 22, 'vein', 'chambers'],
  [276, 330, 40, 'atrium', 'chambers'],
  [286, 420, 66, 'atrium', 'chambers'],
];
const IVC_IN: WP[] = [
  [168, 1110, 20, 'vein', 'chambers'],
  [165, 860, 22, 'vein', 'chambers'],
  [172, 700, 22, 'vein', 'chambers'],
  [196, 600, 22, 'atrium', 'chambers'],
  [240, 520, 40, 'atrium', 'chambers'],
  [290, 470, 56, 'atrium', 'chambers'],
];
const RIGHT_HEART: WP[] = [
  [314, 520, 50, 'atrium', 'chambers'],
  [322, 579, 50, 'ventricle', 'rv', 'tricuspid'],
  [336, 650, 60, 'ventricle', 'rv'],
  [400, 730, 60, 'ventricle', 'rv'],
  [470, 720, 46, 'ventricle', 'rv'],
  [500, 620, 34, 'ventricle', 'rv'],
  [505, 520, 26, 'ventricle', 'rv'],
  [514, 440, 22, 'ventricle', 'rv'],
  [532, 370, 18, 'ventricle', 'rv'],
  [545, 300, 16, 'artery', 'rv', 'pulmonary'],
  [554, 240, 20, 'artery', 'rv'],
  [588, 192, 18, 'artery', 'rv'],
];
const LPA_OUT: WP[] = [
  [610, 174, 16, 'artery', 'rv'],
  [640, 168, 14, 'artery', 'front'],
  [700, 160, 14, 'artery', 'front'],
  [800, 168, 14, 'artery', 'front'],
  [900, 190, 14, 'artery', 'front'],
  [1000, 220, 14, 'artery', 'front'],
];
const RPA_OUT: WP[] = [
  [560, 180, 14, 'artery', 'behind'],
  [500, 182, 14, 'artery', 'behind'],
  [400, 186, 14, 'artery', 'behind'],
  [300, 190, 14, 'artery', 'behind'],
  [180, 204, 14, 'artery', 'behind'],
  [60, 226, 14, 'artery', 'behind'],
];

// ── Left heart ─────────────────────────────────────────────────────────────
const LPV_SUP: WP[] = [
  [1010, 300, 11, 'vein', 'chambers'],
  [940, 320, 11, 'vein', 'chambers'],
  [880, 340, 11, 'vein', 'chambers'],
  [800, 366, 34, 'atrium', 'chambers'],
  [730, 400, 60, 'atrium', 'chambers'],
];
const LPV_INF: WP[] = [
  [1010, 460, 11, 'vein', 'chambers'],
  [940, 440, 11, 'vein', 'chambers'],
  [880, 425, 11, 'vein', 'chambers'],
  [800, 420, 18, 'atrium', 'chambers'],
  [730, 420, 56, 'atrium', 'chambers'],
];
const RPV_SUP: WP[] = [
  [40, 330, 10, 'vein', 'behind'],
  [160, 340, 10, 'vein', 'behind'],
  [300, 350, 10, 'vein', 'behind'],
  [450, 360, 10, 'vein', 'behind'],
  [602, 364, 11, 'vein', 'behind'],
  [622, 368, 16, 'atrium', 'chambers'],
  [680, 400, 50, 'atrium', 'chambers'],
];
const LEFT_HEART: WP[] = [
  [708, 452, 46, 'atrium', 'chambers'],
  [708, 492, 50, 'ventricle', 'chambers', 'mitral'],
  [712, 580, 58, 'ventricle', 'chambers'],
  [712, 690, 52, 'ventricle', 'chambers'],
  [676, 770, 38, 'ventricle', 'chambers'],
  [640, 690, 32, 'ventricle', 'chambers'],
  [616, 600, 28, 'ventricle', 'chambers'],
  [572, 518, 18, 'ventricle', 'chambers'],
  [500, 468, 15, 'ventricle', 'chambers'],
  [470, 422, 14, 'artery', 'chambers', 'aortic'],
  [458, 330, 24, 'artery', 'chambers'],
  [432, 220, 24, 'artery', 'chambers'],
  [442, 120, 24, 'artery', 'chambers'],
];
const AORTA_DESC: WP[] = [
  [500, 50, 24, 'artery', 'chambers'],
  [600, 30, 24, 'artery', 'chambers'],
  [690, 60, 24, 'artery', 'chambers'],
  [742, 150, 24, 'artery', 'behind'],
  [760, 260, 24, 'artery', 'behind'],
  [768, 420, 24, 'artery', 'behind'],
  [770, 640, 24, 'artery', 'behind'],
];
const BRACHIO: WP[] = [
  [470, 70, 9, 'artery', 'chambers'],
  [462, 0, 9, 'artery', 'chambers'],
  [450, -120, 9, 'artery', 'chambers'],
];
const LCCA: WP[] = [
  [560, 40, 6, 'artery', 'chambers'],
  [568, -40, 6, 'artery', 'chambers'],
  [572, -120, 6, 'artery', 'chambers'],
];

// ── Pulmonary circuit (lung branches) ──────────────────────────────────────
const PV_TO_TRUNK: WP[] = [
  [532, 370, 18, 'ventricle', 'rv'],
  [545, 300, 16, 'artery', 'rv', 'pulmonary'],
  [554, 240, 20, 'artery', 'rv'],
  [588, 192, 18, 'artery', 'rv'],
];
const LUNG_L: WP[] = [
  [1060, 250, 13, 'artery', 'lung'],
  [1110, 360, 12, 'artery', 'lung'],
  [1140, 480, 10, 'artery', 'lung'],
  [1160, 580, 8, 'artery', 'lung'],
  [1170, 660, 6, 'artery', 'lung'],
];
const LUNG_R: WP[] = [
  [0, 260, 13, 'artery', 'lung'],
  [-70, 360, 12, 'artery', 'lung'],
  [-130, 480, 10, 'artery', 'lung'],
  [-170, 600, 8, 'artery', 'lung'],
  [-190, 700, 6, 'artery', 'lung'],
];
const LUNG_VEIN_L: WP[] = [
  [1200, 760, 6, 'vein', 'lung'],
  [1150, 640, 8, 'vein', 'lung'],
  [1090, 540, 10, 'vein', 'lung'],
  [1010, 460, 11, 'vein', 'chambers'],
  [940, 440, 11, 'vein', 'chambers'],
  [880, 425, 11, 'vein', 'chambers'],
  [820, 420, 11, 'vein', 'chambers'],
];

export const ROUTE_DEFS: RouteDef[] = [
  {id: 'pa-lung-l', oxy: 'poor', wps: [...PV_TO_TRUNK, ...LPA_OUT, ...LUNG_L], weight: 1},
  {id: 'pa-lung-r', oxy: 'poor', wps: [...PV_TO_TRUNK, ...RPA_OUT, ...LUNG_R], weight: 0.9},
  {id: 'lung-pv-l', oxy: 'rich', wps: [...LUNG_VEIN_L], weight: 0.6},
  {id: 'svc-lpa', oxy: 'poor', wps: [...SVC_IN, ...RIGHT_HEART, ...LPA_OUT], weight: 1},
  {id: 'svc-rpa', oxy: 'poor', wps: [...SVC_IN, ...RIGHT_HEART, ...RPA_OUT], weight: 0.8},
  {id: 'ivc-lpa', oxy: 'poor', wps: [...IVC_IN, ...RIGHT_HEART, ...LPA_OUT], weight: 1},
  {id: 'ivc-rpa', oxy: 'poor', wps: [...IVC_IN, ...RIGHT_HEART, ...RPA_OUT], weight: 0.8},
  {id: 'lpvs-desc', oxy: 'rich', wps: [...LPV_SUP, ...LEFT_HEART, ...AORTA_DESC], weight: 1.2},
  {id: 'lpvi-desc', oxy: 'rich', wps: [...LPV_INF, ...LEFT_HEART, ...AORTA_DESC], weight: 1.2},
  {id: 'lpvs-brachio', oxy: 'rich', wps: [...LPV_SUP, ...LEFT_HEART, ...BRACHIO], weight: 0.5},
  {id: 'lpvi-lcca', oxy: 'rich', wps: [...LPV_INF, ...LEFT_HEART, ...LCCA], weight: 0.35},
  {id: 'rpv-desc', oxy: 'rich', wps: [...RPV_SUP, ...LEFT_HEART, ...AORTA_DESC], weight: 0.7},
];

const build = (def: RouteDef): Route => {
  const centre: P[] = def.wps.map(([x, y]) => ({x, y}));
  const PER = 14;
  const dense = sampleSpline(centre, false, PER);
  const line = new Polyline(dense);
  // arc length at each waypoint
  const wpS = def.wps.map((_, i) => line.cum[Math.min(line.cum.length - 1, i * PER)]);
  const hwAt = (s: number) => {
    for (let i = 1; i < wpS.length; i++) {
      if (s <= wpS[i]) {
        const t = (s - wpS[i - 1]) / (wpS[i] - wpS[i - 1] || 1);
        const tt = t * t * (3 - 2 * t);
        return def.wps[i - 1][2] + (def.wps[i][2] - def.wps[i - 1][2]) * tt;
      }
    }
    return def.wps[def.wps.length - 1][2];
  };
  const idxAt = (s: number) => {
    let k = 0;
    for (let i = 0; i < wpS.length; i++) if (s >= wpS[i]) k = i;
    return k;
  };
  const gates = def.wps
    .map((w, i) => (w[5] ? {valve: w[5], s: wpS[i]} : null))
    .filter((g): g is {valve: ValveId; s: number} => g !== null);
  // section changes exactly at gates; between waypoints use the *next* waypoint's section
  const sectionAt = (s: number): Section => {
    const k = Math.min(idxAt(s), def.wps.length - 2);
    // a gate waypoint carries its DOWNSTREAM section; until a particle reaches it, it is upstream
    return def.wps[k + 1][5] ? def.wps[k][3] : def.wps[k + 1][3];
  };
  const layerAt = (s: number): Layer => {
    const k = Math.min(idxAt(s), def.wps.length - 2);
    // stay in the current layer until a valve plane is reached; otherwise adopt the next region's layer
    return def.wps[k + 1][5] ? def.wps[k][4] : def.wps[k + 1][4];
  };
  return {...def, line, hwAt, sectionAt, layerAt, gates};
};

const CACHE = new Map<string, Route>();
export const getRoute = (id: string): Route => {
  let r = CACHE.get(id);
  if (!r) {
    const def = ROUTE_DEFS.find((d) => d.id === id);
    if (!def) throw new Error(`unknown route ${id}`);
    r = build(def);
    CACHE.set(id, r);
  }
  return r;
};
export const RIGHT_ROUTES = ['svc-lpa', 'svc-rpa', 'ivc-lpa', 'ivc-rpa'];
export const LUNG_ROUTES = ['pa-lung-l', 'pa-lung-r'];
export const LEFT_ROUTES = ['lpvs-desc', 'lpvi-desc', 'lpvs-brachio', 'lpvi-lcca', 'rpv-desc'];
