import React from 'react';
import {easeInOut, lerp, type P} from '../engine/geometry';

export type Cam = {x: number; y: number; zoom: number};
type Key = [frame: number, x: number, y: number, zoom: number];

/**
 * Virtual camera over the shared world (heart ≈ 750 units wide; lungs and body are in the
 * same anatomically scaled space). Zoom is interpolated in log space for natural push-ins.
 */
export const CAMERA_KEYS: Key[] = [
  // S01 — reveal, shift for title, push toward anterior wall
  [0, 520, 520, 0.84],
  [80, 520, 520, 0.86],
  [130, 300, 540, 0.86],
  [150, 300, 540, 0.86],
  [179, 500, 560, 1.12],
  // S02 — cutaway; settle to a full frontal view with label margins
  [215, 520, 540, 1.0],
  [419, 520, 540, 1.0],
  // S03 — right heart: venae cavae → RA → RV → pulmonary valve
  [450, 300, 470, 1.32],
  [510, 330, 520, 1.38],
  [600, 360, 600, 1.4],
  [660, 400, 560, 1.36],
  [719, 470, 430, 1.32],
  // S04 — follow pulmonary arteries out to the lungs, push into lung tissue
  [770, 470, 380, 0.56],
  [795, 470, 380, 0.56],
  [840, 1160, 640, 1.6],
  [930, 1160, 640, 1.6],
  [959, 820, 400, 1.2],
  // S05 — pulmonary veins → LA → LV → aorta
  [990, 760, 430, 1.32],
  [1060, 720, 520, 1.36],
  [1140, 680, 600, 1.3],
  [1200, 560, 380, 1.1],
  [1259, 540, 400, 1.04],
  // S06 — full heart for conduction + cycle
  [1290, 520, 560, 1.06],
  [1619, 520, 560, 1.1],
  // S07 — pull back to body
  [1650, 520, 560, 0.9],
  [1700, 560, 900, 0.3],
  [1745, 1330, 2000, 0.116],
  [1799, 1330, 2000, 0.112],
];

export const cameraAt = (frame: number): Cam => {
  const k = CAMERA_KEYS;
  if (frame <= k[0][0]) return {x: k[0][1], y: k[0][2], zoom: k[0][3]};
  for (let i = 1; i < k.length; i++) {
    if (frame <= k[i][0]) {
      const [f0, x0, y0, z0] = k[i - 1];
      const [f1, x1, y1, z1] = k[i];
      const t = easeInOut((frame - f0) / (f1 - f0));
      const zoom = Math.exp(lerp(Math.log(z0), Math.log(z1), t));
      // keep the path visually straight in screen space while zooming
      return {x: lerp(x0, x1, t), y: lerp(y0, y1, t), zoom};
    }
  }
  const l = k[k.length - 1];
  return {x: l[1], y: l[2], zoom: l[3]};
};

export const W = 1920;
export const H = 1080;

export const project = (p: P, cam: Cam): P => ({
  x: (p.x - cam.x) * cam.zoom + W / 2,
  y: (p.y - cam.y) * cam.zoom + H / 2,
});

export const CameraRig: React.FC<{cam: Cam; children: React.ReactNode}> = ({cam, children}) => (
  <g transform={`translate(${W / 2},${H / 2}) scale(${cam.zoom}) translate(${-cam.x},${-cam.y})`}>{children}</g>
);
