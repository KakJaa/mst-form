import * as THREE from 'three';
import {mulberry32} from '../rng';

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const tex = (c: HTMLCanvasElement, srgb = true, rx = 1, ry = 1) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const toNormal = (src: HTMLCanvasElement, strength: number) => {
  const w = src.width;
  const h = src.height;
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const H = (x: number, y: number) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
    const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return tex(c, false);
};

// Bark: vertical fissured ridges (u around trunk/log, v along length). Shared by tree (01) and logs (02).
export const makeBark = (seed = 41) => {
  const r = mulberry32(seed);
  const W = 512;
  const H = 1024;
  const [c, g] = canvas(W, H);
  const [hc, hg] = canvas(W, H);
  g.fillStyle = '#5b3f2a';
  g.fillRect(0, 0, W, H);
  hg.fillStyle = '#808080';
  hg.fillRect(0, 0, W, H);
  for (let k = 0; k < 260; k++) {
    const x0 = r() * W;
    const w = 6 + r() * 22;
    const y0 = r() * H;
    const len = 120 + r() * 500;
    const l = 70 + r() * 70;
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      g.fillStyle = `rgba(${l + 40},${l + 18},${l - 8},0.55)`;
      hg.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.3})`;
      g.beginPath();
      hg.beginPath();
      const wob = (r() - 0.5) * 18;
      for (const [ctx] of [[g], [hg]] as const) {
        ctx.moveTo(x0 + dx, y0 + dy);
        ctx.bezierCurveTo(x0 + dx + wob, y0 + dy + len * 0.3, x0 + dx - wob, y0 + dy + len * 0.7, x0 + dx + w * 0.2, y0 + dy + len);
        ctx.lineTo(x0 + dx + w, y0 + dy + len);
        ctx.bezierCurveTo(x0 + dx + w - wob, y0 + dy + len * 0.7, x0 + dx + w + wob, y0 + dy + len * 0.3, x0 + dx + w * 0.8, y0 + dy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // deep fissures
  for (let k = 0; k < 90; k++) {
    const x = r() * W;
    g.strokeStyle = 'rgba(25,15,8,0.7)';
    hg.strokeStyle = 'rgba(0,0,0,0.9)';
    g.lineWidth = hg.lineWidth = 1.5 + r() * 3;
    const y0 = r() * H;
    const len = 80 + r() * 300;
    for (const ctx of [g, hg]) {
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.quadraticCurveTo(x + (r() - 0.5) * 20, y0 + len / 2, x + (r() - 0.5) * 10, y0 + len);
      ctx.stroke();
    }
  }
  // moss tint near the bottom handled by vertex colours; lichen dots
  for (let k = 0; k < 160; k++) {
    g.fillStyle = `rgba(${120 + r() * 40},${130 + r() * 40},${80 + r() * 30},${0.15 + r() * 0.2})`;
    g.beginPath();
    g.arc(r() * W, r() * H, 2 + r() * 6, 0, Math.PI * 2);
    g.fill();
  }
  return {map: tex(c), normal: toNormal(hc, 4)};
};

// Log end grain: growth rings + radial checks.
export const makeEndGrain = (seed = 43) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#d9b27c';
  g.fillRect(0, 0, 512, 512);
  for (let ring = 0; ring < 40; ring++) {
    const rad = 6 + ring * 6.2 + r() * 2;
    g.strokeStyle = `rgba(150,100,55,${0.25 + r() * 0.3})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    g.ellipse(256 + (r() - 0.5) * 4, 256 + (r() - 0.5) * 4, rad, rad * (0.97 + r() * 0.06), 0, 0, Math.PI * 2);
    g.stroke();
  }
  for (let k = 0; k < 7; k++) {
    const a = r() * Math.PI * 2;
    g.strokeStyle = 'rgba(90,55,25,0.5)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(256, 256);
    g.lineTo(256 + Math.cos(a) * (80 + r() * 150), 256 + Math.sin(a) * (80 + r() * 150));
    g.stroke();
  }
  return tex(c);
};

// Fresh light wood (debarked logs, chips).
export const makeWood = (seed = 45) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#e2bd86';
  g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 220; k++) {
    const y = r() * 512;
    g.strokeStyle = `rgba(${170 + r() * 40},${120 + r() * 30},${70 + r() * 20},${0.15 + r() * 0.3})`;
    g.lineWidth = 0.6 + r() * 2.5;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + k) * 3 + (r() - 0.5) * 2);
    g.stroke();
  }
  return tex(c);
};

