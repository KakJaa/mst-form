import React from 'react';
import {VesselDef} from '../engine/anatomy';
import {closedPath, openPath, prng, type P} from '../engine/geometry';
import {C} from '../theme';
import {Vessel} from './HeartAnatomy';
import {useLook} from '../look';

/**
 * Procedural lungs (stand-in for planned `lungs.png`) placed anatomically around the heart in
 * world space: patient's right lung on the viewer's LEFT (three lobes), left lung on the
 * viewer's RIGHT (two lobes, cardiac notch). Pulmonary ARTERIES (oxygen-poor, blue indicator)
 * branch from the hila; pulmonary VEINS (oxygen-rich, red indicator) return to the left atrium.
 */
const pts = (a: number[]): P[] => {
  const o: P[] = [];
  for (let i = 0; i < a.length; i += 2) o.push({x: a[i], y: a[i + 1]});
  return o;
};

export const RIGHT_LUNG = pts([
  -150, -420, -300, -330, -400, -80, -440, 300, -440, 700, -400, 1000, -260, 1100, -80, 1100, 80, 1050, 130, 820,
  120, 560, 70, 300, 30, 20, -40, -300,
]);
export const LEFT_LUNG = pts([
  1110, -410, 960, -300, 920, -40, 930, 260, 940, 470, 900, 640, 940, 900, 1040, 1080, 1220, 1110, 1360, 1010,
  1400, 640, 1390, 240, 1330, -150, 1230, -360,
]);

export const LUNG_BRANCHES: VesselDef[] = [
  {id: 'lpaLung', name: 'Pulmonary artery branch', c: pts([1000, 220, 1060, 250, 1110, 360, 1140, 480, 1160, 580, 1170, 660]), hw: 16, oxy: 'poor'},
  {id: 'rpaLung', name: 'Pulmonary artery branch', c: pts([60, 226, 0, 260, -70, 360, -130, 480, -170, 600, -190, 700]), hw: 16, oxy: 'poor'},
  {id: 'lpvLung', name: 'Pulmonary vein branch', c: pts([1200, 760, 1150, 640, 1090, 540, 1010, 460]), hw: 12, oxy: 'rich'},
];

type Seg = {a: P; b: P; w: number};
const tree = (seed: number, root: P, dir: number, len: number, depth: number, spread: number): Seg[] => {
  const rnd = prng(seed);
  const out: Seg[] = [];
  const grow = (p: P, ang: number, l: number, d: number, w: number) => {
    if (d === 0 || l < 18) return;
    const b = {x: p.x + Math.cos(ang) * l, y: p.y + Math.sin(ang) * l};
    out.push({a: p, b, w});
    const n = 2;
    for (let i = 0; i < n; i++) {
      const da = (i === 0 ? -1 : 1) * spread * (0.6 + rnd() * 0.6);
      grow(b, ang + da, l * (0.68 + rnd() * 0.14), d - 1, w * 0.68);
    }
  };
  grow(root, dir, len, depth, 14);
  return out;
};

const TREES = {
  rArt: tree(11, {x: 60, y: 226}, Math.PI * 0.82, 150, 6, 0.42),
  rArt2: tree(12, {x: 60, y: 226}, Math.PI * 0.62, 170, 6, 0.38),
  rArt3: tree(17, {x: 60, y: 226}, Math.PI * 1.18, 150, 6, 0.4),
  lArt: tree(13, {x: 1000, y: 220}, Math.PI * 0.18, 150, 6, 0.42),
  lArt2: tree(14, {x: 1000, y: 220}, Math.PI * 0.4, 170, 6, 0.38),
  lArt3: tree(18, {x: 1000, y: 220}, -Math.PI * 0.2, 140, 6, 0.4),
  rVein: tree(15, {x: 40, y: 430}, Math.PI * 0.75, 160, 6, 0.4),
  rVein2: tree(19, {x: 40, y: 330}, Math.PI * 1.1, 150, 6, 0.4),
  lVein: tree(16, {x: 1010, y: 460}, Math.PI * 0.3, 160, 6, 0.4),
  lVein2: tree(20, {x: 1010, y: 300}, -Math.PI * 0.1, 150, 6, 0.4),
};

