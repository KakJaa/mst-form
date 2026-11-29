import React from 'react';
import {AbsoluteFill} from 'remotion';
import {FoodDefs} from '../components/Food';
import {SteamDefs} from '../components/Steam';

/** SVG stage 1080x1920 with shared defs and a camera transform. */
export const Stage: React.FC<{
  cam?: {x?: number; y?: number; s?: number; r?: number};
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({cam = {}, children, style}) => {
  const {x = 0, y = 0, s = 1, r = 0} = cam;
  return (
    <AbsoluteFill style={style}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{position: 'absolute', overflow: 'visible'}}>
        <FoodDefs />
        <SteamDefs />
        <g transform={`translate(540,960) rotate(${r}) scale(${s}) translate(${-540 + x},${-960 + y})`}>{children}</g>
      </svg>
    </AbsoluteFill>
  );
};

/** Warm grade + vignette + subtle light leak on top of everything. */
export const Grade: React.FC<{leak?: number}> = ({leak = 0}) => (
  <AbsoluteFill style={{pointerEvents: 'none'}}>
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(50,35,15,0.28) 100%)'}} />
    <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(255,214,150,0.10), rgba(255,255,255,0) 40%, rgba(80,60,30,0.08))', mixBlendMode: 'soft-light'}} />
    {leak > 0 && <AbsoluteFill style={{background: 'radial-gradient(circle at 10% 8%, rgba(255,210,140,0.7), rgba(255,210,140,0) 55%)', opacity: leak}} />}
  </AbsoluteFill>
);
