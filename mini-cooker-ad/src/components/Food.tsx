import React from 'react';
import {random} from 'remotion';
import {blobPath, mixColor} from '../lib/anim';

/** Shared gradient defs for food. Mount once per SVG. */
export const FoodDefs: React.FC = () => (
  <defs>
    <radialGradient id="fMeat" cx="0.35" cy="0.3" r="0.75">
      <stop offset="0" stopColor="#e9c49b" />
      <stop offset="0.45" stopColor="#c99568" />
      <stop offset="1" stopColor="#8a5a36" />
    </radialGradient>
    <radialGradient id="fBao" cx="0.4" cy="0.3" r="0.8">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="0.6" stopColor="#f6f1e7" />
      <stop offset="1" stopColor="#d9cfbd" />
    </radialGradient>
    <radialGradient id="fBaoRaw" cx="0.4" cy="0.3" r="0.8">
      <stop offset="0" stopColor="#fbf7ef" />
      <stop offset="0.55" stopColor="#efe6d6" />
      <stop offset="1" stopColor="#c9b99c" />
    </radialGradient>
    <radialGradient id="fBaoDome" cx="0.42" cy="0.38" r="0.62">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="0.55" stopColor="#f7f2e8" />
      <stop offset="0.85" stopColor="#e2d6c0" />
      <stop offset="1" stopColor="#c7b697" />
    </radialGradient>
    <radialGradient id="fBaoDomeRaw" cx="0.42" cy="0.38" r="0.62">
      <stop offset="0" stopColor="#f6f1e6" />
      <stop offset="0.55" stopColor="#ece3d2" />
      <stop offset="0.85" stopColor="#d6c8ae" />
      <stop offset="1" stopColor="#bba98a" />
    </radialGradient>
    <radialGradient id="fBaoKnot" cx="0.4" cy="0.4" r="0.6">
      <stop offset="0" stopColor="#f5ede0" />
      <stop offset="1" stopColor="#bda988" />
    </radialGradient>
    <linearGradient id="fCorn" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#ffd75e" />
      <stop offset="0.5" stopColor="#f6b928" />
      <stop offset="1" stopColor="#d18f12" />
    </linearGradient>
    <radialGradient id="fKernel" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stopColor="#fff0a8" />
      <stop offset="0.5" stopColor="#ffc43a" />
      <stop offset="1" stopColor="#d9930f" />
    </radialGradient>
    <radialGradient id="fBroc" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stopColor="#7fb35a" />
      <stop offset="0.6" stopColor="#3f7a2c" />
      <stop offset="1" stopColor="#24511b" />
    </radialGradient>
    <radialGradient id="fYolk" cx="0.38" cy="0.32" r="0.75">
      <stop offset="0" stopColor="#ffd36b" />
      <stop offset="0.5" stopColor="#ffa41c" />
      <stop offset="1" stopColor="#e47a00" />
    </radialGradient>
    <radialGradient id="fCarrot" cx="0.4" cy="0.35" r="0.7">
      <stop offset="0" stopColor="#ffb46b" />
      <stop offset="1" stopColor="#e86a12" />
    </radialGradient>
    <linearGradient id="fNoodle" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#ffe6a3" />
      <stop offset="1" stopColor="#e9b95c" />
    </linearGradient>
    <radialGradient id="fBroth" cx="0.45" cy="0.4" r="0.7">
      <stop offset="0" stopColor="rgba(214,150,80,0.55)" />
      <stop offset="1" stopColor="rgba(150,90,40,0.75)" />
    </radialGradient>
    <radialGradient id="fBubble" cx="0.35" cy="0.3" r="0.7">
      <stop offset="0" stopColor="rgba(255,255,255,0.9)" />
      <stop offset="0.5" stopColor="rgba(255,255,255,0.25)" />
      <stop offset="1" stopColor="rgba(255,255,255,0.05)" />
    </radialGradient>
    <linearGradient id="fChop" x1="0" x2="1">
      <stop offset="0" stopColor="#d9b07e" />
      <stop offset="0.5" stopColor="#f0d2a6" />
      <stop offset="1" stopColor="#b9895a" />
    </linearGradient>
    <filter id="fLace" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3" />
      <feDisplacementMap in="SourceGraphic" scale="14" />
    </filter>
    <filter id="fSoft" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="3" />
    </filter>
  </defs>
);

