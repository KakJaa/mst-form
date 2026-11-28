import React, {useMemo} from 'react';
import {LA_CAVITY, LV_CAVITY, RA_CAVITY, RV_CAVITY, VESSELS} from '../engine/anatomy';
import {warp, warpAll, type Activation} from '../engine/ChamberContraction';
import type {Layer} from '../engine/flowRoutes';
import {closedPath, polyPath, tubePolygon, type P} from '../engine/geometry';
import type {ParticleFrame} from '../engine/particles';
import {C} from '../theme';
import {AORTA_ARCH, AORTA_DESC} from './HeartAnatomy';
import {LUNG_BRANCHES} from './PulmonaryCirculation';

const lumen = (id: keyof typeof VESSELS | 'aortaArch' | 'aortaDesc') => {
  const v = id === 'aortaArch' ? AORTA_ARCH : id === 'aortaDesc' ? AORTA_DESC : VESSELS[id];
  return polyPath(tubePolygon(v.c, v.hw - 1));
};

/** Mask (clip) shapes for each render layer — particles can never be drawn outside them. */
export const layerMask = (layer: Layer, act: Activation): string[] => {
  switch (layer) {
    case 'chambers':
      return [
        closedPath(warpAll(RA_CAVITY, act)),
        closedPath(warpAll(LA_CAVITY, act)),
        closedPath(warpAll(LV_CAVITY, act)),
        ...(['svc', 'ivc', 'lpvSup', 'lpvInf', 'aortaArch', 'brachio', 'lcca', 'lsub'] as const).map(lumen),
      ];
    case 'rv':
      return [closedPath(warpAll(RV_CAVITY, act)), lumen('pulmonaryTrunk')];
    case 'front':
      return [lumen('lpa')];
    case 'lung':
      return LUNG_BRANCHES.map((v) => polyPath(tubePolygon(v.c, v.hw - 1)));
    case 'behind':
      return [lumen('rpa'), lumen('rpvSup'), lumen('rpvInf'), lumen('aortaDesc')];
  }
};

export type ColorFn = (p: ParticleFrame[number]) => string;

/** Directional red-blood-cell glyph oriented along the flow, with a speed trail. */
export const RBC: React.FC<{x: number; y: number; angle: number; speed: number; color: string; alpha: number; size?: number}> = ({
  x,
  y,
  angle,
  speed,
  color,
  alpha,
  size = 1,
}) => {
  const trail = Math.min(26, speed * 1.6) * size;
  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${size})`} opacity={alpha}>
      {trail > 2 && <line x1={-trail - 6} y1={0} x2={-5} y2={0} stroke={color} strokeWidth={3.2} strokeLinecap="round" opacity={0.28} />}
      <ellipse rx={7.2} ry={4.6} fill={color} />
      <ellipse rx={3.6} ry={2.1} fill="#000" opacity={0.22} />
      <ellipse cx={-1.5} cy={-2.2} rx={3.4} ry={1.1} fill="#fff" opacity={0.28} />
    </g>
  );
};

export const BloodParticles: React.FC<{
  id: string;
  data: ParticleFrame;
  layer: Layer;
  act: Activation;
  color: ColorFn;
  opacity?: number;
  /** override band for e.g. scene-specific visibility */
  filter?: (p: ParticleFrame[number]) => boolean;
}> = ({id, data, layer, act, color, opacity = 1, filter}) => {
  const masks = layerMask(layer, act);
  const items = useMemo(
    () => data.filter((p) => p.layer === layer && p.alpha > 0.02 && (!filter || filter(p))),
    [data, layer, filter],
  );
  if (opacity <= 0.001) return null;
  const clip = `pclip-${id}-${layer}`;
  return (
    <g opacity={opacity}>
      <clipPath id={clip}>
        {masks.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {items.map((p, i) => {
          const w: P = p.warp ? warp({x: p.x, y: p.y}, act) : {x: p.x, y: p.y};
          return <RBC key={i} x={w.x} y={w.y} angle={p.angle} speed={p.speed} color={color(p)} alpha={p.alpha} />;
        })}
      </g>
    </g>
  );
};

export const oxyColor = (oxy: 'poor' | 'rich') => (oxy === 'poor' ? C.oxyPoor : C.oxyRich);