const Tree: React.FC<{segs: Seg[]; color: string; opacity: number}> = ({segs, color, opacity}) => (
  <g stroke={color} strokeLinecap="round" opacity={opacity} fill="none">
    {segs.map((s, i) => (
      <line key={i} x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} strokeWidth={s.w} />
    ))}
  </g>
);

export const AIRWAY = {
  trachea: pts([470, -1100, 470, -600, 470, -200, 470, 60]),
  rBronchus: pts([470, 60, 330, 140, 160, 220, 20, 280]),
  lBronchus: pts([470, 60, 640, 120, 860, 200, 1020, 260]),
};

export const Lungs: React.FC<{opacity: number; detail?: number; slot?: React.ReactNode}> = ({opacity, detail = 1, slot}) => {
  const LG = useLook().lung;
  if (opacity <= 0.001) return null;
  const rl = closedPath(RIGHT_LUNG);
  const ll = closedPath(LEFT_LUNG);
  return (
    <g opacity={opacity}>
      <defs>
        <radialGradient id="lungGrad" cx="0.45" cy="0.4" r="0.7">
          <stop offset="0" stopColor={LG.hi} />
          <stop offset="0.6" stopColor={LG.mid} />
          <stop offset="1" stopColor={LG.lo} />
        </radialGradient>
        <pattern id="alvTex" width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="13" cy="13" r="9" fill="none" stroke={LG.tex} strokeWidth="1.2" opacity={LG.texOpacity} />
        </pattern>
        <clipPath id="lungClip">
          <path d={rl} />
          <path d={ll} />
        </clipPath>
      </defs>
      {/* airways (behind) */}
      <g fill="none" stroke={LG.airway} strokeLinecap="round" opacity={LG.airwayOpacity}>
        <path d={openPath(AIRWAY.trachea)} strokeWidth={70} />
        <path d={openPath(AIRWAY.rBronchus)} strokeWidth={44} />
        <path d={openPath(AIRWAY.lBronchus)} strokeWidth={40} />
      </g>
      <path d={rl} fill="url(#lungGrad)" />
      <path d={ll} fill="url(#lungGrad)" />
      <g clipPath="url(#lungClip)">
        <path d={rl} fill="url(#alvTex)" />
        <path d={ll} fill="url(#alvTex)" />
        <g opacity={detail}>
          <Tree segs={TREES.rArt} color={C.oxyPoor} opacity={0.5} />
          <Tree segs={TREES.rArt2} color={C.oxyPoor} opacity={0.5} />
          <Tree segs={TREES.rArt3} color={C.oxyPoor} opacity={0.5} />
          <Tree segs={TREES.lArt} color={C.oxyPoor} opacity={0.5} />
          <Tree segs={TREES.lArt2} color={C.oxyPoor} opacity={0.5} />
          <Tree segs={TREES.lArt3} color={C.oxyPoor} opacity={0.5} />
          <Tree segs={TREES.rVein} color={C.oxyRich} opacity={0.45} />
          <Tree segs={TREES.rVein2} color={C.oxyRich} opacity={0.45} />
          <Tree segs={TREES.lVein} color={C.oxyRich} opacity={0.45} />
          <Tree segs={TREES.lVein2} color={C.oxyRich} opacity={0.45} />
        </g>
        {/* fissures */}
        <g fill="none" stroke={LG.fissure} strokeWidth={5} opacity={0.6}>
          <path d="M-430,520 C-250,420 -60,330 80,330" />
          <path d="M-440,250 C-260,240 -100,250 40,270" />
          <path d="M1395,300 C1250,420 1080,600 960,820" />
        </g>
      </g>
      <path d={rl} fill="none" stroke={LG.rim} strokeWidth={4} opacity={LG.rimOpacity} />
      <path d={ll} fill="none" stroke={LG.rim} strokeWidth={4} opacity={LG.rimOpacity} />
      {LUNG_BRANCHES.map((v) => (
        <Vessel key={v.id} v={v} />
      ))}
      {slot}
    </g>
  );
};
