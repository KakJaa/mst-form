import React from 'react';

/**
 * High-angle close-up of the same cooker's opening: cream ribbed rim, black rim,
 * black non-stick interior with the grey centre plate seen in ref 01 (egg inset).
 * Children are drawn in a top-down space (0,0 = pot centre, radius ~FLOOR) that
 * is vertically squashed by RATIO for perspective.
 */
export const RATIO = 0.8;
export const FLOOR = 330;
export const PotMacro: React.FC<{
  children?: React.ReactNode;
  over?: React.ReactNode;
  variant?: 'pot' | 'steamer';
  sheen?: number;
}> = ({children, over, variant = 'pot', sheen = 0}) => {
  const outer = 470;
  const rim = 410;
  const inner = 392;
  const steam = variant === 'steamer';
  return (
    <g>
      <defs>
        <radialGradient id="pmFloor" cx="0.45" cy="0.42" r="0.6">
          <stop offset="0" stopColor={steam ? '#efe6d4' : '#2b2a29'} />
          <stop offset="0.7" stopColor={steam ? '#e3d6bd' : '#191817'} />
          <stop offset="1" stopColor={steam ? '#cbbd9f' : '#0b0a0a'} />
        </radialGradient>
        <radialGradient id="pmPlate" cx="0.45" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#5d5c5a" />
          <stop offset="1" stopColor="#3b3a39" />
        </radialGradient>
        <linearGradient id="pmRim" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="#ece2ce" />
          <stop offset="1" stopColor="#cfc0a2" />
        </linearGradient>
        <linearGradient id="pmWall" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={steam ? '#d4c6aa' : '#0c0b0b'} />
          <stop offset="1" stopColor={steam ? '#f1e8d6' : '#2e2c2a'} />
        </linearGradient>
        <filter id="pmGrain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" />
          <feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.25 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <clipPath id="pmClip">
          <ellipse rx={inner} ry={inner * RATIO} />
        </clipPath>
        <linearGradient id="pmSheen" x1="0" x2="1">
          <stop offset="0" stopColor="rgba(255,255,255,0)" />
          <stop offset="0.5" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="1" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>
      <ellipse cx={10} cy={30} rx={outer + 30} ry={(outer + 30) * RATIO} fill="rgba(60,45,25,0.3)" />
      {/* cream handle arm (same cooker), exits to the right */}
      <path d={`M${outer - 30},-40 L${outer + 140},-46 Q${outer + 175},-46 ${outer + 175},-10 L${outer + 175},10 Q${outer + 175},42 ${outer + 140},42 L${outer - 30},36 Z`} fill="url(#pmRim)" />
      <path d={`M${outer - 30},-40 L${outer + 140},-46 Q${outer + 175},-46 ${outer + 175},-10`} stroke="rgba(255,255,255,0.8)" strokeWidth={3} fill="none" />
      <ellipse rx={outer} ry={outer * RATIO} fill="url(#pmRim)" />
      {/* rib ticks on outer rim (vertical ribs seen from above) */}
      {Array.from({length: 120}).map((_, i) => {
        const a = (i / 120) * Math.PI * 2;
        const vis = Math.sin(a);
        if (vis < 0.15) return null;
        return (
          <line key={i} x1={Math.cos(a) * outer} y1={Math.sin(a) * outer * RATIO} x2={Math.cos(a) * (outer + 2)} y2={Math.sin(a) * outer * RATIO + 26 * vis} stroke="rgba(150,128,96,0.35)" strokeWidth={2} />
        );
      })}
      <ellipse rx={rim + 10} ry={(rim + 10) * RATIO} fill="#141312" />
      <ellipse rx={rim} ry={rim * RATIO} fill="url(#pmWall)" />
      <g clipPath="url(#pmClip)">
        <ellipse cy={22} rx={inner - 10} ry={(inner - 10) * RATIO} fill="url(#pmFloor)" />
        {!steam && <ellipse cy={22} rx={190} ry={190 * RATIO} fill="url(#pmPlate)" />}
        {!steam && <ellipse cy={22} rx={190} ry={190 * RATIO} fill="#888" filter="url(#pmGrain)" opacity={0.6} />}
        {steam &&
          Array.from({length: 7}).map((_, i) => (
            <ellipse key={i} cx={(i - 3) * 80} cy={22} rx={10} ry={10 * RATIO} fill="rgba(150,130,100,0.35)" />
          ))}
        <g transform={`translate(0,22) scale(1,${RATIO})`}>{children}</g>
        <ellipse cx={-120} cy={-170} rx={220} ry={40} fill="rgba(255,255,255,0.07)" transform="rotate(-18 -120 -170)" />
        {sheen > 0 && <rect x={-600 + sheen * 1200} y={-500} width={160} height={1000} fill="url(#pmSheen)" transform="skewX(-20)" />}
      </g>
      <ellipse rx={rim + 6} ry={(rim + 6) * RATIO} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={3} />
      <ellipse rx={outer - 4} ry={(outer - 4) * RATIO} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth={3} />
      {over}
    </g>
  );
};
