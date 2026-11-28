import React from 'react';
import {phiAt, stateAtPhi} from '../engine/CardiacCycleController';
import {closedPath, openPath, Polyline, prng, sampleSpline, type P} from '../engine/geometry';
import {C} from '../theme';
import {RBC} from './BloodParticles';
import {useLook} from '../look';

/**
 * Body silhouette (stand-in for planned `body_silhouette.png`) and the major systemic
 * vascular network, in the same world space as the heart (head height = 1150 units, so the
 * heart is ~7 % of body height). Arteries (oxygen-rich indicator) carry blood away from the
 * heart; veins (oxygen-poor indicator) return it via the venae cavae.
 */
const MID = 470;
const U = 1150;
const TOP = -2350;
const bp = (u: number, v: number): P => ({x: MID + u * U, y: TOP + v * U});

const HALF: [number, number][] = [
  [0, 0], [0.36, 0.1], [0.44, 0.42], [0.38, 0.8], [0.2, 0.98], [0.21, 1.2], [0.55, 1.33], [0.98, 1.46], [1.12, 1.72],
  [1.12, 2.3], [1.2, 2.98], [1.28, 3.58], [1.32, 3.98], [1.37, 4.32], [1.24, 4.5], [1.12, 4.3], [1.08, 3.98], [0.98, 3.5],
  [0.93, 3.0], [0.88, 2.4], [0.82, 1.98], [0.76, 2.1], [0.7, 2.9], [0.8, 3.6], [0.84, 4.1], [0.74, 5.0], [0.62, 5.7],
  [0.6, 6.3], [0.48, 7.55], [0.56, 7.92], [0.22, 8.0], [0.22, 7.6], [0.26, 6.4], [0.24, 5.6], [0.12, 4.5], [0, 4.08],
];

export const BODY_OUTLINE: P[] = [
  ...HALF.map(([u, v]) => bp(u, v)),
  ...HALF.slice(1, -1)
    .reverse()
    .map(([u, v]) => bp(-u, v)),
];

type Net = {id: string; kind: 'artery' | 'vein'; w: number; pts: P[]; oxy: 'poor' | 'rich'};
const N = (id: string, kind: Net['kind'], w: number, uv: number[], oxy?: Net['oxy']): Net => {
  const pts: P[] = [];
  for (let i = 0; i < uv.length; i += 2) pts.push(bp(uv[i], uv[i + 1]));
  return {id, kind, w, pts, oxy: oxy ?? (kind === 'artery' ? 'rich' : 'poor')};
};
const WW = (a: number[]) => a.flatMap((v, i) => (i % 2 ? [] : W(v, a[i + 1])));
const W = (x: number, y: number): [number, number] => [(x - MID) / U, (y - TOP) / U];
const AO_START = W(770, 640);
const SVC_TOP = W(262, -120);
const IVC_BOT = W(168, 1120);

/** Arterial tree (from the heart outward) and venous tree (toward the heart). */
export const NETWORK: Net[] = [
  N('aorta', 'artery', 64, [...AO_START, 0.22, 3.0, 0.06, 3.4, 0.02, 3.72]),
  N('rIliac', 'artery', 40, [0.02, 3.72, -0.2, 4.1, -0.38, 4.8, -0.42, 5.8, -0.38, 6.6, -0.36, 7.6]),
  N('lIliac', 'artery', 40, [0.02, 3.72, 0.22, 4.1, 0.4, 4.8, 0.44, 5.8, 0.4, 6.6, 0.38, 7.6]),
  N('rCarotid', 'artery', 28, [...W(450, -120), -0.06, 1.0, -0.12, 0.55, -0.1, 0.2]),
  N('lCarotid', 'artery', 26, [...W(572, -120), 0.12, 1.0, 0.16, 0.55, 0.12, 0.2]),
  N('rSubclavian', 'artery', 30, [...W(450, -120), -0.55, 1.42, -0.96, 1.7, -1.02, 2.4, -1.08, 3.0, -1.18, 3.6, -1.26, 4.1]),
  N('lSubclavian', 'artery', 30, [...W(700, -120), 0.62, 1.42, 1.0, 1.7, 1.04, 2.4, 1.1, 3.0, 1.2, 3.6, 1.28, 4.1]),
  N('renalR', 'artery', 22, [0.2, 2.75, -0.18, 2.8, -0.32, 2.85]),
  N('renalL', 'artery', 22, [0.2, 2.72, 0.42, 2.78, 0.5, 2.84]),
  // pulmonary circulation: arteries carry oxygen-poor blood, veins carry oxygen-rich blood
  N('paL', 'artery', 30, WW([545, 300, 588, 192, 700, 160, 900, 190, 1060, 250, 1140, 480, 1170, 660]), 'poor'),
  N('paR', 'artery', 30, WW([545, 300, 588, 192, 500, 182, 300, 190, 60, 226, -70, 360, -170, 600]), 'poor'),
  N('pvL', 'vein', 28, WW([1200, 760, 1090, 540, 1010, 460, 880, 425, 760, 420]), 'rich'),
  N('pvR', 'vein', 28, WW([-180, 720, -100, 520, 40, 430, 300, 424, 640, 420]), 'rich'),
  N('ivc', 'vein', 60, [-0.12, 3.75, -0.12, 3.3, -0.2, 2.9, ...IVC_BOT]),
  N('rIliacV', 'vein', 40, [-0.3, 7.6, -0.32, 6.6, -0.36, 5.8, -0.32, 4.8, -0.16, 4.1, -0.12, 3.75]),
  N('lIliacV', 'vein', 40, [0.32, 7.6, 0.34, 6.6, 0.38, 5.8, 0.34, 4.8, 0.12, 4.1, -0.12, 3.75]),
  N('rJugular', 'vein', 30, [-0.2, 0.3, -0.22, 0.7, -0.2, 1.1, -0.18, 1.6, ...SVC_TOP]),
  N('lJugular', 'vein', 26, [0.22, 0.3, 0.24, 0.7, 0.22, 1.1, 0.06, 1.6, ...SVC_TOP]),
  N('rArmV', 'vein', 28, [-1.3, 4.1, -1.22, 3.6, -1.14, 3.0, -1.08, 2.4, -0.98, 1.84, -0.56, 1.6, ...SVC_TOP]),
  N('lArmV', 'vein', 28, [1.32, 4.1, 1.24, 3.6, 1.16, 3.0, 1.1, 2.4, 1.0, 1.84, 0.56, 1.66, ...SVC_TOP]),
];

