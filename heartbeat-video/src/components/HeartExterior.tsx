import React from 'react';
import {HEART_OUTER, VESSELS, type VesselDef} from '../engine/anatomy';
import {warp, warpAll, type Activation} from '../engine/ChamberContraction';
import {closedPath, openPath, type P} from '../engine/geometry';
import {C} from '../theme';
import {AORTA_ARCH} from './HeartAnatomy';
import {useLook} from '../look';

/**
 * Procedural anterior surface of the heart (stand-in for planned `heart_exterior.png`).
 * Shares HEART_OUTER and the deformation field with the cutaway, so the exterior beats with
 * localised wall motion and lines up exactly with the internal anatomy beneath it.
 */
const VesselSolid: React.FC<{v: VesselDef; reveal: number; light: number}> = ({v, reveal, light}) => {
  const d = openPath(v.c);
  const L = 4000;
  const dash = {strokeDasharray: L, strokeDashoffset: L * (1 - reveal)};
  const rich = v.oxy === 'rich';
  const X = useLook().ext;
  return (
    <g fill="none" strokeLinecap="butt" opacity={reveal > 0.002 ? 1 : 0}>
      <path d={d} stroke={X.vesselEdge} strokeWidth={v.hw * 2 + 14} {...dash} />
      <path d={d} stroke={rich ? X.richMid : X.poorMid} strokeWidth={v.hw * 2 + 8} {...dash} />
      <path d={d} stroke={rich ? X.richHi : X.poorHi} strokeWidth={v.hw * 1.1} opacity={0.55} {...dash} />
      <path d={d} stroke="#fff" strokeWidth={v.hw * 0.28} opacity={0.12 * light} {...dash} />
    </g>
  );
};

const groove = (pts: number[], act: Activation): string => {
  const ps: P[] = [];
  for (let i = 0; i < pts.length; i += 2) ps.push(warp({x: pts[i], y: pts[i + 1]}, act));
  return openPath(ps);
};

export const CORONARY = {
  rca: [452, 410, 400, 470, 330, 560, 250, 640, 240, 740, 300, 820],
  lad: [600, 360, 586, 450, 590, 560, 604, 680, 624, 800, 652, 910],
  diag1: [592, 520, 660, 580, 740, 640],
  diag2: [606, 650, 690, 720, 770, 780],
  cx: [620, 420, 700, 470, 790, 500, 870, 530],
  marg: [300, 630, 380, 700, 430, 800],
  gcv: [618, 380, 606, 470, 612, 580, 630, 700],
};

export const HeartExterior: React.FC<{
  act: Activation;
  light: number; // 0 → silhouette only (rim), 1 → fully lit
  vesselReveal: number;
}> = ({act, light, vesselReveal}) => {
  const LK = useLook();
  const X = LK.ext;
  const outer = closedPath(warpAll(HEART_OUTER, act));
  const rAur = closedPath(warpAll([{x: 330, y: 318}, {x: 410, y: 300}, {x: 470, y: 352}, {x: 452, y: 410}, {x: 392, y: 398}, {x: 350, y: 372}], act));
  const lAur = closedPath(warpAll([{x: 606, y: 318}, {x: 676, y: 300}, {x: 712, y: 336}, {x: 676, y: 372}, {x: 616, y: 362}], act));
  return (
    <g>
      <defs>
        <radialGradient id="extGrad" cx="0.38" cy="0.34" r="0.8">
          <stop offset="0" stopColor={X.g[0]} />
          <stop offset="0.35" stopColor={X.g[1]} />
          <stop offset="0.75" stopColor={X.g[2]} />
          <stop offset="1" stopColor={X.g[3]} />
        </radialGradient>
        <radialGradient id="extSpec" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={X.spec} stopOpacity="0.45" />
          <stop offset="1" stopColor={X.spec} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="extRim" x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0" stopColor={LK.rim.color} stopOpacity="1" />
          <stop offset="0.35" stopColor={LK.rim.color} stopOpacity="0.1" />
          <stop offset="0.7" stopColor={LK.rim.color} stopOpacity="0" />
          <stop offset="1" stopColor={LK.rim.color} stopOpacity="0.75" />
        </linearGradient>
        <clipPath id="extClip">
          <path d={outer} />
        </clipPath>
        <filter id="extBlur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <filter id="rimBlur" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      {/* great vessels (anterior aspect) */}
      <VesselSolid v={VESSELS.ivc} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.rpa} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.lpvSup} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.lpvInf} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.rpvSup} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.rpvInf} reveal={vesselReveal} light={light} />
      <VesselSolid v={{...VESSELS.aorta, c: VESSELS.aorta.c.slice(6)}} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.brachio} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.lcca} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.lsub} reveal={vesselReveal} light={light} />
      <VesselSolid v={AORTA_ARCH} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.svc} reveal={vesselReveal} light={light} />

      {/* myocardial surface */}
      <path d={outer} fill="url(#extGrad)" />
      <g clipPath="url(#extClip)">
        <path d={outer} fill="url(#fibres)" opacity={0.8} />
        {/* epicardial fat along the grooves */}
        <g fill="none" stroke={X.fat} strokeLinecap="round" opacity={X.fatOpacity}>
          <path d={groove(CORONARY.rca, act)} strokeWidth={34} />
          <path d={groove(CORONARY.lad, act)} strokeWidth={26} />
          <path d={groove(CORONARY.cx, act)} strokeWidth={26} />
        </g>
        {/* coronary arteries (red) and cardiac veins (blue-grey) */}
        <g fill="none" strokeLinecap="round">
          <path d={groove(CORONARY.gcv, act)} stroke={X.vein} strokeWidth={6} opacity={0.8} />
          {(['rca', 'lad', 'cx'] as const).map((k) => (
            <path key={k} d={groove(CORONARY[k], act)} stroke={X.coronary} strokeWidth={8} />
          ))}
          {(['diag1', 'diag2', 'marg'] as const).map((k) => (
            <path key={k} d={groove(CORONARY[k], act)} stroke={X.coronaryBranch} strokeWidth={5} />
          ))}
          {(['rca', 'lad', 'cx'] as const).map((k) => (
            <path key={k + 'h'} d={groove(CORONARY[k], act)} stroke={X.coronaryHi} strokeWidth={2} opacity={0.35} />
          ))}
        </g>
        <ellipse cx={420} cy={470} rx={170} ry={120} fill="url(#extSpec)" opacity={0.9 * light} />
        <ellipse cx={720} cy={430} rx={90} ry={60} fill="url(#extSpec)" opacity={0.6 * light} />
      </g>
      {/* auricles */}
      <path d={rAur} fill={X.aurR} stroke={X.aurEdge} strokeWidth={2} />
      <path d={lAur} fill={X.aurL} stroke={X.aurEdge} strokeWidth={2} />
      {/* pulmonary trunk lies anterior */}
      <VesselSolid v={VESSELS.pulmonaryTrunk} reveal={vesselReveal} light={light} />
      <VesselSolid v={VESSELS.lpa} reveal={vesselReveal} light={light} />
      {/* darkness for the rim-light reveal */}
      <path d={outer} fill={X.reveal} opacity={0.92 * (1 - light)} />
      {/* cinematic rim light */}
      <path d={outer} fill="none" stroke="url(#extRim)" strokeWidth={10} filter="url(#rimBlur)" opacity={0.55 + 0.25 * (1 - light)} />
      <path d={outer} fill="none" stroke="url(#extRim)" strokeWidth={2.5} opacity={0.9} />
    </g>
  );
};
