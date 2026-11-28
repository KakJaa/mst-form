/**
 * V2 magnified alveolar–capillary view: bright microscopic environment, large labels.
 * Motion data (molecule paths, cell flow, oxygenation timing) is shared with V1.
 */
import React from 'react';
import {RBC} from '../components/BloodParticles';
import {CAP_BOT, CAP_TOP, CO2, MEMBRANE_Y, molPos, O2} from '../components/AlveolarExchange';
import {clamp, prng, ramp, smoothstep} from '../engine/geometry';
import {mixHex} from '../theme';
import {T2} from './typeV2';

const O2C = '#11668F';
const CO2C = '#56606B';

const O2Glyph: React.FC<{x: number; y: number; a: number; s?: number}> = ({x, y, a, s = 1}) => (
  <g transform={`translate(${x},${y}) scale(${s})`} opacity={a}>
    <circle cx={-6} cy={0} r={8} fill={O2C} />
    <circle cx={6} cy={0} r={8} fill={O2C} />
    <circle cx={-8} cy={-3} r={2.6} fill="#fff" opacity={0.85} />
  </g>
);
const CO2Glyph: React.FC<{x: number; y: number; a: number; s?: number}> = ({x, y, a, s = 1}) => (
  <g transform={`translate(${x},${y}) scale(${s})`} opacity={a}>
    <circle cx={-12} cy={0} r={7} fill="#9AA6B2" />
    <circle cx={12} cy={0} r={7} fill="#9AA6B2" />
    <circle cx={0} cy={0} r={8.5} fill={CO2C} />
  </g>
);

const Tag: React.FC<{x: number; y: number; text: string; color: string; anchor?: 'start' | 'middle' | 'end'; size?: number}> = ({x, y, text, color, anchor = 'start', size = T2.label}) => (
  <text x={x} y={y} fill={color} fontFamily={T2.font} fontWeight={700} fontSize={size} textAnchor={anchor} letterSpacing={-0.5} style={{paintOrder: 'stroke'}} stroke="#FFFFFF" strokeWidth={8} strokeOpacity={0.85}>
    {text}
  </text>
);

