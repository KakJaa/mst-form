/**
 * V2 layout system: viewports (landscape 1920×1080, portrait 1080×1920), camera framing that
 * reuses the V1 camera path but re-aims it at a composed focus point, and caption chunking.
 */
import {cameraAt, type Cam} from '../components/CameraRig';
import type {P} from '../engine/geometry';
import {SCENES} from '../timeline';

export type Viewport = {w: number; h: number; kind: 'landscape' | 'portrait'};
export const LANDSCAPE: Viewport = {w: 1920, h: 1080, kind: 'landscape'};
export const PORTRAIT: Viewport = {w: 1080, h: 1920, kind: 'portrait'};

/** Screen point where the V1 camera target is placed, and a zoom multiplier, per viewport. */
const AIM: Record<Viewport['kind'], {x: number; y: number; zoom: number}> = {
  landscape: {x: 1290, y: 470, zoom: 0.98},
  portrait: {x: 600, y: 860, zoom: 0.8},
};

export const cameraV2 = (frame: number, vp: Viewport): Cam => {
  const c = cameraAt(frame);
  const a = AIM[vp.kind];
  const zoom = c.zoom * a.zoom;
  // put world point (c.x, c.y) at screen (a.x, a.y)
  return {x: c.x - (a.x - vp.w / 2) / zoom, y: c.y - (a.y - vp.h / 2) / zoom, zoom};
};

export const projectV = (p: P, cam: Cam, vp: Viewport): P => ({
  x: (p.x - cam.x) * cam.zoom + vp.w / 2,
  y: (p.y - cam.y) * cam.zoom + vp.h / 2,
});

export const rigTransform = (cam: Cam, vp: Viewport) =>
  `translate(${vp.w / 2},${vp.h / 2}) scale(${cam.zoom}) translate(${-cam.x},${-cam.y})`;

/** Short caption cues (≤ maxChars) for large mobile-readable subtitles, timed by length. */
export type Cue = {from: number; to: number; text: string};
export const captionCues = (maxChars: number): Cue[] =>
  SCENES.flatMap((s) => {
    const words = s.narration.split(' ');
    const chunks: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      // prefer to break after punctuation once a chunk is reasonably long
      if (next.length > maxChars || (cur.length > maxChars * 0.55 && /[,.]$/.test(cur))) {
        chunks.push(cur);
        cur = w;
      } else cur = next;
    }
    if (cur) chunks.push(cur);
    const total = chunks.reduce((a, b) => a + b.length, 0);
    const start = s.from + s.voStart;
    const span = s.voEnd - s.voStart;
    let acc = 0;
    return chunks.map((text) => {
      const from = start + Math.round((acc / total) * span);
      acc += text.length;
      return {from, to: start + Math.round((acc / total) * span), text};
    });
  });

// ── Full-film V2 camera ──────────────────────────────────────────────────────
import {easeInOut, ramp as rampG} from '../engine/geometry';

type AimKey = [frame: number, sx: number, sy: number, zoomMul: number];
/** Where the V1 camera target lands on screen (composition per scene), interpolated between scenes. */
export const AIM_KEYS: AimKey[] = [
  [0, 960, 540, 1.0],
  [80, 960, 540, 1.0],
  [130, 1250, 560, 0.95],
  [152, 1250, 560, 0.95],
  [182, 960, 540, 1.0],
  [214, 960, 580, 0.8],
  [420, 960, 580, 0.8],
  [450, 1290, 470, 0.98],
  [722, 1290, 470, 0.98],
  [770, 960, 560, 0.85],
  [800, 960, 560, 0.85],
  [840, 960, 540, 1.0],
  [930, 960, 540, 1.0],
  [962, 1290, 470, 0.98],
  [1262, 1290, 470, 0.98],
  [1292, 1050, 580, 0.74],
  [1620, 1050, 580, 0.74],
  [1660, 960, 540, 1.0],
  [1799, 960, 540, 1.0],
];

/** Process emphasis: the camera pushes in around the structure doing the work. */
export type CamEvent = {a: number; b: number; c: number; d: number; p: P; boost: number; why: string};
export const CAM_EVENTS: CamEvent[] = [
  {a: 236, b: 254, c: 292, d: 310, p: {x: 500, y: 420}, boost: 0.1, why: 'atria highlighted'},
  {a: 300, b: 318, c: 350, d: 368, p: {x: 540, y: 700}, boost: 0.1, why: 'ventricles highlighted'},
  {a: 498, b: 516, c: 560, d: 584, p: {x: 323, y: 579}, boost: 0.14, why: 'tricuspid valve opens'},
  {a: 598, b: 612, c: 648, d: 662, p: {x: 300, y: 470}, boost: 0.08, why: 'atrial contraction'},
  {a: 662, b: 678, c: 704, d: 719, p: {x: 545, y: 300}, boost: 0.16, why: 'pulmonary valve opens'},
  {a: 1040, b: 1056, c: 1128, d: 1146, p: {x: 708, y: 491}, boost: 0.14, why: 'mitral valve opens then closes'},
  {a: 1136, b: 1150, c: 1190, d: 1210, p: {x: 470, y: 422}, boost: 0.14, why: 'aortic valve opens'},
  {a: 1264, b: 1284, c: 1320, d: 1340, p: {x: 262, y: 322}, boost: 0.24, why: 'SA node fires'},
  {a: 1372, b: 1386, c: 1406, d: 1420, p: {x: 386, y: 548}, boost: 0.2, why: 'AV node delay'},
  {a: 1474, b: 1484, c: 1500, d: 1530, p: {x: 520, y: 640}, boost: 0.05, why: 'ventricular contraction'},
];

export const cameraFilm = (frame: number, vp: Viewport = LANDSCAPE): Cam => {
  const base = cameraAt(frame);
  // aim
  let k = 0;
  while (k < AIM_KEYS.length - 2 && frame > AIM_KEYS[k + 1][0]) k++;
  const [f0, x0, y0, z0] = AIM_KEYS[k];
  const [f1, x1, y1, z1] = AIM_KEYS[k + 1];
  const t = easeInOut((frame - f0) / (f1 - f0 || 1));
  const ax = x0 + (x1 - x0) * t;
  const ay = y0 + (y1 - y0) * t;
  const zm = z0 + (z1 - z0) * t;
  let zoom = base.zoom * zm;
  let cx = base.x - (ax - vp.w / 2) / zoom;
  let cy = base.y - (ay - vp.h / 2) / zoom;
  // push-ins around the active structure (keeps that point fixed on screen while zooming)
  for (const e of CAM_EVENTS) {
    const env = rampG(frame, e.a, e.b) * (1 - rampG(frame, e.c, e.d));
    if (env <= 0) continue;
    const z2 = zoom * (1 + e.boost * env);
    cx = e.p.x - ((e.p.x - cx) * zoom) / z2;
    cy = e.p.y - ((e.p.y - cy) * zoom) / z2;
    zoom = z2;
  }
  // gentle documentary drift (deterministic), in screen pixels
  const dx = 4 * Math.sin(frame * 0.021) + 2 * Math.sin(frame * 0.047 + 1.3);
  const dy = 3 * Math.sin(frame * 0.017 + 0.6) + 1.5 * Math.sin(frame * 0.039);
  return {x: cx - dx / zoom, y: cy - dy / zoom, zoom};
};
