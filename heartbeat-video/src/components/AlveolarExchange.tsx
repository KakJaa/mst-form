import React from 'react';
import {clamp, easeInOut, prng, ramp, smoothstep} from '../engine/geometry';
import {C, FONT, mixHex} from '../theme';
import {RBC} from './BloodParticles';

/**
 * AlveolarExchange — magnified, schematic alveolar–capillary interface (screen space).
 * O₂ diffuses from alveolar air across the thin membrane into the blood (and onto red
 * blood cells); CO₂ diffuses from the blood into the alveolus. Gas is drawn as labelled
 * molecular glyphs that cross the membrane — never as air bubbles inside a vessel.
 * `lf` = local frame (0 at the start of the magnified view).
 */
export const MEMBRANE_Y = 640; // alveolar wall / capillary wall interface
export const CAP_TOP = 652;
export const CAP_BOT = 800;

type Mol = {x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; seed: number};

const makeMols = (seed: number, n: number, kind: 'o2' | 'co2'): Mol[] => {
  const r = prng(seed);
  return Array.from({length: n}, (_, i) => {
    const x = 340 + ((i + r()) / n) * 1240;
    const inAir = {x: x + (r() - 0.5) * 120, y: 300 + r() * 280};
    const inBlood = {x: x + 40 + (r() - 0.5) * 60, y: CAP_TOP + 30 + r() * 100};
    const a = kind === 'o2' ? inAir : inBlood;
    const b = kind === 'o2' ? inBlood : inAir;
    return {x0: a.x, y0: a.y, x1: b.x, y1: b.y, t0: 20 + r() * 70, dur: 46 + r() * 26, seed: r()};
  });
};
export const O2 = makeMols(101, 34, 'o2');
export const CO2 = makeMols(202, 22, 'co2');

export const molPos = (m: Mol, lf: number) => {
  const t = clamp((lf - m.t0) / m.dur);
  const e = easeInOut(t);
  const wob = Math.sin(lf * 0.21 + m.seed * 30) * 7 * (1 - Math.abs(2 * t - 1));
  return {x: m.x0 + (m.x1 - m.x0) * e + wob, y: m.y0 + (m.y1 - m.y0) * e, t};
};

const O2Glyph: React.FC<{x: number; y: number; a: number}> = ({x, y, a}) => (
  <g transform={`translate(${x},${y})`} opacity={a}>
    <circle cx={-5.5} cy={0} r={7} fill="#dff1fb" />
    <circle cx={5.5} cy={0} r={7} fill="#dff1fb" />
    <circle cx={-7} cy={-2.5} r={2.2} fill="#fff" opacity={0.8} />
  </g>
);
const CO2Glyph: React.FC<{x: number; y: number; a: number}> = ({x, y, a}) => (
  <g transform={`translate(${x},${y})`} opacity={a}>
    <circle cx={-11} cy={0} r={6.2} fill="#c7d2dc" />
    <circle cx={11} cy={0} r={6.2} fill="#c7d2dc" />
    <circle cx={0} cy={0} r={7.4} fill="#56616d" />
  </g>
);

