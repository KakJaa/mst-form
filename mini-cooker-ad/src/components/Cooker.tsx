import React from 'react';
import {deg} from '../lib/anim';

/**
 * Reference-guided 2.5D reconstruction of the selected cream mini cooker
 * (refs 01 + 03): cream vertically-ribbed body, black non-stick inner pot rim,
 * wood-pattern side handle with cream upper arm, front rotary knob
 * (OFF / small / large heat), indicator light, ribbed lid with glass centre and
 * chrome crown handle, cream upper steamer with side ears.
 * Brand badge is left blank: the brand shown in the seller photos could not be verified.
 *
 * Local coordinates: origin = body centre, units ~px at scale 1. Body width = 2R.
 */
export const R = 260;
export const K = 0.24; // ellipse ratio (camera elevation)
export const TOP = -150;
export const BOT = 258;
const RY = R * K;
const STEAMER_H = 104;
const LID_H = 50;
export const SEAT = 58; // how deep the steamer sits inside the pot when stacked

export type CookerProps = {
  id?: string;
  yaw?: number; // degrees, + rotates handle away from camera
  knob?: number; // 0 OFF, 1 small, 2 large (continuous)
  lid?: boolean;
  lidLift?: number;
  lidTilt?: number;
  lidX?: number;
  steamer?: boolean;
  steamerLift?: number;
  steamerTilt?: number;
  potContent?: React.ReactNode; // drawn inside open pot (clipped at front rim)
  steamerContent?: React.ReactNode;
  overPot?: React.ReactNode; // drawn above pot (steam etc.)
  overSteamer?: React.ReactNode;
  sheen?: number; // 0..1 specular sweep position, <0 = off
  shadow?: number;
  glow?: number; // indicator override
  lidSeatY?: number; // absolute lid seat (local y) override
  hideBody?: boolean;
};

const ribs = (yaw: number, y1: (c: number) => number, y2: (c: number) => number, rad: number, n = 72, light = 1) => {
  const out: React.ReactNode[] = [];
  const step = 360 / n;
  const off = ((yaw % step) + step) % step;
  for (let i = -n / 2; i <= n / 2; i++) {
    const a = i * step + off;
    if (a <= -88 || a >= 88) continue;
    const c = Math.cos(deg(a));
    const x = rad * Math.sin(deg(a));
    const lit = Math.max(0, Math.cos(deg(a + 38)));
    out.push(
      <g key={i}>
        <line x1={x} x2={x} y1={y1(c)} y2={y2(c)} stroke={`rgba(128,104,72,${(0.07 + 0.2 * c) * light})`} strokeWidth={0.5 + 2.4 * c} />
        <line x1={x + 3.2 * c} x2={x + 3.2 * c} y1={y1(c) + 2} y2={y2(c) - 2} stroke={`rgba(255,255,255,${(0.12 + 0.55 * lit) * light})`} strokeWidth={0.4 + 1.6 * c} />
      </g>
    );
  }
  return out;
};

const ellipseArcFront = (rx: number, ry: number, y: number) => `M${-rx},${y} A${rx},${ry} 0 0 0 ${rx},${y}`;

