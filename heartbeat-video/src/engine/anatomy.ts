/**
 * Frontal (anterior) cutaway geometry in WORLD units (1 unit ≈ 1 px at zoom 1).
 * Viewer's LEFT = patient's RIGHT. Right atrium/ventricle sit on the viewer's left,
 * left atrium/ventricle on the viewer's right.
 *
 * All shapes are control polygons for Catmull-Rom splines so the deformation field
 * (ChamberContraction) can move them smoothly every frame.
 */
import type {P} from './geometry';

const pts = (a: number[]): P[] => {
  const o: P[] = [];
  for (let i = 0; i < a.length; i += 2) o.push({x: a[i], y: a[i + 1]});
  return o;
};

// ── Chamber cavities (blood pools) ──────────────────────────────────────────
export const RA_CAVITY = pts([
  205, 300, 270, 292, 330, 302, 372, 340, 388, 410, 384, 490, 378, 560, 336, 584, 270, 588, 228, 580, 196, 528,
  176, 450, 182, 360,
]);

// RV body + right-ventricular outflow tract (infundibulum) rising to the pulmonary valve
export const RV_CAVITY = pts([
  236, 596, 300, 580, 370, 578, 425, 568, 462, 520, 488, 430, 510, 345, 518, 312, 572, 312, 566, 360,
  548, 450, 532, 540, 538, 640, 556, 735, 552, 810, 506, 846, 420, 826, 330, 780, 262, 714, 230, 652,
]);

export const LA_CAVITY = pts([
  612, 330, 680, 304, 760, 302, 818, 332, 838, 395, 820, 450, 776, 490, 700, 498, 636, 494, 604, 446,
  596, 380,
]);

// LV cavity incl. the outflow tract running up-left (posterior to the RV outflow) to the aortic valve
export const LV_CAVITY = pts([
  610, 506, 680, 498, 766, 492, 800, 540, 808, 630, 790, 730, 750, 810, 690, 856, 646, 856, 618, 800,
  600, 700, 590, 610, 560, 545, 500, 500, 450, 470, 446, 432, 494, 428, 560, 470,
]);

// ── Outer epicardial surface ────────────────────────────────────────────────
export const HEART_OUTER = pts([
  175, 290, 260, 268, 340, 282, 392, 330, 416, 392, 440, 392, 490, 300, 520, 288, 574, 288, 600, 300,
  640, 292, 720, 278, 800, 284, 856, 322, 878, 400, 872, 470, 880, 560, 878, 660, 856, 760, 800, 860,
  720, 920, 652, 940, 590, 916, 500, 870, 400, 840, 300, 790, 236, 720, 206, 640, 180, 580, 150, 500,
  140, 400,
]);

// ── Interventricular septum (muscle between RV and LV) — separate highlight layer
export const SEPTUM = pts([
  532, 548, 562, 552, 592, 612, 602, 702, 620, 802, 640, 862, 600, 878, 552, 810, 560, 735, 542, 640,
]);

// ── Valves: annulus endpoints (a,b) + direction of forward flow ───────────────
export type ValveDef = {
  id: 'tricuspid' | 'mitral' | 'pulmonary' | 'aortic';
  name: string;
  kind: 'av' | 'semilunar';
  a: P;
  b: P;
  /** unit vector of forward (downstream) blood flow */
  flow: P;
  leaflet: number;
};

export const VALVES: Record<ValveDef['id'], ValveDef> = {
  tricuspid: {
    id: 'tricuspid',
    name: 'Tricuspid valve',
    kind: 'av',
    a: {x: 246, y: 582},
    b: {x: 400, y: 576},
    flow: {x: 0.15, y: 1},
    leaflet: 62,
  },
  mitral: {
    id: 'mitral',
    name: 'Mitral valve',
    kind: 'av',
    a: {x: 630, y: 494},
    b: {x: 786, y: 488},
    flow: {x: -0.05, y: 1},
    leaflet: 64,
  },
  pulmonary: {
    id: 'pulmonary',
    name: 'Pulmonary valve',
    kind: 'semilunar',
    a: {x: 514, y: 300},
    b: {x: 576, y: 300},
    flow: {x: 0.1, y: -1},
    leaflet: 26,
  },
  aortic: {
    id: 'aortic',
    name: 'Aortic valve',
    kind: 'semilunar',
    a: {x: 440, y: 424},
    b: {x: 500, y: 420},
    flow: {x: -0.05, y: -1},
    leaflet: 24,
  },
};

// ── Great vessels: centrelines + lumen half-widths ───────────────────────────
export type VesselDef = {id: string; name: string; c: P[]; hw: number; oxy: 'poor' | 'rich'; behind?: boolean};

