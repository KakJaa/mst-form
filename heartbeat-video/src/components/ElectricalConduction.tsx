import React from 'react';
import {CONDUCTION, HEART_OUTER, LA_CAVITY, RA_CAVITY} from '../engine/anatomy';
import {warp, warpAll, type Activation} from '../engine/ChamberContraction';
import {clamp, closedPath, openPath, Polyline, ramp, sampleSpline, smoothstep, type P} from '../engine/geometry';
import {C} from '../theme';

/**
 * ElectricalConduction — independent golden overlay. Electrical depolarisation is drawn
 * as light travelling through tissue; mechanical contraction is NOT drawn here (it is the
 * CardiacCycleController-driven deformation, which lags the electrical events).
 * Local frame lf: 0 = 42 s.  Sequence (educationally slowed):
 *   0–60   SA node fires                    (42–44 s)
 *   60–120 wave spreads across both atria  (44–46 s)
 *   120–150 AV node delay                  (46–47 s)
 *   150–210 His → bundle branches → Purkinje (47–49 s)
 *   210+   ventricles depolarised → contraction, then repolarisation
 */
export const CONDUCTION_TIMES = {
  saFire: 20,
  atrialStart: 60,
  atrialEnd: 120,
  avStart: 120,
  avEnd: 150,
  hisStart: 150,
  hisEnd: 166,
  branchEnd: 186,
  purkinjeEnd: 210,
  ventricularContraction: 210,
};

const T = CONDUCTION_TIMES;
const PLANE = 'L1000,474 L800,500 L620,506 L480,560 L400,582 L200,592 L-200,600';
const AV_PLANE_ABOVE = `M-200,-300 L1200,-300 L1200,474 ${PLANE} Z`;
const AV_PLANE_BELOW = `M-200,1300 L1200,1300 L1200,474 ${PLANE} Z`;

const lineLen = (pts: P[]) => new Polyline(sampleSpline(pts, false, 10)).length;

const Signal: React.FC<{pts: P[]; p: number; act: Activation; width?: number; fade: number}> = ({pts, p, act, width = 5, fade}) => {
  const w = warpAll(pts, act);
  const d = openPath(w);
  const L = lineLen(w) + 2;
  const pl = new Polyline(sampleSpline(w, false, 10));
  const head = pl.at(pl.length * clamp(p));
  return (
    <g opacity={fade}>
      <path d={d} fill="none" stroke={C.signal} strokeWidth={width * 0.5} opacity={0.18} />
      <path d={d} fill="none" stroke={C.signal} strokeWidth={width * 2.4} opacity={0.35} filter="url(#elecGlow)" strokeDasharray={L} strokeDashoffset={L * (1 - clamp(p))} />
      <path d={d} fill="none" stroke={C.signal} strokeWidth={width} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - clamp(p))} />
      {p > 0 && p < 1 && <circle cx={head.x} cy={head.y} r={width * 1.8} fill="#fff6e0" filter="url(#elecGlow)" />}
    </g>
  );
};