export const AlveolarExchange: React.FC<{lf: number; opacity: number; pan: number}> = ({lf, opacity, pan}) => {
  if (opacity <= 0.001) return null;
  // red blood cells in the capillary — slow, educational
  const cells = Array.from({length: 26}, (_, i) => {
    const r = prng(500 + i);
    const base = (i / 26) * 2300 - 200;
    const x = ((base + lf * 3.2 + 2400) % 2300) - 200;
    const y = CAP_TOP + 32 + r() * 86;
    // schematic indicator: shifts blue→red as cells pass the exchange zone, once exchange is under way
    const zone = smoothstep(420, 1300, x);
    const time = ramp(lf, 30, 120);
    const ox = clamp(zone * time + ramp(lf, 90, 140) * 0.9 * smoothstep(200, 900, x));
    return {x, y, ox, tilt: (r() - 0.5) * 24};
  });
  const membraneLabel = ramp(lf, 8, 30);
  const o2Label = ramp(lf, 26, 46);
  const co2Label = ramp(lf, 40, 60);
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id="tissueBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1d2e" />
          <stop offset="1" stopColor="#081525" />
        </linearGradient>
        <radialGradient id="alvAir" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#2d5571" stopOpacity="0.55" />
          <stop offset="1" stopColor="#19354A" stopOpacity="0.85" />
        </radialGradient>
        <linearGradient id="capFill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1a1f33" />
          <stop offset="1" stopColor="#2a141c" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={1920} height={1080} fill="url(#tissueBg)" />
      <g transform={`translate(${-pan},0)`}>
        {/* alveolus */}
        <path
          d={`M120,${MEMBRANE_Y} C120,300 420,150 960,150 C1500,150 1820,300 1820,${MEMBRANE_Y} Z`}
          fill="url(#alvAir)"
          stroke="#9fc4dd"
          strokeWidth={5}
          strokeOpacity={0.55}
        />
        {/* neighbouring alveoli (context) */}
        <path d="M-400,640 C-400,380 -150,260 60,300 C110,420 110,560 100,640 Z" fill="#19354A" opacity={0.5} stroke="#9fc4dd" strokeOpacity={0.3} strokeWidth={3} />
        <path d="M1850,640 C1860,420 2000,300 2250,320 C2400,400 2420,560 2420,640 Z" fill="#19354A" opacity={0.5} stroke="#9fc4dd" strokeOpacity={0.3} strokeWidth={3} />
        {/* capillary */}
        <rect x={-400} y={CAP_TOP} width={2900} height={CAP_BOT - CAP_TOP} fill="url(#capFill)" />
        <line x1={-400} y1={CAP_TOP} x2={2500} y2={CAP_TOP} stroke="#c9a0a8" strokeWidth={4} opacity={0.6} />
        <line x1={-400} y1={CAP_BOT} x2={2500} y2={CAP_BOT} stroke="#c9a0a8" strokeWidth={4} opacity={0.6} />
        {/* membrane highlight */}
        <rect x={120} y={MEMBRANE_Y - 3} width={1700} height={CAP_TOP - MEMBRANE_Y + 6} fill={C.signal} opacity={0.14 * membraneLabel} />
        {cells.map((c, i) => (
          <RBC key={i} x={c.x} y={c.y} angle={c.tilt} speed={3.2} color={mixHex(C.oxyPoor, C.oxyRich, c.ox)} alpha={1} size={3} />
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

      {/* screen-space labels */}
      <g fontFamily={FONT.sans} fill={C.label}>
        <text x={160} y={120} fontSize={20} fontFamily={FONT.mono} letterSpacing={2} fill={C.dim}>
          MAGNIFIED · ALVEOLAR–CAPILLARY INTERFACE · SCHEMATIC, NOT TO SCALE
        </text>
        <text x={960} y={250} fontSize={30} fontWeight={500} textAnchor="middle" opacity={ramp(lf, 4, 20)}>
          Alveolus (air space)
        </text>
        <g opacity={membraneLabel}>
          <line x1={1580} y1={MEMBRANE_Y + 4} x2={1640} y2={560} stroke={C.signal} strokeWidth={1.5} />
          <text x={1648} y={552} fontSize={22} fill={C.signal}>
            Thin alveolar–capillary
          </text>
          <text x={1648} y={580} fontSize={22} fill={C.signal}>
            membrane
          </text>
        </g>
        <text x={160} y={CAP_BOT + 50} fontSize={26} fontWeight={500} opacity={ramp(lf, 10, 26)}>
          Capillary — red blood cells
        </text>
        <g opacity={o2Label}>
          <O2Glyph x={520} y={420} a={1} />
          <text x={548} y={428} fontSize={26} fontWeight={600} fill="#dff1fb">
            O₂ diffuses into the blood
          </text>
          <path d="M760,450 L760,560" stroke="#dff1fb" strokeWidth={2.5} markerEnd="url(#arrowO2)" opacity={0.8} />
        </g>
        <g opacity={co2Label}>
          <CO2Glyph x={1180} y={420} a={1} />
          <text x={1210} y={428} fontSize={26} fontWeight={600} fill="#c7d2dc">
            CO₂ diffuses into the alveolus
          </text>
          <path d="M1400,560 L1400,450" stroke="#c7d2dc" strokeWidth={2.5} markerEnd="url(#arrowCO2)" opacity={0.8} />
        </g>
        <defs>
          <marker id="arrowO2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#dff1fb" />
          </marker>
          <marker id="arrowCO2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#c7d2dc" />
          </marker>
        </defs>
        <g opacity={ramp(lf, 95, 115)}>
          <text x={1880} y={CAP_BOT + 50} fontSize={24} textAnchor="end" fill={C.oxyRich} fontWeight={600}>
            Oxygen-rich blood → pulmonary veins
          </text>
        </g>
        <g opacity={ramp(lf, 4, 18)}>
          <text x={160} y={CAP_BOT + 88} fontSize={20} fill={C.oxyPoor} fontFamily={FONT.mono}>
            ← from pulmonary artery (oxygen-poor)
          </text>
        </g>
      </g>
    </g>
  );
};
