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
