import React from 'react';
import type {CardiacState} from '../engine/CardiacCycleController';
import {clamp, ramp} from '../engine/geometry';
import {C, FONT} from '../theme';

const mono: React.CSSProperties = {fontFamily: FONT.mono, letterSpacing: 2, textTransform: 'uppercase'};

export const SceneChip: React.FC<{index: number; title: string; opacity: number}> = ({index, title, opacity}) => (
  <div style={{position: 'absolute', left: 64, top: 54, opacity, display: 'flex', alignItems: 'center', gap: 14}}>
    <div style={{...mono, color: C.signal, fontSize: 18}}>{String(index).padStart(2, '0')}</div>
    <div style={{width: 36, height: 1, background: C.hairline}} />
    <div style={{...mono, color: C.dim, fontSize: 18}}>{title}</div>
  </div>
);

export const Legend: React.FC<{opacity: number}> = ({opacity}) => (
  <div style={{position: 'absolute', left: 64, bottom: 48, opacity, fontFamily: FONT.sans, color: C.dim, fontSize: 17, lineHeight: 1.5}}>
    <div style={{display: 'flex', gap: 18, alignItems: 'center'}}>
      <span style={{display: 'flex', alignItems: 'center', gap: 7}}>
        <span style={{width: 13, height: 8, borderRadius: 6, background: C.oxyPoor, display: 'inline-block'}} /> Oxygen-poor
      </span>
      <span style={{display: 'flex', alignItems: 'center', gap: 7}}>
        <span style={{width: 13, height: 8, borderRadius: 6, background: C.oxyRich, display: 'inline-block'}} /> Oxygen-rich
      </span>
    </div>
    <div style={{fontSize: 14, opacity: 0.85}}>Teaching colours only — all blood is red</div>
  </div>
);

const VALVE_ORDER = [
  ['tricuspid', 'Tricuspid'],
  ['pulmonary', 'Pulmonary'],
  ['mitral', 'Mitral'],
  ['aortic', 'Aortic'],
] as const;