export const Meatball: React.FC<{x: number; y: number; r?: number; glossy?: number}> = ({x, y, r = 34, glossy = 1}) => (
  <g transform={`translate(${x},${y})`}>
    <ellipse cy={r * 0.75} rx={r * 0.9} ry={r * 0.25} fill="rgba(30,15,5,0.35)" />
    <circle r={r} fill="url(#fMeat)" />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <circle key={i} cx={Math.cos(i * 2.1) * r * 0.5} cy={Math.sin(i * 2.7) * r * 0.45} r={r * 0.09} fill="rgba(110,70,40,0.35)" />
    ))}
    <ellipse cx={-r * 0.35} cy={-r * 0.4} rx={r * 0.28} ry={r * 0.16} fill={`rgba(255,255,255,${0.55 * glossy})`} transform={`rotate(-30 ${-r * 0.35} ${-r * 0.4})`} />
  </g>
);

/** Side view steamed bun (bao) */
export const Bao: React.FC<{x: number; y: number; s?: number; cooked?: number; squash?: number}> = ({x, y, s = 1, cooked = 1, squash = 0}) => (
  <g transform={`translate(${x},${y}) scale(${s * (1 + squash * 0.12)},${s * (1 - squash * 0.15)})`}>
    <ellipse cy={28} rx={56} ry={12} fill="rgba(80,60,30,0.25)" />
    <path d="M-58,24 C-62,-20 -30,-48 0,-50 C30,-48 62,-20 58,24 Q0,36 -58,24 Z" fill={cooked > 0.5 ? 'url(#fBao)' : 'url(#fBaoRaw)'} />
    {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
      <path key={i} d={`M${i * 4},-46 Q${i * 13},-24 ${i * 17},${-6 + Math.abs(i) * 3}`} stroke="rgba(160,140,110,0.4)" strokeWidth={2} fill="none" />
    ))}
    <circle cy={-46} r={6} fill="rgba(180,160,130,0.45)" />
    <ellipse cx={-22} cy={-24} rx={14} ry={8} fill={`rgba(255,255,255,${0.35 + 0.5 * cooked})`} transform="rotate(-35 -22 -24)" />
  </g>
);

/** Top view steamed bun (bao) seen from above: dome shading + spiral pleats gathered at the top knot */
export const BaoTop: React.FC<{x: number; y: number; r?: number; cooked?: number; seed?: number}> = ({x, y, r = 58, cooked = 0, seed = 1}) => (
  <g transform={`translate(${x},${y}) rotate(${seed * 47})`}>
    <ellipse cx={10} cy={16} rx={r * 1.04} ry={r * 1.0} fill="rgba(70,50,25,0.5)" filter="url(#fSoft)" />
    <path d={blobPath(r, seed, 0.035)} fill={cooked > 0.5 ? 'url(#fBaoDome)' : 'url(#fBaoDomeRaw)'} />
    {Array.from({length: 14}).map((_, i) => {
      const a = (i / 14) * Math.PI * 2;
      const p = (k: number, tw: number) => `${(Math.cos(a + tw) * r * k).toFixed(1)},${(Math.sin(a + tw) * r * k).toFixed(1)}`;
      return <path key={i} d={`M${p(0.1, 0)} Q${p(0.3, 0.35)} ${p(0.5, 0.5)}`} stroke="rgba(150,120,80,0.5)" strokeWidth={2.4} fill="none" strokeLinecap="round" />;
    })}
    <circle r={r * 0.13} fill="url(#fBaoKnot)" />
    <ellipse cx={-r * 0.38} cy={-r * 0.36} rx={r * 0.26} ry={r * 0.12} fill={`rgba(255,255,255,${0.25 + 0.55 * cooked})`} transform={`rotate(-40 ${-r * 0.38} ${-r * 0.36})`} />
  </g>
);

