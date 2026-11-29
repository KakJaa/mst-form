import React from 'react';
import {random} from 'remotion';

/**
 * Deterministic steam: soft particles born periodically, rising with curl drift,
 * expanding and fading. Coordinates in parent SVG space; (x,y) = emitter centre.
 */
export const Steam: React.FC<{
  f: number;
  x?: number;
  y?: number;
  w?: number;
  rise?: number;
  amount?: number; // 0..1 intensity
  seed?: string;
  size?: number;
  count?: number;
  life?: number;
}> = ({f, x = 0, y = 0, w = 200, rise = 420, amount = 1, seed = 's', size = 60, count = 26, life = 70}) => {
  if (amount <= 0.01) return null;
  const parts: React.ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    const off = random(`${seed}o${i}`) * life;
    const age = (f + off) % life;
    const gen = Math.floor((f + off) / life);
    const t = age / life;
    const sx = (random(`${seed}x${i}${gen}`) - 0.5) * w;
    const drift = Math.sin(t * 3 + random(`${seed}d${i}${gen}`) * 6) * 30 * t + (random(`${seed}dr${i}${gen}`) - 0.5) * 80 * t;
    const px = x + sx * (1 - t * 0.3) + drift;
    const py = y - t * rise * (0.7 + 0.5 * random(`${seed}r${i}`));
    const r = size * (0.4 + t * 1.4) * (0.7 + 0.6 * random(`${seed}s${i}`));
    const a = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.42 * amount;
    parts.push(<circle key={i} cx={px} cy={py} r={r} fill={`url(#steamG)`} opacity={a} />);
  }
  return <g style={{mixBlendMode: 'screen'}}>{parts}</g>;
};

export const SteamDefs: React.FC = () => (
  <defs>
    <radialGradient id="steamG">
      <stop offset="0" stopColor="rgba(255,255,255,0.85)" />
      <stop offset="0.45" stopColor="rgba(255,255,255,0.35)" />
      <stop offset="1" stopColor="rgba(255,255,255,0)" />
    </radialGradient>
  </defs>
);