const LINES = NETWORK.map((n) => ({...n, line: new Polyline(sampleSpline(n.pts, false, 12))}));

const PULSE_MEMO = new Map<number, number>();
/** integrated arterial displacement (pulsatile), deterministic */
const arterialDisp = (frame: number): number => {
  const k = Math.floor(frame);
  if (PULSE_MEMO.has(k)) return PULSE_MEMO.get(k)!;
  let acc = 0;
  for (let f = 1500; f <= k; f++) {
    const a = phiAt(f - 1);
    const b = phiAt(f);
    acc += stateAtPhi((a + b) / 2).flow.arterial * (b - a);
  }
  PULSE_MEMO.set(k, acc);
  return acc;
};

export const BodySilhouette: React.FC<{opacity: number}> = ({opacity}) => {
  const B = useLook().body;
  if (opacity <= 0.001) return null;
  const d = closedPath(BODY_OUTLINE, 0.9);
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id="bodyGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={B.a} />
          <stop offset="0.5" stopColor={B.b} />
          <stop offset="1" stopColor={B.c} />
        </linearGradient>
        <linearGradient id="bodyFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.85" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <path d={d} fill="url(#bodyGrad)" opacity={B.fillOpacity} />
      <path d={d} fill="none" stroke={B.rim} strokeWidth={22} opacity={B.rimOpacity} />
      <path d={d} fill="none" stroke={B.rim} strokeWidth={70} opacity={0.05} />
    </g>
  );
};

export const SystemicCirculation: React.FC<{frame: number; opacity: number; particleOpacity: number; zoom: number}> = ({
  frame,
  opacity,
  particleOpacity,
  zoom,
}) => {
  const Y = useLook().systemic;
  if (opacity <= 0.001) return null;
  const disp = arterialDisp(frame) * 2600;
  const venous = (frame - 1500) * 26;
  const size = Math.max(1, 0.9 / zoom / 1.5);
  return (
    <g opacity={opacity}>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {LINES.map((n) => (
          <g key={n.id}>
            <path d={openPath(n.pts)} stroke={n.oxy === 'rich' ? Y.richOuter : Y.poorOuter} strokeWidth={n.w + 18} opacity={Y.outerOpacity} />
            <path d={openPath(n.pts)} stroke={n.oxy === 'rich' ? Y.rich : Y.poor} strokeWidth={n.w} opacity={Y.fillOpacity} />
          </g>
        ))}
      </g>
      <g opacity={particleOpacity}>
        {LINES.map((n) => {
          const r = prng(n.id.length * 97 + n.w);
          const L = n.line.length;
          const count = Math.max(4, Math.round(L / 260));
          const shift = n.kind === 'artery' ? disp : venous;
          return Array.from({length: count}, (_, i) => {
            const s = (((i + r() * 0.6) / count) * L + shift) % L;
            const p = n.line.at(s);
            const a = Math.min(1, s / 120, (L - s) / 120);
            return (
              <RBC
                key={n.id + i}
                x={p.x}
                y={p.y}
                angle={(Math.atan2(p.ty, p.tx) * 180) / Math.PI}
                speed={0}
                color={n.oxy === 'rich' ? Y.rich : Y.poor}
                alpha={a}
                size={size}
              />
            );
          });
        })}
      </g>
    </g>
  );
};