export const Corn: React.FC<{x: number; y: number; s?: number; rot?: number}> = ({x, y, s = 1, rot = 0}) => (
  <g transform={`translate(${x},${y}) rotate(${rot}) scale(${s})`}>
    <ellipse cy={22} rx={40} ry={9} fill="rgba(80,50,10,0.25)" />
    <rect x={-38} y={-26} width={76} height={50} rx={22} fill="url(#fCorn)" />
    {Array.from({length: 4}).map((_, r) =>
      Array.from({length: 7}).map((__, c) => <ellipse key={`${r}${c}`} cx={-30 + c * 10} cy={-18 + r * 12} rx={5.2} ry={5.6} fill="url(#fKernel)" />)
    )}
    <ellipse cx={-10} cy={-16} rx={20} ry={5} fill="rgba(255,255,255,0.35)" />
  </g>
);

export const Broccoli: React.FC<{x: number; y: number; s?: number; rot?: number; fresh?: number}> = ({x, y, s = 1, rot = 0, fresh = 1}) => (
  <g transform={`translate(${x},${y}) rotate(${rot}) scale(${s})`}>
    <path d="M-8,0 L-12,34 Q0,40 12,34 L8,0 Z" fill="#9cc47a" />
    {[
      [-18, -8, 17],
      [0, -18, 20],
      [18, -6, 16],
      [-8, 4, 15],
      [10, 6, 14],
    ].map(([cx, cy, r], i) => (
      <g key={i}>
        <circle cx={cx} cy={cy} r={r} fill="url(#fBroc)" />
        {[0, 1, 2, 3].map((k) => (
          <circle key={k} cx={cx + Math.cos(k * 1.9 + i) * r * 0.45} cy={cy + Math.sin(k * 1.9 + i) * r * 0.45} r={r * 0.28} fill={mixColor('#3d6e2a', '#5a9c3a', fresh)} opacity={0.8} />
        ))}
      </g>
    ))}
    <circle cx={-6} cy={-24} r={6} fill="rgba(255,255,255,0.25)" />
  </g>
);

export const Lettuce: React.FC<{x: number; y: number; s?: number; rot?: number}> = ({x, y, s = 1, rot = 0}) => (
  <g transform={`translate(${x},${y}) rotate(${rot}) scale(${s})`}>
    <path d="M0,40 C-50,20 -70,-30 -40,-70 C-30,-55 -20,-80 0,-85 C15,-70 30,-80 40,-62 C70,-30 50,20 0,40 Z" fill="#8cc25a" />
    <path d="M0,40 C-30,10 -40,-30 -25,-60 C-10,-40 10,-40 25,-58 C40,-25 30,10 0,40 Z" fill="#a9d873" />
    <path d="M0,38 L0,-70" stroke="#e6f3c9" strokeWidth={5} />
    {[-50, -25, 0].map((y, i) => (
      <path key={i} d={`M0,${y} Q-18,${y - 10} -30,${y - 26} M0,${y} Q18,${y - 10} 30,${y - 26}`} stroke="#d4ebb0" strokeWidth={2} fill="none" />
    ))}
  </g>
);

/** noodle mound seen from the side (rises above rim). */
export const NoodleMound: React.FC<{w?: number; h?: number; y?: number; f?: number; seed?: number}> = ({w = 200, h = 80, y = 0, f = 0, seed = 2}) => {
  const strands = Array.from({length: 60}).map((_, i) => {
    const r = random(`nm${seed}${i}`);
    const yy = y - h * (0.15 + 0.85 * random(`nmy${seed}${i}`)) * 0.9;
    const span = w * Math.sqrt(Math.max(0.05, 1 - Math.pow((y - yy) / h, 2)));
    let d = `M${-span},${yy}`;
    for (let k = -span; k <= span; k += 10) d += ` L${k.toFixed(1)},${(yy + Math.sin(k * 0.09 + r * 9 + f * 0.05) * 5 + Math.sin(k * 0.21 + r * 4) * 2.5).toFixed(1)}`;
    return <path key={i} d={d} stroke={i % 4 === 0 ? '#d99a3e' : i % 4 === 1 ? '#fbe3a6' : '#f0c06a'} strokeWidth={4.5} fill="none" strokeLinecap="round" />;
  });
  return (
    <g>
      <ellipse cy={y - h * 0.4} rx={w} ry={h * 0.75} fill="#c98a3a" />
      {strands}
      <ellipse cx={-w * 0.3} cy={y - h * 0.75} rx={w * 0.35} ry={h * 0.12} fill="rgba(255,255,255,0.25)" />
    </g>
  );
};