export const VESSELS: Record<string, VesselDef> = {
  svc: {id: 'svc', name: 'Superior vena cava', c: pts([262, -120, 262, 40, 266, 180, 272, 330]), hw: 34, oxy: 'poor'},
  ivc: {id: 'ivc', name: 'Inferior vena cava', c: pts([168, 1120, 164, 900, 168, 720, 186, 620, 214, 548]), hw: 34, oxy: 'poor'},
  aorta: {
    id: 'aorta',
    name: 'Aorta',
    c: pts([470, 430, 458, 330, 430, 220, 440, 120, 500, 50, 600, 30, 690, 60, 740, 140, 760, 260, 768, 420, 770, 640]),
    hw: 38,
    oxy: 'rich',
    behind: true,
  },
  pulmonaryTrunk: {
    id: 'pulmonaryTrunk',
    name: 'Pulmonary trunk',
    c: pts([545, 310, 556, 240, 590, 190, 620, 170]),
    hw: 33,
    oxy: 'poor',
  },
  lpa: {id: 'lpa', name: 'Left pulmonary artery', c: pts([610, 172, 700, 160, 800, 168, 900, 190, 1000, 220]), hw: 24, oxy: 'poor'},
  rpa: {
    id: 'rpa',
    name: 'Right pulmonary artery',
    c: pts([600, 176, 500, 182, 400, 186, 300, 190, 180, 204, 60, 226]),
    hw: 24,
    oxy: 'poor',
    behind: true,
  },
  lpvSup: {id: 'lpvSup', name: 'Pulmonary vein', c: pts([1010, 300, 940, 320, 880, 340, 820, 360]), hw: 19, oxy: 'rich'},
  lpvInf: {id: 'lpvInf', name: 'Pulmonary vein', c: pts([1010, 460, 940, 440, 880, 425, 822, 418]), hw: 19, oxy: 'rich'},
  rpvSup: {id: 'rpvSup', name: 'Pulmonary vein', c: pts([40, 330, 160, 340, 300, 350, 450, 360, 610, 362]), hw: 18, oxy: 'rich', behind: true},
  rpvInf: {id: 'rpvInf', name: 'Pulmonary vein', c: pts([40, 430, 160, 428, 300, 424, 450, 420, 606, 418]), hw: 18, oxy: 'rich', behind: true},
  brachio: {id: 'brachio', name: 'Brachiocephalic artery', c: pts([476, 74, 462, 0, 450, -120]), hw: 17, oxy: 'rich', behind: true},
  lcca: {id: 'lcca', name: 'Left common carotid', c: pts([566, 36, 568, -40, 572, -120]), hw: 12, oxy: 'rich', behind: true},
  lsub: {id: 'lsub', name: 'Left subclavian', c: pts([646, 44, 666, -20, 700, -120]), hw: 13, oxy: 'rich', behind: true},
};

// ── Conduction system landmarks (anatomically placed on the cutaway) ─────────
export const CONDUCTION = {
  sa: {x: 262, y: 322}, // SA node: RA wall at the SVC junction
  av: {x: 386, y: 548}, // AV node: lower interatrial septum, above tricuspid septal leaflet
  his: pts([386, 548, 430, 560, 500, 566, 548, 580]),
  leftBundle: pts([548, 580, 586, 640, 600, 720, 616, 800, 636, 856]),
  rightBundle: pts([548, 580, 548, 650, 560, 740, 556, 800, 530, 830]),
  // Purkinje fibres (from apex up the ventricular free walls)
  purkinje: [
    pts([636, 856, 700, 880, 780, 820, 840, 720, 852, 600]),
    pts([636, 856, 720, 840, 770, 760, 800, 660]),
    pts([700, 880, 760, 880, 824, 800]),
    pts([530, 830, 440, 830, 340, 780, 260, 700, 224, 620]),
    pts([530, 830, 460, 812, 380, 770, 300, 690]),
    pts([440, 830, 360, 820, 290, 760]),
    pts([616, 800, 680, 770, 740, 700]),
    pts([556, 800, 490, 780, 420, 740]),
  ],
};

// ── Chamber centres used by the deformation field ────────────────────────────
export const CHAMBER_FIELD = {
  ra: {c: {x: 285, y: 432}, r: 120, s: 0.13},
  la: {c: {x: 716, y: 396}, r: 110, s: 0.12},
  rv: {c: {x: 410, y: 690}, r: 150, s: 0.12},
  lv: {c: {x: 700, y: 690}, r: 150, s: 0.2},
};

export const HEART_CENTER: P = {x: 520, y: 560};