/** Phase read-out + valve states straight from the CardiacCycleController. */
export const CyclePhaseStrip: React.FC<{st: CardiacState; opacity: number; only?: ('tricuspid' | 'pulmonary' | 'mitral' | 'aortic')[]}> = ({
  st,
  opacity,
  only,
}) => {
  if (opacity <= 0.001) return null;
  const valves = VALVE_ORDER.filter(([k]) => !only || only.includes(k));
  return (
    <div
      style={{
        position: 'absolute',
        right: 64,
        top: 46,
        opacity,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 10,
      }}
    >
      <div style={{...mono, fontSize: 15, color: C.dim}}>Cardiac cycle phase</div>
      <div style={{fontFamily: FONT.sans, fontSize: 27, fontWeight: 500, color: C.label}}>{st.phase}</div>
      <div style={{display: 'flex', gap: 8}}>
        {valves.map(([k, name]) => {
          const o = st.valves[k];
          const open = o > 0.5;
          return (
            <div
              key={k}
              style={{
                ...mono,
                fontSize: 13,
                letterSpacing: 1.2,
                padding: '5px 9px',
                borderRadius: 6,
                border: `1px solid ${open ? C.signal : C.hairline}`,
                color: open ? C.signal : C.dim,
                background: open ? 'rgba(233,184,93,0.10)' : 'rgba(8,21,37,0.5)',
              }}
            >
              {name} {open ? 'open' : 'closed'}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** Schematic ECG strip drawn progressively and aligned to the conduction overlay (not diagnostic). */
export const ECGStrip: React.FC<{lf: number; opacity: number}> = ({lf, opacity}) => {
  if (opacity <= 0.001) return null;
  const W = 520;
  const H = 120;
  const total = 360;
  const g = (x: number, c: number, w: number, a: number) => a * Math.exp(-(((x - c) / w) ** 2));
  const y = (f: number) =>
    g(f, 90, 18, -14) + // P wave — atrial depolarisation (44–46 s)
    g(f, 176, 4, 8) + g(f, 186, 5, -62) + g(f, 196, 4, 18) + // QRS — ventricular depolarisation
    g(f, 290, 26, -20); // T wave — ventricular repolarisation
  const pts: string[] = [];
  const upto = clamp(lf, 0, total);
  for (let f = 0; f <= upto; f += 1.5) pts.push(`${((f / total) * W).toFixed(1)},${(H * 0.62 + y(f)).toFixed(1)}`);
  const hx = (upto / total) * W;
  const labels: [number, string, number][] = [
    [90, 'P', -34],
    [186, 'QRS', -78],
    [290, 'T', -42],
  ];
  return (
    <div style={{position: 'absolute', left: 64, bottom: 118, opacity}}>
      <div style={{...mono, fontSize: 14, color: C.dim, marginBottom: 6, textAlign: 'left'}}>Schematic ECG · electrical, not mechanical</div>
      <svg width={W} height={H} style={{overflow: 'visible'}}>
        <rect x={0} y={0} width={W} height={H} fill="rgba(8,21,37,0.55)" rx={8} />
        {Array.from({length: 13}, (_, i) => (
          <line key={i} x1={(i * W) / 12} x2={(i * W) / 12} y1={0} y2={H} stroke={C.hairline} strokeWidth={0.6} opacity={0.4} />
        ))}
        <polyline points={pts.join(' ')} fill="none" stroke={C.signal} strokeWidth={2.4} />
        <circle cx={hx} cy={H * 0.62 + y(upto)} r={4} fill="#fff6e0" />
        {labels.map(([f, t, dy]) =>
          lf > f + 6 ? (
            <text key={t} x={(f / total) * W} y={H * 0.62 + dy} fill={C.signal} fontFamily={FONT.mono} fontSize={14} textAnchor="middle">
              {t}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
};

export const Badge: React.FC<{text: string; opacity: number; top?: number}> = ({text, opacity, top = 100}) => (
  <div
    style={{
      position: 'absolute',
      left: 64,
      top,
      opacity,
      ...mono,
      fontSize: 15,
      color: C.signal,
      border: `1px solid rgba(233,184,93,0.5)`,
      padding: '6px 12px',
      borderRadius: 6,
      background: 'rgba(8,21,37,0.5)',
    }}
  >
    {text}
  </div>
);

/** Title with a soft moving text mask. */
export const TitleCard: React.FC<{frame: number; from: number}> = ({frame, from}) => {
  const p = ramp(frame, from, from + 40);
  const sub = ramp(frame, from + 22, from + 55);
  const out = 1 - ramp(frame, 162, 178);
  const edge = -20 + p * 140;
  const mask = `linear-gradient(90deg, #000 ${edge - 20}%, transparent ${edge}%)`;
  return (
    <div style={{position: 'absolute', left: 150, top: 380, width: 820, opacity: out}}>
      <div style={{...mono, color: C.signal, fontSize: 18, opacity: sub, marginBottom: 22}}>How the human heart pumps blood</div>
      <div
        style={{
          fontFamily: FONT.display,
          fontWeight: 300,
          fontSize: 92,
          lineHeight: 1.04,
          color: C.label,
          letterSpacing: -1.5,
          WebkitMaskImage: mask,
          maskImage: mask,
          transform: `translateY(${(1 - p) * 14}px)`,
        }}
      >
        The Journey
        <br />
        of a Heartbeat
      </div>
      <div style={{width: 260 * sub, height: 1, background: C.hairline, marginTop: 34}} />
    </div>
  );
};

export const FinalText: React.FC<{frame: number}> = ({frame}) => {
  const lines = ['One Heart.', 'Two Circulations.', 'A Continuous Journey.'];
  return (
    <div style={{position: 'absolute', left: 1170, top: 380, width: 720}}>
      {lines.map((l, i) => {
        const p = ramp(frame, 1712 + i * 14, 1740 + i * 14);
        const edge = -20 + p * 140;
        const mask = `linear-gradient(90deg, #000 ${edge - 20}%, transparent ${edge}%)`;
        return (
          <div
            key={l}
            style={{
              fontFamily: FONT.display,
              fontWeight: i === 2 ? 500 : 300,
              fontSize: 56,
              lineHeight: 1.2,
              color: i === 2 ? C.label : 'rgba(232,243,250,0.86)',
              letterSpacing: -0.8,
              WebkitMaskImage: mask,
              maskImage: mask,
            }}
          >
            {l}
          </div>
        );
      })}
      <div style={{...mono, fontSize: 16, color: C.dim, marginTop: 30, opacity: ramp(frame, 1760, 1785)}}>
        Pulmonary circulation · Systemic circulation
      </div>
    </div>
  );
};