/** Top-view fried egg. drop: 0..1 fall, spread 0..1, cook 0..1 */
export const EggTop: React.FC<{spread: number; cook: number; seed?: number; yolkShift?: number}> = ({spread, cook, seed = 4}) => {
  const r = 40 + 150 * spread;
  const white = blobPath(r, seed, 0.09);
  return (
    <g>
      {/* browned lacy edge */}
      <path d={blobPath(r * 1.02, seed, 0.1)} fill="none" stroke={`rgba(196,128,52,${0.85 * Math.max(0, cook - 0.25)})`} strokeWidth={14} filter="url(#fLace)" />
      <path d={white} fill={`rgba(250,247,232,${0.32 + 0.66 * cook})`} />
      <path d={white} fill="none" stroke={`rgba(255,255,255,${0.5 * (1 - cook)})`} strokeWidth={3} />
      {/* raw translucent albumen sheen */}
      <path d={blobPath(r * 0.6, seed + 2, 0.12)} fill={`rgba(255,255,255,${0.12 + 0.3 * cook})`} />
      {/* small bubbles setting in the white */}
      {Array.from({length: 10}).map((_, i) => {
        const a = random(`eb${i}`) * Math.PI * 2;
        const d = (0.45 + 0.4 * random(`ebd${i}`)) * r;
        return <circle key={i} cx={Math.cos(a) * d} cy={Math.sin(a) * d} r={3 + random(`ebr${i}`) * 5} fill="none" stroke={`rgba(220,210,190,${0.7 * cook})`} strokeWidth={1.5} />;
      })}
      {/* yolk */}
      <g transform={`translate(12,-8)`}>
        <ellipse cx={4} cy={6} rx={52} ry={50} fill="rgba(160,110,40,0.25)" filter="url(#fSoft)" />
        <circle r={50} fill="url(#fYolk)" />
        <ellipse cx={-16} cy={-18} rx={16} ry={9} fill="rgba(255,255,255,0.7)" transform="rotate(-35 -16 -18)" />
        <circle r={50} fill="none" stroke={`rgba(255,240,200,${0.4 * cook})`} strokeWidth={3} />
      </g>
    </g>
  );
};

export const CarrotCoin: React.FC<{s?: number}> = ({s = 1}) => (
  <g transform={`scale(${s})`}>
    <ellipse cx={3} cy={5} rx={26} ry={24} fill="rgba(40,20,5,0.35)" />
    <circle r={25} fill="url(#fCarrot)" />
    <circle r={13} fill="none" stroke="rgba(255,210,150,0.7)" strokeWidth={3} />
    <ellipse cx={-8} cy={-9} rx={8} ry={4} fill="rgba(255,255,255,0.55)" />
  </g>
);
export const PepperStrip: React.FC<{s?: number; color?: string}> = ({s = 1, color = '#d8342a'}) => (
  <g transform={`scale(${s})`}>
    <path d="M-38,4 Q0,-22 38,4" stroke="rgba(40,10,5,0.35)" strokeWidth={20} fill="none" strokeLinecap="round" transform="translate(3,5)" />
    <path d="M-38,4 Q0,-22 38,4" stroke={color} strokeWidth={18} fill="none" strokeLinecap="round" />
    <path d="M-30,-2 Q0,-20 30,-2" stroke="rgba(255,255,255,0.45)" strokeWidth={4} fill="none" strokeLinecap="round" />
  </g>
);
export const SnapPea: React.FC<{s?: number}> = ({s = 1}) => (
  <g transform={`scale(${s})`}>
    <path d="M-40,2 Q0,-18 40,2 Q0,16 -40,2 Z" fill="rgba(20,40,10,0.35)" transform="translate(3,5)" />
    <path d="M-40,2 Q0,-18 40,2 Q0,16 -40,2 Z" fill="#5fa83c" />
    <path d="M-30,-2 Q0,-12 30,-2" stroke="rgba(230,255,200,0.6)" strokeWidth={3} fill="none" />
  </g>
);
