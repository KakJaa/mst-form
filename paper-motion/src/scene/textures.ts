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

/* ======================= V2 textures ======================= */

// Converts a greyscale height canvas into a tangent-space normal map.
const heightToNormal = (src: HTMLCanvasElement, strength = 2.0) => {
  const w = src.width;
  const h = src.height;
  const sd = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const H = (x: number, y: number) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return finish(c, 1, 1, false);
};

// Organic cellulose mat: fine, curled, seeded fibre curves (tileable) + matching relief normal map.
export const makeFibreMatTextures = (seed = 101) => {
  const r = mulberry32(seed);
  const W = 1024;
  const Hh = 512;
  const [c, g] = canvas(W, Hh);
  const [hc, hg] = canvas(W, Hh);
  g.fillStyle = '#ebe9e3';
  g.fillRect(0, 0, W, Hh);
  hg.fillStyle = '#5a5a5a';
  hg.fillRect(0, 0, W, Hh);
  // soft flocculation blotches (fibre clumps)
  for (let k = 0; k < 420; k++) {
    const x = r() * W;
    const y = r() * Hh;
    const rad = 8 + r() * 36;
    const a = 0.03 + r() * 0.06;
    for (const dx of [-W, 0, W]) for (const dy of [-Hh, 0, Hh]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(255,252,244,${a * 2})`);
      gr.addColorStop(1, 'rgba(255,252,244,0)');
      g.fillStyle = gr;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
      const hgr = hg.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      hgr.addColorStop(0, `rgba(255,255,255,${a * 2.5})`);
      hgr.addColorStop(1, 'rgba(255,255,255,0)');
      hg.fillStyle = hgr;
      hg.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  // curled fibres: random-walk curves with smoothly varying heading
  for (let k = 0; k < 7000; k++) {
    let x = r() * W;
    let y = r() * Hh;
    let a = r() * Math.PI * 2;
    const steps = 6 + Math.floor(r() * 14);
    const stepLen = 1.6 + r() * 2.2;
    const curl = (r() - 0.5) * 0.5;
    const lw = 0.35 + r() * 0.9;
    const l = 215 + r() * 40;
    const alpha = 0.18 + r() * 0.4;
    const pts: [number, number][] = [[x, y]];
    for (let s = 0; s < steps; s++) {
      a += curl + (r() - 0.5) * 0.35;
      x += Math.cos(a) * stepLen;
      y += Math.sin(a) * stepLen;
      pts.push([x, y]);
    }
    for (const dx of [-W, 0, W]) for (const dy of [-Hh, 0, Hh]) {
      if (pts[0][0] + dx < -80 || pts[0][0] + dx > W + 80 || pts[0][1] + dy < -80 || pts[0][1] + dy > Hh + 80) continue;
      for (const [ctx, col] of [[g, `rgba(${l},${l - 2},${l - 7},${alpha})`], [hg, `rgba(255,255,255,${alpha * 0.9})`]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + dx, pts[0][1] + dy);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2;
          const my = (pts[i][1] + pts[i + 1][1]) / 2;
          ctx.quadraticCurveTo(pts[i][0] + dx, pts[i][1] + dy, mx + dx, my + dy);
        }
        ctx.stroke();
      }
    }
  }
  return {map: finish(c), normal: heightToNormal(hc, 3.2)};
};

// Rippled water surface normal map (smooth sinusoid blend, tileable).
export const makeRippleNormal = (seed = 9) => {
  const r = mulberry32(seed);
  const W = 256;
  const [c, g] = canvas(W, W);
  const img = g.createImageData(W, W);
  const waves = Array.from({length: 9}, () => ({kx: Math.round((r() - 0.5) * 10), ky: Math.round((r() - 0.5) * 10) || 1, ph: r() * 6.28, a: 0.3 + r() * 0.7}));
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let v = 0;
    for (const w of waves) v += w.a * Math.sin(((w.kx * x + w.ky * y) / W) * Math.PI * 2 + w.ph);
    const n = Math.max(0, Math.min(255, 128 + v * 28));
    const i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return heightToNormal(c, 1.6);
};

// Directional brushed-metal roughness variation (greyscale; green channel used by three).
export const makeSteelRoughness = (seed = 13) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(1024, 256);
  g.fillStyle = '#4a4a4a';
  g.fillRect(0, 0, 1024, 256);
  for (let k = 0; k < 1400; k++) {
    const y = r() * 256;
    const l = 40 + r() * 70;
    g.strokeStyle = `rgba(${l},${l},${l},${0.25 + r() * 0.4})`;
    g.lineWidth = 0.5 + r() * 2;
    g.beginPath();
    const x0 = r() * 1024;
    g.moveTo(x0, y);
    g.lineTo(x0 + 100 + r() * 700, y);
    g.stroke();
  }
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(150,150,150,${0.15 + r() * 0.3})`;
    g.beginPath();
    g.ellipse(r() * 1024, r() * 256, 10 + r() * 40, 2 + r() * 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  return finish(c, 1, 1, false);
};

// Painted machine-frame wear: subtle roughness/colour mottling for the blue frames.
export const makePaintTexture = (seed = 17) => {
  const r = mulberry32(seed);
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 500; k++) {
    const l = 225 + r() * 30;
    g.fillStyle = `rgba(${l},${l},${l},0.5)`;
    g.beginPath();
    g.arc(r() * 256, r() * 256, 2 + r() * 10, 0, Math.PI * 2);
    g.fill();
  }
  return finish(c, 2, 2);
};
