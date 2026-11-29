import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';

/** Premium cream + sage kitchen, warm window light. Pure vector, 1080x1920. */
export const Kitchen: React.FC<{blur?: number; counterY?: number; drift?: number; warm?: number; cabinet?: boolean}> = ({blur = 6, counterY = 1180, drift = 0, warm = 1, cabinet = true}) => {
  const f = useCurrentFrame();
  const sway = Math.sin(f / 40) * 6;
  return (
    <AbsoluteFill>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{position: 'absolute'}}>
        <defs>
          <linearGradient id="kWall" x1="0" x2="0.3" y1="0" y2="1">
            <stop offset="0" stopColor="#FBF6EC" />
            <stop offset="0.6" stopColor="#F1E8D6" />
            <stop offset="1" stopColor="#E7DBC4" />
          </linearGradient>
          <linearGradient id="kTile" x1="0" x2="1" y1="0" y2="0.4">
            <stop offset="0" stopColor="#B9C7AB" />
            <stop offset="0.5" stopColor="#A6B796" />
            <stop offset="1" stopColor="#8EA07F" />
          </linearGradient>
          <linearGradient id="kCounter" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#E9E1D2" />
            <stop offset="0.25" stopColor="#F5EFE4" />
            <stop offset="1" stopColor="#E3D8C5" />
          </linearGradient>
          <linearGradient id="kCab" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#6F8566" />
            <stop offset="1" stopColor="#4F6349" />
          </linearGradient>
          <linearGradient id="kBeam" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="rgba(255,236,200,0.55)" />
            <stop offset="1" stopColor="rgba(255,236,200,0)" />
          </linearGradient>
          <radialGradient id="kVig" cx="0.5" cy="0.45" r="0.75">
            <stop offset="0.55" stopColor="rgba(0,0,0,0)" />
            <stop offset="1" stopColor="rgba(60,40,15,0.35)" />
          </radialGradient>
          <radialGradient id="kSun" cx="0.15" cy="0.12" r="0.7">
            <stop offset="0" stopColor="rgba(255,226,170,0.55)" />
            <stop offset="1" stopColor="rgba(255,226,170,0)" />
          </radialGradient>
          <filter id="kBlur" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={blur} />
          </filter>
          <filter id="kBlurBig" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={blur * 3 + 10} />
          </filter>
        </defs>
        <rect width={1080} height={1920} fill="url(#kWall)" />
        <g filter="url(#kBlur)" transform={`translate(${drift * -0.4},0)`}>
          {/* sage tiled backsplash */}
          <rect x={-60} y={counterY - 470} width={1200} height={470} fill="url(#kTile)" />
          {Array.from({length: 13}).map((_, r) =>
            Array.from({length: 16}).map((__, c) => (
              <rect key={`${r}-${c}`} x={-60 + c * 80 + (r % 2) * 40} y={counterY - 470 + r * 36} width={78} height={34} rx={3} fill="none" stroke="rgba(245,248,238,0.55)" strokeWidth={2} />
            ))
          )}
          {/* open shelf */}
          <rect x={-40} y={counterY - 640} width={560} height={22} rx={4} fill="#C79A6B" />
          <rect x={-40} y={counterY - 618} width={560} height={8} fill="rgba(80,50,20,0.25)" />
          {/* jars + bowls on shelf */}
          <rect x={60} y={counterY - 760} width={90} height={120} rx={18} fill="rgba(255,255,255,0.65)" />
          <rect x={60} y={counterY - 700} width={90} height={60} rx={10} fill="#E7C98F" opacity={0.8} />
          <rect x={170} y={counterY - 730} width={70} height={90} rx={14} fill="rgba(255,255,255,0.6)" />
          <rect x={170} y={counterY - 690} width={70} height={50} rx={10} fill="#B8C9A4" />
          <ellipse cx={330} cy={counterY - 660} rx={80} ry={24} fill="#F7F1E6" />
          <path d={`M250,${counterY - 670} Q330,${counterY - 600} 410,${counterY - 670} Z`} fill="#EFE4D0" />
          {/* plant on right */}
          <g transform={`translate(930,${counterY - 140}) rotate(${sway * 0.3})`}>
            <path d="M-50,0 L50,0 L38,110 L-38,110 Z" fill="#E9DFCC" transform="translate(0,30)" />
            {Array.from({length: 9}).map((_, i) => (
              <ellipse key={i} cx={Math.sin(i * 1.7) * 70} cy={-80 - i * 32} rx={36} ry={78} fill={i % 2 ? '#7E956F' : '#6A8260'} transform={`rotate(${-40 + i * 11} ${Math.sin(i * 1.7) * 70} ${-80 - i * 32})`} />
            ))}
          </g>
          {/* window light beams on wall */}
          <g opacity={0.9 * warm}>
            <polygon points={`-100,0 360,0 900,${counterY} 380,${counterY}`} fill="url(#kBeam)" />
            <polygon points={`420,0 560,0 1160,${counterY - 100} 980,${counterY - 60}`} fill="url(#kBeam)" opacity={0.5} />
          </g>
        </g>
        {/* leaf gobo shadows */}
        <g filter="url(#kBlurBig)" opacity={0.18} transform={`translate(${sway},0)`}>
          {Array.from({length: 7}).map((_, i) => (
            <ellipse key={i} cx={720 + i * 40} cy={150 + i * 70} rx={30} ry={90} fill="#3c4a2c" transform={`rotate(${30 + i * 17} ${720 + i * 40} ${150 + i * 70})`} />
          ))}
        </g>
        {/* counter */}
        <rect x={0} y={counterY} width={1080} height={1920 - counterY} fill="url(#kCounter)" />
        <g opacity={0.25}>
          <path d={`M-20,${counterY + 120} C200,${counterY + 80} 380,${counterY + 210} 700,${counterY + 150} S1000,${counterY + 260} 1120,${counterY + 220}`} stroke="#B9AD98" strokeWidth={2} fill="none" />
          <path d={`M-20,${counterY + 330} C260,${counterY + 300} 520,${counterY + 420} 1120,${counterY + 360}`} stroke="#C2B6A1" strokeWidth={1.5} fill="none" />
        </g>
        <rect x={0} y={counterY} width={1080} height={6} fill="rgba(255,255,255,0.8)" />
        <rect x={0} y={counterY - 4} width={1080} height={4} fill="rgba(90,70,40,0.18)" />
        {cabinet && <rect x={0} y={counterY + 520} width={1080} height={1920 - counterY - 520} fill="url(#kCab)" />}
        {cabinet && <rect x={0} y={counterY + 520} width={1080} height={10} fill="rgba(255,255,255,0.35)" />}
        <rect width={1080} height={1920} fill="url(#kSun)" />
        <rect width={1080} height={1920} fill="url(#kVig)" />
      </svg>
    </AbsoluteFill>
  );
};
