import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, interpolate, useCurrentFrame, Easing} from 'remotion';
import * as THREE from 'three';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import {applyCamera} from '../scene/camera';
import {COLORS, HEIGHT, SAMPLE_FROM, WIDTH} from '../timeline';
import {CAPTIONS} from '../audio/cues';

export const FONT = "'Manrope', system-ui, sans-serif";
// V2: lighter, blurred backing (less visual weight over the machine), still >= 4.5:1 for white text
// even over a white background (effective backing luminance stays below ~0.16).
const PANEL = 'rgba(9, 22, 16, 0.64)';
const BLUR = 'blur(10px) saturate(1.1)';
const SHADOW = '0 2px 10px rgba(0,0,0,0.45)';
const MARGIN_X = 96; // 5% of 1920
const MARGIN_Y = 54; // 5% of 1080

export const useFonts = () => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all([document.fonts.load(`800 80px Manrope`), document.fonts.load(`700 74px Manrope`)])
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
};

const wipe = (frame: number, start: number, end: number) => {
  const inn = interpolate(frame, [start, start + 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const out = interpolate(frame, [end - 12, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic)});
  return Math.min(inn, out);
};

const Title: React.FC<{num: string; lines: readonly [string, string]; start: number; end: number}> = ({num, lines, start, end}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const p = wipe(frame, start, end);
  return (
    <div
      style={{
        position: 'absolute', left: MARGIN_X, top: MARGIN_Y, display: 'flex', alignItems: 'flex-start', gap: 20,
        padding: '16px 30px 20px 18px', background: PANEL, backdropFilter: BLUR, borderRadius: 26,
        clipPath: `inset(0 ${(1 - p) * 100}% 0 0 round 26px)`, transform: `translateX(${(1 - p) * -40}px)`,
      }}
    >
      <div style={{width: 80, height: 80, borderRadius: 40, background: COLORS.leaf, color: COLORS.ink, fontFamily: FONT, fontWeight: 800, fontSize: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 8}}>
        {num}
      </div>
      <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 80, lineHeight: 1.06, color: '#ffffff', letterSpacing: -1, textShadow: SHADOW}}>
        <div>{lines[0]}</div>
        <div style={{display: 'inline-block', background: COLORS.leaf, color: COLORS.ink, borderRadius: 16, padding: '0 16px', marginTop: 4, textShadow: 'none'}}>{lines[1]}</div>
      </div>
    </div>
  );
};

// One short phrase per caption, always one line at 74 px.
const Caption: React.FC<{text: string; start: number; end: number}> = ({text, start, end}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const inn = interpolate(frame, [start, start + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const out = interpolate(frame, [end - 8, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const o = Math.min(inn, out);
  return (
    <div style={{position: 'absolute', left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_Y, display: 'flex', justifyContent: 'center', opacity: o, transform: `translateY(${(1 - inn) * 12}px)`}}>
      <div style={{background: PANEL, backdropFilter: BLUR, borderRadius: 22, padding: '10px 36px 14px', maxWidth: WIDTH - 2 * MARGIN_X, fontFamily: FONT, fontWeight: 700, fontSize: 74, lineHeight: 1.16, color: '#ffffff', textAlign: 'center', whiteSpace: 'nowrap', textShadow: SHADOW}}>
        {text}
      </div>
    </div>
  );
};

const projCam = new THREE.PerspectiveCamera();
export const projectAnchor = (frame: number, anchor: [number, number, number]) => {
  applyCamera(projCam, frame, WIDTH / HEIGHT);
  const v = new THREE.Vector3(...anchor).project(projCam);
  return {x: ((v.x + 1) / 2) * WIDTH, y: ((1 - v.y) / 2) * HEIGHT};
};

const Label: React.FC<{text: string; anchor: [number, number, number]; box: {x: number; y: number}; start: number; end: number}> = ({text, anchor, box, start, end}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const {x: ax, y: ay} = projectAnchor(frame, anchor);
  const o = interpolate(frame, [start, start + 12, end - 10, end], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const draw = interpolate(frame, [start + 4, start + 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const hw = (text.length * 38 + 64) / 2;
  const hh = 50;
  const dx = ax - box.x;
  const dy = ay - box.y;
  const k = Math.min(Math.abs(dx) > 1e-3 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-3 ? hh / Math.abs(dy) : Infinity, 1);
  const bx = box.x + dx * k;
  const by = box.y + dy * k;
  const ex = bx + (ax - bx) * draw;
  const ey = by + (ay - by) * draw;
  return (
    <>
      <svg width={WIDTH} height={HEIGHT} style={{position: 'absolute', inset: 0, opacity: o}}>
        <line x1={bx} y1={by} x2={ex} y2={ey} stroke="#0b1a12" strokeWidth={9} strokeLinecap="round" opacity={0.5} />
        <line x1={bx} y1={by} x2={ex} y2={ey} stroke={COLORS.leaf} strokeWidth={4.5} strokeLinecap="round" />
        <circle cx={ex} cy={ey} r={12 * draw} fill={COLORS.leaf} stroke="#0b1a12" strokeWidth={4} />
      </svg>
      <div style={{position: 'absolute', left: box.x, top: box.y, transform: 'translate(-50%, -50%)', opacity: o, background: PANEL, backdropFilter: BLUR, border: `3px solid ${COLORS.leaf}`, borderRadius: 999, padding: '4px 30px 8px', fontFamily: FONT, fontWeight: 800, fontSize: 70, color: '#ffffff', whiteSpace: 'nowrap', textShadow: SHADOW}}>
        {text}
      </div>
    </>
  );
};

const PreviewTag: React.FC = () => {
  const frame = useCurrentFrame();
  const s = (frame + SAMPLE_FROM) / 30;
  const tc = `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  return (
    <div style={{position: 'absolute', right: MARGIN_X, top: MARGIN_Y, background: 'rgba(160, 24, 24, 0.85)', color: '#fff', fontFamily: FONT, fontWeight: 700, fontSize: 26, padding: '8px 18px', borderRadius: 12, letterSpacing: 1}}>
      SILENT PREVIEW · V2 · SAMPLE 05–06 · {tc}
    </div>
  );
};

// Label anchors are world-space points on the actual objects; boxes are fixed in screen space.
export const LABELS = [
  {text: 'Moving mesh', anchor: [-2.2, 0.0, 1.5] as [number, number, number], box: {x: 1400, y: 560}, start: 58, end: 116},
  {text: 'Fibres settle into a mat', anchor: [-0.55, 0.03, 0.55] as [number, number, number], box: {x: 1250, y: 260}, start: 132, end: 196},
  {text: 'Felt carries water away', anchor: [7.4, -0.03, 1.55] as [number, number, number], box: {x: 1320, y: 270}, start: 262, end: 336},
  {text: 'Roller nip', anchor: [9.0, 0.02, 1.0] as [number, number, number], box: {x: 1480, y: 300}, start: 350, end: 430},
];

export const FormingPressingOverlay: React.FC<{showPreviewTag?: boolean}> = ({showPreviewTag = true}) => {
  useFonts();
  return (
    <AbsoluteFill>
      <Title num="5" lines={['Forming', 'the sheet']} start={0} end={240} />
      <Title num="6" lines={['Pressing', 'out water']} start={240} end={450} />
      {CAPTIONS.map((c) => (
        <Caption key={c.from} text={c.caption} start={c.from} end={c.to} />
      ))}
      {LABELS.map((l) => (
        <Label key={l.text} {...l} />
      ))}
      {showPreviewTag && <PreviewTag />}
    </AbsoluteFill>
  );
};
