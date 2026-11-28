import React from 'react';
import {clamp, type P} from '../engine/geometry';
import {C, FONT} from '../theme';
import {project, type Cam} from './CameraRig';

export type LabelSpec = {
  id: string;
  text: string;
  sub?: string;
  anchor: P; // world point
  dx: number; // screen offset of the text block from the anchor
  dy: number;
  align?: 'left' | 'right';
  color?: string;
};

export const LABEL_FONT = 26;
export const SUB_FONT = 19;

/** Approximate text box (used by the overlap validator and the renderer). */
export const labelBox = (l: LabelSpec, cam: Cam) => {
  const a = project(l.anchor, cam);
  const w = Math.max(l.text.length * LABEL_FONT * 0.56, (l.sub?.length ?? 0) * SUB_FONT * 0.6) + 8;
  const h = LABEL_FONT * 1.25 + (l.sub ? SUB_FONT * 1.4 : 0);
  const tx = a.x + l.dx;
  const ty = a.y + l.dy;
  const x0 = l.align === 'right' ? tx - w : tx;
  return {x: x0, y: ty - LABEL_FONT, w, h, ax: a.x, ay: a.y, tx, ty};
};

/**
 * AnatomicalLabel — screen-space (fixed size, never scaled by the camera) label with a
 * leader line to a world-space anchor that follows camera motion.
 */
export const AnatomicalLabel: React.FC<{l: LabelSpec; cam: Cam; p: number}> = ({l, cam, p}) => {
  if (p <= 0.001) return null;
  const b = labelBox(l, cam);
  const lineP = clamp(p * 1.6);
  const textP = clamp(p * 1.6 - 0.6);
  const elbowX = b.tx + (l.align === 'right' ? 16 : -16);
  const ex = b.ax + (elbowX - b.ax) * lineP;
  const ey = b.ay + (b.ty - 9 - b.ay) * lineP;
  const col = l.color ?? C.label;
  return (
    <g>
      <circle cx={b.ax} cy={b.ay} r={9 * lineP} fill="none" stroke={col} strokeWidth={1.5} opacity={0.85} />
      <circle cx={b.ax} cy={b.ay} r={3} fill={col} opacity={lineP} />
      <path d={`M${b.ax},${b.ay}L${ex},${ey}`} stroke={col} strokeWidth={1.4} opacity={0.75} />
      <g opacity={textP} transform={`translate(0,${(1 - textP) * 6})`}>
        <text
          x={b.tx}
          y={b.ty}
          fill={col}
          fontFamily={FONT.sans}
          fontWeight={500}
          fontSize={LABEL_FONT}
          letterSpacing={0.4}
          textAnchor={l.align === 'right' ? 'end' : 'start'}
          style={{paintOrder: 'stroke'}}
          stroke={C.navy}
          strokeWidth={5}
          strokeOpacity={0.6}
        >
          {l.text}
        </text>
        {l.sub && (
          <text
            x={b.tx}
            y={b.ty + SUB_FONT * 1.45}
            fill="rgba(232,243,250,0.74)"
            fontFamily={FONT.sans}
            fontSize={SUB_FONT}
            letterSpacing={0.2}
            textAnchor={l.align === 'right' ? 'end' : 'start'}
          >
            {l.sub}
          </text>
        )}
      </g>
    </g>
  );
};