export const AlveolarV2: React.FC<{lf: number; opacity: number; pan: number}> = ({lf, opacity, pan}) => {
  if (opacity <= 0.001) return null;
  const cells = Array.from({length: 26}, (_, i) => {
    const r = prng(500 + i);
    const base = (i / 26) * 2300 - 200;
    const x = ((base + lf * 3.2 + 2400) % 2300) - 200;
    const y = CAP_TOP + 32 + r() * 86;
    const zone = smoothstep(420, 1300, x);
    const time = ramp(lf, 30, 120);
    const ox = clamp(zone * time + ramp(lf, 90, 140) * 0.9 * smoothstep(200, 900, x));
    return {x, y, ox, tilt: (r() - 0.5) * 24};
  });
  const a1 = ramp(lf, 6, 24);
  const aO2 = ramp(lf, 26, 44);
  const aCO2 = ramp(lf, 40, 58);
  const aEnd = ramp(lf, 95, 112);
  // the scene sits below the heading band and above the subtitles
  const G = 'translate(110,236) scale(0.885)';
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id="micBg" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#FBFEFF" />
          <stop offset="1" stopColor="#E3F1F6" />
        </linearGradient>
        <radialGradient id="alvAirV2" cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D5ECF3" />
        </radialGradient>
        <linearGradient id="capV2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E7EEF8" />
          <stop offset="1" stopColor="#F9E1E3" />
        </linearGradient>
        <marker id="arrO2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={O2C} />
        </marker>
        <marker id="arrCO2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={CO2C} />
        </marker>
      </defs>
      <rect width={1920} height={1080} fill="url(#micBg)" />
      <g transform={G}>
        <g transform={`translate(${-pan},0)`}>
          <path d="M-400,640 C-400,380 -150,260 60,300 C110,420 110,560 100,640 Z" fill="#E4F2F7" stroke="#7FB9CC" strokeWidth={4} opacity={0.8} />
          <path d="M1850,640 C1860,420 2000,300 2250,320 C2400,400 2420,560 2420,640 Z" fill="#E4F2F7" stroke="#7FB9CC" strokeWidth={4} opacity={0.8} />
          <path d={`M120,${MEMBRANE_Y} C120,300 420,150 960,150 C1500,150 1820,300 1820,${MEMBRANE_Y} Z`} fill="url(#alvAirV2)" stroke="#4E9FB8" strokeWidth={6} />
          <rect x={-400} y={CAP_TOP} width={2900} height={CAP_BOT - CAP_TOP} fill="url(#capV2)" />
          <line x1={-400} y1={CAP_TOP} x2={2500} y2={CAP_TOP} stroke="#C96A78" strokeWidth={5} />
          <line x1={-400} y1={CAP_BOT} x2={2500} y2={CAP_BOT} stroke="#C96A78" strokeWidth={5} />
          <rect x={120} y={MEMBRANE_Y - 4} width={1700} height={CAP_TOP - MEMBRANE_Y + 8} fill="#E9B85D" opacity={0.35 * a1} />
          {cells.map((c, i) => (
            <RBC key={i} x={c.x} y={c.y} angle={c.tilt} speed={3.2} color={mixHex('#2F7FD6', '#D23246', c.ox)} alpha={1} size={3} />
          ))}
          {O2.map((m, i) => {
            const p = molPos(m, lf);
            const a = clamp((lf - m.t0) / 8) * (1 - smoothstep(0.86, 1, p.t));
            return <O2Glyph key={'o' + i} x={p.x} y={p.y} a={a} />;
          })}
          {CO2.map((m, i) => {
            const p = molPos(m, lf);
            const a = clamp((lf - m.t0) / 8) * (1 - smoothstep(0.9, 1, p.t) * 0.6);
            return <CO2Glyph key={'c' + i} x={p.x} y={p.y} a={a} />;
          })}
        </g>
      </g>
      {/* labels in screen space */}
      <g opacity={a1}>
        <Tag x={960} y={420} text="Alveolus (air sac)" color={T2.ink} anchor="middle" />
      </g>
      <g opacity={aO2}>
        <O2Glyph x={520} y={548} a={1} s={1.6} />
        <Tag x={556} y={566} text="O₂ into the blood" color={O2C} />
        <path d="M640,600 L640,700" stroke={O2C} strokeWidth={6} markerEnd="url(#arrO2)" strokeLinecap="round" />
      </g>
      <g opacity={aCO2}>
        <CO2Glyph x={1190} y={548} a={1} s={1.6} />
        <Tag x={1232} y={566} text="CO₂ out to the air" color={CO2C} />
        <path d="M1460,700 L1460,600" stroke={CO2C} strokeWidth={6} markerEnd="url(#arrCO2)" strokeLinecap="round" />
      </g>
      <g opacity={ramp(lf, 12, 30) * (1 - aEnd)}>
        <rect x={150} y={812} width={300} height={62} rx={14} fill="#FFFFFF" opacity={0.92} />
        <text x={176} y={858} fill={T2.ink} fontFamily={T2.font} fontWeight={700} fontSize={T2.minor}>
          Capillary
        </text>
      </g>
      <g opacity={aEnd}>
        <rect x={1270} y={812} width={560} height={62} rx={14} fill="#FFFFFF" opacity={0.92} />
        <text x={1296} y={858} fill={T2.rich} fontFamily={T2.font} fontWeight={700} fontSize={T2.minor}>
          → to the pulmonary veins
        </text>
      </g>
      <text x={1824} y={130} textAnchor="end" fill={T2.inkSoft} fontFamily={T2.font} fontWeight={600} fontSize={T2.minor} opacity={a1}>
        Magnified · not to scale
      </text>
    </g>
  );
};
