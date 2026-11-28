import * as THREE from 'three';
import {mulberry32} from '../rng';

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};

const finish = (c: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

// Woven forming-wire mesh: plain weave with over/under shading, transparent holes.
export const makeWireTexture = () => {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  const cells = 4;
  const s = 128 / cells;
  const wire = s * 0.36;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const over = (i + j) % 2 === 0;
      // warp (along x travel)
      const gy = j * s + s / 2;
      const gx = i * s + s / 2;
      const grad1 = g.createLinearGradient(0, gy - wire / 2, 0, gy + wire / 2);
      grad1.addColorStop(0, '#6d747c');
      grad1.addColorStop(0.45, over ? '#e9eef2' : '#b9c0c6');
      grad1.addColorStop(1, '#5a6168');
      const grad2 = g.createLinearGradient(gx - wire / 2, 0, gx + wire / 2, 0);
      grad2.addColorStop(0, '#666d74');
      grad2.addColorStop(0.45, over ? '#b9c0c6' : '#eef2f5');
      grad2.addColorStop(1, '#565d64');
      const drawH = () => {
        g.fillStyle = grad1;
        g.fillRect(i * s, gy - wire / 2, s, wire);
      };
      const drawV = () => {
        g.fillStyle = grad2;
        g.fillRect(gx - wire / 2, j * s, wire, s);
      };
      if (over) {
        drawV();
        drawH();
      } else {
        drawH();
        drawV();
      }
    }
  }
  return finish(c);
};

// Fibrous pulp surface: many short curved light strands over a cream base (seeded).
export const makePulpTexture = (seed = 7) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(1024, 512);
  g.fillStyle = '#ece6d6';
  g.fillRect(0, 0, 1024, 512);
  for (let k = 0; k < 5200; k++) {
    const x = r() * 1024;
    const y = r() * 512;
    const len = 10 + r() * 34;
    const a = r() * Math.PI;
    const bend = (r() - 0.5) * 14;
    const l = 200 + r() * 55;
    g.strokeStyle = `rgba(${l},${l - 6},${l - 22},${0.25 + r() * 0.45})`;
    g.lineWidth = 0.6 + r() * 1.3;
    g.beginPath();
    for (const dx of [-1024, 0, 1024]) {
      for (const dy of [-512, 0, 512]) {
        const x0 = x + dx;
        const y0 = y + dy;
        if (x0 < -60 || x0 > 1084 || y0 < -60 || y0 > 572) continue;
        g.moveTo(x0, y0);
        g.quadraticCurveTo(
          x0 + Math.cos(a) * len * 0.5 - Math.sin(a) * bend,
          y0 + Math.sin(a) * len * 0.5 + Math.cos(a) * bend,
          x0 + Math.cos(a) * len,
          y0 + Math.sin(a) * len,
        );
      }
    }
    g.stroke();
  }
  return finish(c);
};

// Brushed steel with circumferential streaks plus a few marks so rotation reads clearly.
export const makeSteelTexture = (seed = 3) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(1024, 256);
  const base = g.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, '#c9ced3');
  base.addColorStop(0.5, '#dfe3e7');
  base.addColorStop(1, '#c3c8cd');
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 256);
  for (let k = 0; k < 900; k++) {
    const y = r() * 256;
    const l = 150 + r() * 100;
    g.strokeStyle = `rgba(${l},${l + 4},${l + 8},${0.08 + r() * 0.2})`;
    g.lineWidth = 0.5 + r() * 1.5;
    g.beginPath();
    const x0 = r() * 1024;
    g.moveTo(x0, y);
    g.lineTo(x0 + 200 + r() * 800, y + (r() - 0.5));
    g.stroke();
  }
  // weld seam + wear marks (u = around circumference, v = along axis)
  g.fillStyle = 'rgba(70,76,82,0.55)';
  g.fillRect(310, 0, 5, 256);
  for (let k = 0; k < 26; k++) {
    g.fillStyle = `rgba(90,96,104,${0.12 + r() * 0.2})`;
    g.beginPath();
    g.ellipse(r() * 1024, r() * 256, 4 + r() * 16, 1 + r() * 3, 0, 0, Math.PI * 2);
    g.fill();
  }
  return finish(c);
};

// Press felt: dense dark fuzz with faint machine-direction lines.
export const makeFeltTexture = (seed = 11) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#76838a';
  g.fillRect(0, 0, 512, 256);
  for (let k = 0; k < 9000; k++) {
    const l = 95 + r() * 60;
    g.fillStyle = `rgba(${l},${l + 6},${l + 10},0.6)`;
    g.fillRect(r() * 512, r() * 256, 1 + r() * 3, 1);
  }
  for (let y = 0; y < 256; y += 16) {
    g.fillStyle = 'rgba(30,33,36,0.35)';
    g.fillRect(0, y, 512, 2);
  }
  return finish(c);
};

// Rippled water surface for drainage trays.
export const makeWaterTexture = (seed = 5) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#3f8aa3';
  g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 700; k++) {
    const x = r() * 512;
    const y = r() * 512;
    g.strokeStyle = `rgba(220,240,250,${0.08 + r() * 0.25})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    g.ellipse(x, y, 6 + r() * 26, 2 + r() * 6, r() * 0.4, 0, Math.PI * 2);
    g.stroke();
  }
  return finish(c);
};

// Grating floor.
export const makeGratingTexture = () => {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#2b3136';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#5d666e';
  for (let i = 0; i < 128; i += 16) {
    g.fillRect(i, 0, 4, 128);
  }
  for (let j = 0; j < 128; j += 32) g.fillRect(0, j, 128, 3);
  return finish(c);
};

// Vertical falling-water streaks for drainage curtains (alpha in texture).
export const makeStreakTexture = (seed = 21) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 512);
  g.clearRect(0, 0, 512, 512);
  for (let k = 0; k < 260; k++) {
    const x = r() * 512;
    const w = 1 + r() * 4;
    const y0 = r() * 512;
    const len = 60 + r() * 380;
    const a = 0.15 + r() * 0.55;
    for (const dy of [-512, 0, 512]) {
      const grad = g.createLinearGradient(0, y0 + dy, 0, y0 + dy + len);
      grad.addColorStop(0, `rgba(235,248,255,0)`);
      grad.addColorStop(0.2, `rgba(235,248,255,${a})`);
      grad.addColorStop(0.8, `rgba(210,238,250,${a})`);
      grad.addColorStop(1, `rgba(210,238,250,0)`);
      g.fillStyle = grad;
      g.fillRect(x, y0 + dy, w, len);
    }
  }
  return finish(c);
};