// Leaf with alpha (for canopy/fern/falling leaves), veins included.
export const makeLeaf = (seed = 47, hue = '#5f9a3a') => {
  const r = mulberry32(seed);
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#8cc35a');
  grad.addColorStop(1, hue);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(64, 4);
  g.bezierCurveTo(112, 30, 110, 92, 64, 124);
  g.bezierCurveTo(18, 92, 16, 30, 64, 4);
  g.fill();
  g.strokeStyle = 'rgba(230,245,190,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(64, 8);
  g.lineTo(64, 122);
  g.stroke();
  g.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const y = 24 + i * 16;
    g.beginPath();
    g.moveTo(64, y);
    g.lineTo(64 + 26 - i * 2, y - 10 + r() * 4);
    g.moveTo(64, y);
    g.lineTo(64 - 26 + i * 2, y - 10 + r() * 4);
    g.stroke();
  }
  return tex(c);
};

// Soft cloud/mist sprite.
export const makeMist = (seed = 49) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 256);
  g.clearRect(0, 0, 512, 256);
  for (let k = 0; k < 140; k++) {
    const x = 40 + r() * 432;
    const y = 70 + r() * 116;
    const rad = 20 + r() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(255,248,235,${0.05 + r() * 0.06})`);
    gr.addColorStop(1, 'rgba(255,248,235,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

// Vertical light shaft gradient.
export const makeShaft = () => {
  const [c, g] = canvas(64, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,230,170,0.9)');
  gr.addColorStop(1, 'rgba(255,230,170,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 256);
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,1)');
  h.addColorStop(0.5, 'rgba(0,0,0,0)');
  h.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 256);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

// Ground: moss, grass and leaf litter.
export const makeGround = (seed = 51) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#4c6a2e';
  g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 6000; k++) {
    const l = r();
    g.fillStyle = l < 0.6 ? `rgba(${70 + r() * 60},${100 + r() * 70},${40 + r() * 30},0.6)` : `rgba(${110 + r() * 50},${80 + r() * 40},${40 + r() * 20},0.5)`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 2 + r() * 6);
  }
  return tex(c, true, 30, 30);
};

// Rubber conveyor belt with cleats.
export const makeBelt = (seed = 53) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#34383b';
  g.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 900; k++) {
    const l = 40 + r() * 30;
    g.fillStyle = `rgba(${l},${l + 3},${l + 6},0.5)`;
    g.fillRect(r() * 256, r() * 128, 2, 1);
  }
  g.fillStyle = '#272a2c';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 8, 128);
  return tex(c);
};

// Perforated stainless screen plate (alpha holes).
export const makePerforated = () => {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#d5dade';
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < 128; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 128; x += 16) {
    g.beginPath();
    g.arc(x + 4, y + 8, 4.4, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, true);
};

// Warm oak tabletop.
export const makeTable = (seed = 57) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(1024, 512);
  g.fillStyle = '#8a5a34';
  g.fillRect(0, 0, 1024, 512);
  for (let k = 0; k < 500; k++) {
    const y = r() * 512;
    g.strokeStyle = `rgba(${110 + r() * 60},${65 + r() * 35},${30 + r() * 20},${0.2 + r() * 0.35})`;
    g.lineWidth = 0.6 + r() * 2.5;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + k * 0.7) * 4);
    g.stroke();
  }
  for (let p = 0; p < 4; p++) {
    g.fillStyle = 'rgba(40,22,10,0.5)';
    g.fillRect(0, p * 128, 1024, 2);
  }
  return tex(c);
};

// Paper surface (fine fibre speckle) for finished sheets.
export const makePaper = (seed = 59) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#f6f3ec';
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 2500; k++) {
    g.fillStyle = `rgba(${200 + r() * 40},${195 + r() * 40},${185 + r() * 40},0.25)`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1);
  }
  return tex(c);
};

// Fir/spruce silhouette card (alpha): trunk + drooping tiers of needled branches.
export const makeFir = (seed = 61) => {
  const r = mulberry32(seed);
  const W = 256;
  const H = 512;
  const [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#3b2a1c';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(W / 2, H);
  g.lineTo(W / 2, 10);
  g.stroke();
  for (let y = 16; y < H - 30; y += 7) {
    const k = y / H;
    const half = 8 + k * (W / 2 - 14) * (0.85 + r() * 0.3);
    for (const side of [-1, 1]) {
      const len = half * (0.8 + r() * 0.3);
      for (let n = 0; n < 10; n++) {
        const l = 40 + r() * 40;
        g.strokeStyle = `rgba(${l * 0.5},${l + 30},${l * 0.6},${0.6 + r() * 0.4})`;
        g.lineWidth = 1 + r() * 1.6;
        const sx = W / 2;
        const sy = y + (r() - 0.5) * 4;
        const ex = sx + side * len * (0.6 + r() * 0.4);
        const ey = sy + len * 0.35 * (0.5 + r());
        g.beginPath();
        g.moveTo(sx, sy);
        g.quadraticCurveTo(sx + side * len * 0.5, sy - 4, ex, ey);
        g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