export const Cooker: React.FC<CookerProps> = ({
  id = 'ck',
  yaw = -14,
  knob = 0,
  lid = true,
  lidLift = 0,
  lidTilt = 0,
  lidX = 0,
  steamer = true,
  steamerLift = 0,
  steamerTilt = 0,
  potContent,
  steamerContent,
  overPot,
  overSteamer,
  sheen = -1,
  shadow = 1,
  glow,
  lidSeatY,
  hideBody = false,
}) => {
  const P = (s: string) => `${id}-${s}`;
  const u = (s: string) => `url(#${P(s)})`;
  const handleFront = yaw <= 6;
  const hc = Math.cos(deg(90 + yaw)); // visibility of handle side
  const handleScale = Math.max(0.42, Math.cos(deg(yaw)));
  const featureX = (phi: number) => R * Math.sin(deg(phi + yaw));
  const featureS = (phi: number) => Math.max(0.05, Math.cos(deg(phi + yaw)));
  const showPot = steamer || !lid || lidLift >= 1;
  const knobAng = knob <= 1 ? -58 + knob * 58 : (knob - 1) * 52;
  const ind = glow ?? Math.min(1, knob * 2);

  // ---------- handle ----------
  const handle = (
    <g transform={`translate(${R * Math.cos(deg(yaw)) - 8},0) scale(${handleScale},1)`} opacity={hc < -0.6 ? 0 : 1}>
      <path d="M-6,-97 L75,-97 A64,64 0 0 1 139,-33 L139,40 L75,40 L75,-33 L-6,-33 Z" fill={u('handleCream')} />
      <path d="M-6,-93 L75,-93 A60,60 0 0 1 135,-33 L135,38" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={4} />
      <path d="M-6,-35 L73,-35 L73,40" fill="none" stroke="rgba(120,95,60,0.3)" strokeWidth={3} />
      <rect x={75} y={-33} width={64} height={73} fill={u('tubeX')} />
      <path d="M75,40 L139,40 L144,224 Q144,254 114,254 L104,254 Q72,254 71,224 Z" fill={u('wood')} />
      <path d="M75,40 L139,40 L144,224 Q144,254 114,254 L104,254 Q72,254 71,224 Z" fill={u('handleShade')} />
      <g clipPath={u('woodClip')} opacity={0.75}>
        {Array.from({length: 13}).map((_, i) => {
          const x0 = 74 + i * 5.6;
          let d = `M${x0},40`;
          for (let y = 40; y <= 256; y += 12) d += ` L${(x0 + Math.sin(y * 0.045 + i * 1.7) * (2 + (i % 4)) + Math.sin(y * 0.11 + i) * 1.2).toFixed(1)},${y}`;
          return <path key={i} d={d} stroke={i % 3 === 0 ? 'rgba(90,52,24,0.55)' : 'rgba(120,74,38,0.35)'} strokeWidth={i % 3 === 0 ? 1.6 : 1} fill="none" />;
        })}
        <ellipse cx={108} cy={150} rx={10} ry={26} fill="none" stroke="rgba(90,52,24,0.45)" strokeWidth={1.4} />
        <ellipse cx={108} cy={150} rx={4} ry={13} fill="none" stroke="rgba(90,52,24,0.4)" strokeWidth={1} />
      </g>
      <line x1={75} x2={139} y1={40} y2={40} stroke="rgba(80,60,40,0.35)" strokeWidth={2} />
    </g>
  );

  // ---------- body ----------
  const bodyPath = `M${-R},${TOP} L${-R},${BOT - 34} C${-R},${BOT - 8} ${-R + 16},${BOT + 6} ${-R + 44},${BOT + 8} A${R - 44},${(R - 44) * K} 0 0 0 ${R - 44},${BOT + 8} C${R - 16},${BOT + 6} ${R},${BOT - 8} ${R},${BOT - 34} L${R},${TOP} A${R},${RY} 0 0 1 ${-R},${TOP} Z`;
  const kx = featureX(0);
  const ks = featureS(0);
  const knobY = 172;

  const body = (
    <g>
      {/* base foot */}
      <path d={`M${-R + 40},${BOT} L${-R + 40},${BOT + 14} A${R - 40},${(R - 40) * K} 0 0 0 ${R - 40},${BOT + 14} L${R - 40},${BOT} Z`} fill="#cdbfa3" />
      <path d={`M${-R + 40},${BOT + 14} A${R - 40},${(R - 40) * K} 0 0 0 ${R - 40},${BOT + 14}`} stroke="rgba(90,70,45,0.35)" strokeWidth={2} fill="none" />
      <path d={bodyPath} fill={u('bodyX')} />
      <path d={bodyPath} fill={u('bodyY')} />
      <g clipPath={u('bodyClip')}>
        {ribs(yaw, (c) => TOP + RY * c + 4, (c) => BOT - 22 + (R - 30) * K * c, R, 84, 0.85)}
        {sheen >= 0 && (
          <rect x={-R + sheen * 2 * R - 160} y={TOP - 40} width={90} height={520} fill={u('sheen')} transform={`skewX(-14)`} opacity={0.9} />
        )}
      </g>
      {/* rim seam at top of body */}
      <path d={ellipseArcFront(R, RY, TOP)} stroke="#1d1b18" strokeWidth={lid && !steamer && lidLift < 1 ? 6 : 3} fill="none" opacity={0.9} />
      {/* blank badge (brand not shown) */}
      <g transform={`translate(${featureX(0)},10) scale(${featureS(0)},1)`} opacity={featureS(0) > 0.2 ? 1 : 0}>
        <ellipse rx={84} ry={27} fill={u('badge')} stroke="rgba(150,128,96,0.55)" strokeWidth={2.5} />
        <ellipse rx={78} ry={22} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth={2} />
        <ellipse cy={1.5} rx={84} ry={27} fill="none" stroke="rgba(110,90,60,0.18)" strokeWidth={1} />
      </g>
      {/* knob markings */}
      <g transform={`translate(${kx},${knobY}) scale(${ks},1)`}>
        <ellipse rx={60} ry={60} fill="rgba(120,100,70,0.08)" />
        <text x={-62} y={-44} fontSize={14} fontFamily="Arial" fontWeight={700} fill="#8f826d" textAnchor="middle" transform="rotate(-28 -62 -44)">
          OFF
        </text>
        <path d="M-26,-56 Q0,-64 26,-56" stroke="#9a8c76" strokeWidth={1.6} fill="none" />
        <path d="M0,-80 c-5,6 -6,10 -2,14 c0,-5 4,-5 4,0 c4,-4 3,-8 -2,-14 z" fill="#8f826d" />
        <g transform="translate(56,-62) rotate(40)">
          <path d="M-5,-8 c-5,6 -6,10 -2,14 c0,-5 4,-5 4,0 c4,-4 3,-8 -2,-14 z" fill="#8f826d" />
          <path d="M5,-8 c-5,6 -6,10 -2,14 c0,-5 4,-5 4,0 c4,-4 3,-8 -2,-14 z" fill="#8f826d" />
        </g>
        {/* indicator light */}
        <circle cx={-98} cy={-14} r={22} fill={u('glow')} opacity={ind} />
        <circle cx={-98} cy={-14} r={5.5} fill={ind > 0.5 ? '#ff6a3d' : '#5b4f40'} />
        <circle cx={-99.5} cy={-15.5} r={1.8} fill="rgba(255,255,255,0.7)" />
        {/* knob */}
        <ellipse cx={4} cy={8} rx={50} ry={48} fill="rgba(60,45,25,0.28)" filter={u('soft')} />
        <circle r={50} fill={u('knobRing')} />
        <circle r={44} fill={u('knob')} />
        <circle r={44} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth={1.5} />
        <circle r={32} fill="none" stroke="rgba(150,130,100,0.35)" strokeWidth={2} />
        <g transform={`rotate(${knobAng})`}>
          <rect x={-3.5} y={-41} width={7} height={22} rx={3.5} fill="#a89878" />
          <rect x={-1.5} y={-40} width={2} height={17} rx={1} fill="rgba(255,255,255,0.6)" />
        </g>
      </g>
    </g>
  );

  // ---------- open pot top ----------
  const ri = R - 16;
  const potTop = (
    <g>
      <ellipse cy={TOP} rx={R} ry={RY} fill="#efe6d4" />
      <ellipse cy={TOP} rx={R - 3} ry={RY - 1} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth={2} />
      <ellipse cy={TOP} rx={ri + 4} ry={(ri + 4) * K} fill="#151311" />
      <ellipse cy={TOP} rx={ri - 4} ry={(ri - 4) * K} fill={u('potIn')} />
      <path d={`M${-ri + 30},${TOP - 4} A${ri - 30},${(ri - 30) * K} 0 0 1 ${ri - 30},${TOP - 4}`} stroke="rgba(255,255,255,0.13)" strokeWidth={5} fill="none" />
      <g clipPath={u('potClip')}>{potContent}</g>
      <path d={ellipseArcFront(ri + 1, (ri + 1) * K, TOP)} stroke="#2a2724" strokeWidth={4} fill="none" />
      <path d={ellipseArcFront(R - 1, (R - 1) * K, TOP)} stroke="rgba(255,255,255,0.65)" strokeWidth={2.5} fill="none" />
    </g>
  );

  // ---------- steamer ----------
  const sTop = TOP - STEAMER_H + 8;
  const sR = R - 4;
  const sB = R - 22;
  const steamerPath = `M${-sR},${sTop} L${-sR + 6},${TOP - 4} C${-sR + 10},${TOP + 14} ${-sB},${TOP + 16} ${-sB + 10},${TOP + 16} A${sB - 10},${(sB - 10) * K} 0 0 0 ${sB - 10},${TOP + 16} C${sB},${TOP + 16} ${sR - 10},${TOP + 14} ${sR - 6},${TOP - 4} L${sR},${sTop} A${sR},${sR * K} 0 0 1 ${-sR},${sTop} Z`;
  const steamerG = (
    <g transform={`translate(0,${SEAT - steamerLift}) rotate(${steamerTilt})`}>
      {/* ears */}
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * (sR - 4)},${sTop + 16}) scale(${s},1)`}>
          <path d="M-8,-12 L34,-14 Q50,-12 50,2 Q50,16 34,16 L-8,18 Z" fill={u('handleCream')} />
          <path d="M0,-10 L33,-12 Q46,-10 46,0" stroke="rgba(255,255,255,0.8)" strokeWidth={2} fill="none" />
          <path d="M-8,18 L34,16 Q50,16 50,2" stroke="rgba(120,100,70,0.25)" strokeWidth={2} fill="none" />
        </g>
      ))}
      <path d={steamerPath} fill={u('steamerX')} />
      <path d={steamerPath} fill={u('bodyY')} opacity={0.6} />
      <ellipse cy={sTop} rx={sR} ry={sR * K} fill="#f3ebdc" />
      <ellipse cy={sTop} rx={sR - 12} ry={(sR - 12) * K} fill={u('steamIn')} />
      <g clipPath={u('steamerClip')}>{steamerContent}</g>
      <path d={ellipseArcFront(sR - 1, (sR - 1) * K, sTop)} stroke="rgba(255,255,255,0.9)" strokeWidth={3} fill="none" />
      <path d={ellipseArcFront(sR - 12, (sR - 12) * K, sTop)} stroke="rgba(150,130,100,0.35)" strokeWidth={2} fill="none" />
      {overSteamer}
    </g>
  );

  // ---------- lid ----------
  const seatY = lidSeatY ?? (steamer ? sTop + SEAT - steamerLift : TOP);
  const lR = R + 12;
  const lTop = seatY - LID_H;
  const gR = R - 92;
  const lidPath = `M${-lR + 2},${seatY + 2} C${-lR - 4},${lTop + 30} ${-lR + 8},${lTop + 2} ${-lR + 44},${lTop} L${lR - 44},${lTop} C${lR - 8},${lTop + 2} ${lR + 4},${lTop + 30} ${lR - 2},${seatY + 2} A${lR - 2},${(lR - 2) * K} 0 0 1 ${-lR + 2},${seatY + 2} Z`;
  const lidG = (
    <g transform={`translate(${lidX},${-lidLift}) rotate(${lidTilt} 0 ${lTop})`}>
      <path d={lidPath} fill={u('lidX')} />
      <path d={ellipseArcFront(lR - 3, (lR - 3) * K, seatY + 2)} stroke="#2a2622" strokeWidth={4} fill="none" opacity={0.85} />
      <g clipPath={u('lidClip')}>
        {ribs(yaw, (c) => lTop + (lR - 40) * K * c + 6, (c) => seatY + 2 + lR * K * c, lR, 96, 0.85)}
      </g>
      <ellipse cy={lTop} rx={lR - 40} ry={(lR - 40) * K} fill={u('lidTopF')} />
      <ellipse cy={lTop} rx={lR - 41} ry={(lR - 41) * K} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth={2} />
      <path d={`M${-lR + 10},${lTop + 26} C${-lR + 20},${lTop + 8} ${-lR + 50},${lTop + 6} ${-lR + 80},${lTop + 6}`} stroke="rgba(255,255,255,0.7)" strokeWidth={4} fill="none" />
      {/* glass */}
      <ellipse cy={lTop + 2} rx={gR + 7} ry={(gR + 7) * K} fill="#cbb98f" />
      <ellipse cy={lTop + 2} rx={gR} ry={gR * K} fill={u('glass')} />
      <ellipse cy={lTop + 2} rx={gR} ry={gR * K} fill="none" stroke="#d9c38c" strokeWidth={3} />
      <path d={`M${-gR * 0.75},${lTop - gR * K * 0.2} Q${-gR * 0.2},${lTop - gR * K * 0.95} ${gR * 0.45},${lTop - gR * K * 0.72}`} stroke="rgba(255,255,255,0.75)" strokeWidth={5} fill="none" strokeLinecap="round" />
      <path d={`M${gR * 0.2},${lTop + gR * K * 0.75} Q${gR * 0.6},${lTop + gR * K * 0.6} ${gR * 0.8},${lTop + gR * K * 0.3}`} stroke="rgba(255,255,255,0.35)" strokeWidth={3} fill="none" strokeLinecap="round" />
      {/* crown knob */}
      <g transform={`translate(0,${lTop})`}>
        <ellipse cy={3} rx={50} ry={12} fill="rgba(60,50,40,0.25)" />
        <ellipse rx={42} ry={10} fill={u('chrome')} />
        <path d="M-22,-2 L-22,-28 L22,-28 L22,-2 Z" fill={u('chrome')} />
        <path d="M-30,-26 Q-46,-52 -40,-70 Q-28,-56 -22,-48 Q-20,-72 -8,-82 Q0,-64 0,-56 Q0,-64 8,-82 Q20,-72 22,-48 Q28,-56 40,-70 Q46,-52 30,-26 Z" fill={u('chromeV')} stroke="rgba(255,255,255,0.85)" strokeWidth={1.5} strokeLinejoin="round" />
        <path d="M-22,-30 Q-26,-50 -22,-62 M0,-34 L0,-66 M22,-30 Q26,-50 22,-62" stroke="rgba(90,95,100,0.5)" strokeWidth={2} fill="none" />
        <ellipse cy={-27} rx={31} ry={8} fill={u('chrome')} />
        <path d="M-20,-8 L-20,-26" stroke="rgba(255,255,255,0.9)" strokeWidth={3} />
        <path d="M14,-6 L14,-26" stroke="rgba(40,40,45,0.4)" strokeWidth={3} />
      </g>
    </g>
  );

  return (
    <g>
      <defs>
        <linearGradient id={P('bodyX')} gradientUnits="userSpaceOnUse" x1={-R} x2={R} y1={0} y2={0}>
          <stop offset="0" stopColor="#d4c6aa" />
          <stop offset="0.12" stopColor="#ece2cd" />
          <stop offset="0.33" stopColor="#fbf6ea" />
          <stop offset="0.55" stopColor="#f2e9d7" />
          <stop offset="0.82" stopColor="#ddcfb3" />
          <stop offset="0.95" stopColor="#c8b896" />
          <stop offset="1" stopColor="#ddd0b7" />
        </linearGradient>
        <linearGradient id={P('steamerX')} gradientUnits="userSpaceOnUse" x1={-R} x2={R} y1={0} y2={0}>
          <stop offset="0" stopColor="#d8cbb0" />
          <stop offset="0.3" stopColor="#fbf7ee" />
          <stop offset="0.6" stopColor="#f1e8d6" />
          <stop offset="1" stopColor="#cdbd9e" />
        </linearGradient>
        <linearGradient id={P('lidX')} gradientUnits="userSpaceOnUse" x1={-R} x2={R} y1={0} y2={0}>
          <stop offset="0" stopColor="#d6c9ae" />
          <stop offset="0.3" stopColor="#fdf9f0" />
          <stop offset="0.6" stopColor="#f0e7d4" />
          <stop offset="1" stopColor="#cbbb9c" />
        </linearGradient>
        <linearGradient id={P('lidTopF')} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fffcf5" />
          <stop offset="1" stopColor="#e9dfca" />
        </linearGradient>
        <linearGradient id={P('bodyY')} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={TOP} y2={BOT + 10}>
          <stop offset="0" stopColor="rgba(255,255,255,0.25)" />
          <stop offset="0.5" stopColor="rgba(255,255,255,0)" />
          <stop offset="0.88" stopColor="rgba(90,70,40,0.06)" />
          <stop offset="1" stopColor="rgba(70,50,30,0.22)" />
        </linearGradient>
        <linearGradient id={P('handleCream')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fbf6ec" />
          <stop offset="0.6" stopColor="#ebe0ca" />
          <stop offset="1" stopColor="#d3c4a6" />
        </linearGradient>
        <linearGradient id={P('wood')} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#9a6436" />
          <stop offset="0.35" stopColor="#c99462" />
          <stop offset="0.6" stopColor="#b98250" />
          <stop offset="1" stopColor="#8a5a31" />
        </linearGradient>
        <linearGradient id={P('handleShade')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="rgba(40,20,0,0.25)" />
          <stop offset="0.15" stopColor="rgba(0,0,0,0)" />
          <stop offset="0.85" stopColor="rgba(0,0,0,0)" />
          <stop offset="1" stopColor="rgba(40,20,0,0.3)" />
        </linearGradient>
        <linearGradient id={P('tubeX')} x1="0" x2="1">
          <stop offset="0" stopColor="rgba(150,125,90,0.25)" />
          <stop offset="0.35" stopColor="rgba(255,255,255,0.25)" />
          <stop offset="1" stopColor="rgba(140,115,80,0.3)" />
        </linearGradient>
        <clipPath id={P('woodClip')}>
          <path d="M75,40 L139,40 L144,224 Q144,254 114,254 L104,254 Q72,254 71,224 Z" />
        </clipPath>
        <clipPath id={P('bodyClip')}>
          <path d={bodyPath} />
        </clipPath>
        <clipPath id={P('lidClip')}>
          <path d={lidPath} />
        </clipPath>
        <clipPath id={P('potClip')}>
          <path d={`M${-ri + 4},${TOP} A${ri - 4},${(ri - 4) * K} 0 0 0 ${ri - 4},${TOP} L${ri - 4},${TOP - 500} L${-ri + 4},${TOP - 500} Z`} />
        </clipPath>
        <clipPath id={P('seatClip')}>
          <path d={`M${-ri + 2},${TOP} A${ri - 2},${(ri - 2) * K} 0 0 0 ${ri - 2},${TOP} L900,${TOP} L900,${TOP - 1600} L-900,${TOP - 1600} L-900,${TOP} Z`} />
        </clipPath>
        <clipPath id={P('steamerClip')}>
          <path d={`M${-sR + 12},${sTop} A${sR - 12},${(sR - 12) * K} 0 0 0 ${sR - 12},${sTop} L${sR - 12},${sTop - 500} L${-sR + 12},${sTop - 500} Z`} />
        </clipPath>
        <linearGradient id={P('potIn')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3a3734" />
          <stop offset="0.45" stopColor="#1b1917" />
          <stop offset="1" stopColor="#0c0b0a" />
        </linearGradient>
        <linearGradient id={P('steamIn')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d9ccb2" />
          <stop offset="1" stopColor="#efe5d2" />
        </linearGradient>
        <radialGradient id={P('badge')} cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#fffdf7" />
          <stop offset="1" stopColor="#eadfca" />
        </radialGradient>
        <radialGradient id={P('knob')} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fffdf8" />
          <stop offset="0.7" stopColor="#efe5d2" />
          <stop offset="1" stopColor="#d8caae" />
        </radialGradient>
        <radialGradient id={P('knobRing')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.8" stopColor="#d9cbb0" />
          <stop offset="1" stopColor="#c5b593" />
        </radialGradient>
        <radialGradient id={P('glow')}>
          <stop offset="0" stopColor="rgba(255,110,60,0.9)" />
          <stop offset="1" stopColor="rgba(255,110,60,0)" />
        </radialGradient>
        <radialGradient id={P('glass')} cx="0.5" cy="0.6" r="0.6">
          <stop offset="0" stopColor="rgba(225,232,228,0.55)" />
          <stop offset="0.7" stopColor="rgba(190,200,195,0.6)" />
          <stop offset="1" stopColor="rgba(140,150,145,0.75)" />
        </radialGradient>
        <linearGradient id={P('chrome')} x1="0" x2="1">
          <stop offset="0" stopColor="#7d8186" />
          <stop offset="0.25" stopColor="#f4f6f8" />
          <stop offset="0.45" stopColor="#a7adb3" />
          <stop offset="0.7" stopColor="#e9ecef" />
          <stop offset="1" stopColor="#6c7075" />
        </linearGradient>
        <linearGradient id={P('chromeV')} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.4" stopColor="#b9bec4" />
          <stop offset="0.7" stopColor="#eef0f2" />
          <stop offset="1" stopColor="#80858a" />
        </linearGradient>
        <linearGradient id={P('sheen')} x1="0" x2="1">
          <stop offset="0" stopColor="rgba(255,255,255,0)" />
          <stop offset="0.5" stopColor="rgba(255,255,255,0.55)" />
          <stop offset="1" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
        <radialGradient id={P('shadow')}>
          <stop offset="0" stopColor="rgba(50,38,20,0.42)" />
          <stop offset="0.6" stopColor="rgba(50,38,20,0.16)" />
          <stop offset="1" stopColor="rgba(50,38,20,0)" />
        </radialGradient>
        <filter id={P('soft')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      {/* contact shadows */}
      <g opacity={shadow}>
        <ellipse cx={30} cy={BOT + 22} rx={R + 90} ry={58} fill={u('shadow')} />
        <ellipse cx={0} cy={BOT + 16} rx={R - 30} ry={16} fill="rgba(40,28,12,0.45)" filter={u('soft')} />
      </g>
      {!handleFront && handle}
      {body}
      {handleFront && handle}
      {showPot && potTop}
      {overPot}
      {steamer && <g clipPath={u('seatClip')}>{steamerG}</g>}
      {lid && lidG}
    </g>
  );
};
