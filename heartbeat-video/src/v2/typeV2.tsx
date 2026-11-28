import React from 'react';
import type {Cam} from '../components/CameraRig';
import {clamp, ramp, type P} from '../engine/geometry';
import {projectV, type Viewport} from './layout';

/** V2 type system — sizes are for the 1920×1080 / 1080×1920 canvases. */
export const T2 = {
  font: '"Manrope", "Inter", "Helvetica Neue", Arial, sans-serif',
  title: 100,
  heading: 76,
  label: 54,
  body: 50,
  caption: 50,
  minor: 40,
  ink: '#142233',
  inkSoft: '#3E5064',
  paper: '#FFFFFF',
  open: '#0E7A63',
  poor: '#2F7FD6',
  rich: '#C8283E',
};

/** approximate advance width of Manrope at weight 600 */
export const textWidth = (s: string, size: number, weight = 600) => s.length * size * (weight >= 700 ? 0.6 : 0.565);

export type LabelV2Spec = {
  id: string;
  text: string;
  /** dynamic status pill (e.g. valve open / closed) */
  pill?: {text: string; on: boolean};
  note?: string;
  color?: string;
  anchors: P[];
  /** text baseline position in screen px */
  slot: P;
  in: number;
  out: number;
};

export const labelV2Progress = (l: {in: number; out: number}, f: number) => ramp(f, l.in, l.in + 18) * (1 - ramp(f, l.out - 12, l.out));

/** Box of a V2 label in screen space (used for layout QC). */
export const labelV2Box = (l: LabelV2Spec) => {
  const w = Math.max(textWidth(l.text, T2.label), l.note ? textWidth(l.note, T2.minor, 500) : 0, l.pill ? textWidth(l.pill.text, T2.minor) + 48 : 0);
  const h = T2.label * 1.1 + (l.pill || l.note ? T2.minor * 1.6 : 0);
  return {x: l.slot.x, y: l.slot.y - T2.label * 0.9, w, h};
};

export const LabelV2: React.FC<{l: LabelV2Spec; cam: Cam; vp: Viewport; p: number}> = ({l, cam, vp, p}) => {
  if (p <= 0.001) return null;
  const box = labelV2Box(l);
  const lineP = clamp(p * 1.5);
  const textP = clamp(p * 1.5 - 0.4);
  const col = l.color ?? T2.ink;
  // leader leaves from the right end of the title line
  const sx = l.slot.x + Math.max(textWidth(l.text, T2.label), l.note && !l.pill ? textWidth(l.note, T2.minor, 500) : 0) + 22;
  const sy = l.slot.y - T2.label * 0.32;
  return (
    <g>
      {l.anchors.map((a, i) => {
        const A = projectV(a, cam, vp);
        const ex = sx + (A.x - sx) * lineP;
        const ey = sy + (A.y - sy) * lineP;
        return (
          <g key={i}>
            <path d={`M${sx},${sy}L${ex},${ey}`} stroke="#fff" strokeWidth={8} strokeLinecap="round" opacity={0.75 * lineP} />
            <path d={`M${sx},${sy}L${ex},${ey}`} stroke={col} strokeWidth={3.5} strokeLinecap="round" />
            <circle cx={A.x} cy={A.y} r={15 * lineP} fill="#fff" fillOpacity={0.85} stroke={col} strokeWidth={3.5} />
            <circle cx={A.x} cy={A.y} r={5 * lineP} fill={col} />
          </g>
        );
      })}
      <g opacity={textP} transform={`translate(${(1 - textP) * -10},0)`}>
        <text x={l.slot.x} y={l.slot.y} fill={col} fontFamily={T2.font} fontWeight={700} fontSize={T2.label} letterSpacing={-0.5}>
          {l.text}
        </text>
        {l.pill && (
          <g transform={`translate(${l.slot.x},${l.slot.y + 22})`}>
            <rect
              width={textWidth(l.pill.text, T2.minor) + 44}
              height={T2.minor * 1.35}
              rx={T2.minor * 0.675}
              fill={l.pill.on ? T2.open : '#FFFFFF'}
              stroke={l.pill.on ? T2.open : T2.ink}
              strokeWidth={2.5}
            />
            <text x={22} y={T2.minor * 0.98} fill={l.pill.on ? '#FFFFFF' : T2.ink} fontFamily={T2.font} fontWeight={600} fontSize={T2.minor}>
              {l.pill.text}
            </text>
          </g>
        )}
        {l.note && !l.pill && (
          <text x={l.slot.x} y={l.slot.y + T2.minor * 1.35} fill={T2.inkSoft} fontFamily={T2.font} fontWeight={500} fontSize={T2.minor}>
            {l.note}
          </text>
        )}
      </g>
    </g>
  );
};