export const ElectricalConduction: React.FC<{lf: number; act: Activation; opacity: number}> = ({lf, act, opacity}) => {
  if (opacity <= 0.001) return null;
  const sa = warp(CONDUCTION.sa, act);
  const av = warp(CONDUCTION.av, act);
  const saPulse = ramp(lf, 0, T.saFire) * (0.6 + 0.4 * Math.sin(lf * 0.35) ** 2);
  const saOn = ramp(lf, 0, 14) * (1 - ramp(lf, 230, 260));
  // atrial depolarisation wavefront from the SA node
  const atrialP = clamp((lf - T.atrialStart) / (T.atrialEnd - T.atrialStart));
  const waveR = 40 + atrialP * 620;
  const atrialTint = smoothstep(T.atrialStart, T.atrialStart + 20, lf) * (1 - smoothstep(T.avEnd + 40, T.avEnd + 90, lf));
  // AV node delay pulse
  const avOn = ramp(lf, T.avStart - 6, T.avStart + 4) * (1 - ramp(lf, 240, 270));
  const avDelay = clamp((lf - T.avStart) / (T.avEnd - T.avStart));
  const hisP = clamp((lf - T.hisStart) / (T.hisEnd - T.hisStart));
  const brP = clamp((lf - T.hisEnd) / (T.branchEnd - T.hisEnd));
  const pkP = clamp((lf - T.branchEnd) / (T.purkinjeEnd - T.branchEnd));
  const ventTint = smoothstep(T.branchEnd, T.purkinjeEnd, lf) * (1 - smoothstep(270, 320, lf));
  const pathFade = 1 - ramp(lf, 280, 330) * 0.65;

  const outer = closedPath(warpAll(HEART_OUTER, act));
  const atria = [closedPath(warpAll(RA_CAVITY, act)), closedPath(warpAll(LA_CAVITY, act))];
  const apex = warp({x: 640, y: 880}, act);

  return (
    <g opacity={opacity}>
      <defs>
        <filter id="elecGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <clipPath id="atrialZone">
          <path d={outer} transform="translate(0,0)" />
        </clipPath>
        {/* the fibrous AV plane electrically insulates atria from ventricles */}
        <clipPath id="atriaOnly">
          <path d={AV_PLANE_ABOVE} />
        </clipPath>
        <clipPath id="ventOnly">
          <path d={AV_PLANE_BELOW} />
        </clipPath>
        <radialGradient id="depolGrad">
          <stop offset="0" stopColor={C.signal} stopOpacity="0.05" />
          <stop offset="0.86" stopColor={C.signal} stopOpacity="0.16" />
          <stop offset="0.97" stopColor="#fff1c9" stopOpacity="0.6" />
          <stop offset="1" stopColor={C.signal} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ventDepol" cx="0.5" cy="1" r="1">
          <stop offset="0" stopColor={C.signal} stopOpacity="0.32" />
          <stop offset="1" stopColor={C.signal} stopOpacity="0.04" />
        </radialGradient>
      </defs>
      {/* atrial depolarisation wave (clipped to atrial myocardium above the AV plane) */}
      <g clipPath="url(#atrialZone)">
        <g clipPath="url(#atriaOnly)" opacity={atrialTint}>
          <circle cx={sa.x} cy={sa.y} r={waveR} fill="url(#depolGrad)" />
          {atria.map((d, i) => (
            <path key={i} d={d} fill={C.signal} opacity={0.06 * atrialP} />
          ))}
        </g>
        {/* ventricular depolarisation from apex upward (after Purkinje) */}
        <g clipPath="url(#ventOnly)" opacity={ventTint}>
          <circle cx={apex.x} cy={apex.y} r={80 + pkP * 520} fill="url(#ventDepol)" />
        </g>
      </g>
      {/* internodal / Bachmann pathways */}
      <Signal pts={[CONDUCTION.sa, {x: 330, y: 380}, {x: 370, y: 470}, CONDUCTION.av]} p={atrialP} act={act} width={3} fade={pathFade * 0.8} />
      <Signal pts={[CONDUCTION.sa, {x: 420, y: 300}, {x: 560, y: 320}, {x: 650, y: 330}]} p={atrialP} act={act} width={3} fade={pathFade * 0.8} />
      {/* His bundle → bundle branches → Purkinje fibres */}
      <Signal pts={CONDUCTION.his} p={hisP} act={act} width={5.5} fade={pathFade} />
      <Signal pts={CONDUCTION.leftBundle} p={brP} act={act} width={4.5} fade={pathFade} />
      <Signal pts={CONDUCTION.rightBundle} p={brP} act={act} width={4} fade={pathFade} />
      {CONDUCTION.purkinje.map((pp, i) => (
        <Signal key={i} pts={pp} p={pkP} act={act} width={2.2} fade={pathFade} />
      ))}
      {/* SA node */}
      <g opacity={saOn}>
        <circle cx={sa.x} cy={sa.y} r={34 * saPulse} fill={C.signal} opacity={0.35} filter="url(#elecGlow)" />
        <circle cx={sa.x} cy={sa.y} r={11} fill={C.signal} />
        <circle cx={sa.x} cy={sa.y} r={11 + 30 * ((lf % 30) / 30)} fill="none" stroke={C.signal} strokeWidth={2} opacity={0.6 * (1 - (lf % 30) / 30) * (1 - ramp(lf, 60, 80))} />
      </g>
      {/* AV node with delay ring */}
      <g opacity={avOn}>
        <circle cx={av.x} cy={av.y} r={24} fill={C.signal} opacity={0.3} filter="url(#elecGlow)" />
        <circle cx={av.x} cy={av.y} r={10} fill={C.signal} />
        {avDelay > 0 && avDelay < 1 && (
          <circle
            cx={av.x}
            cy={av.y}
            r={22}
            fill="none"
            stroke="#fff1c9"
            strokeWidth={3}
            strokeDasharray={2 * Math.PI * 22}
            strokeDashoffset={2 * Math.PI * 22 * (1 - avDelay)}
            transform={`rotate(-90 ${av.x} ${av.y})`}
          />
        )}
      </g>
    </g>
  );
};
