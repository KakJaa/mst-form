import React, {useEffect, useMemo, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, interpolate, useCurrentFrame, Easing} from 'remotion';
import * as THREE from 'three';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import {applyCamera} from '../scene/camera';
import {COLORS, HEIGHT, SAMPLE_FROM, WIDTH} from '../timeline';

export const FONT = "'Manrope', system-ui, sans-serif";
const PANEL = 'rgba(8, 20, 14, 0.80)';
const MARGIN_X = 96;
const MARGIN_Y = 54;

export const useFonts = () => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all([document.fonts.load(`800 88px Manrope`), document.fonts.load(`700 76px Manrope`)])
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

/* Stage title, top-left, stable in screen space. */
const Title: React.FC<{num: string; lines: readonly [string, string]; start: number; end: number}> = ({num, lines, start, end}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const p = wipe(frame, start, end);
  return (
    <div
      style={{
        position: 'absolute', left: MARGIN_X, top: MARGIN_Y, display: 'flex', alignItems: 'flex-start', gap: 26,
        padding: '26px 40px 30px 28px', background: PANEL, borderRadius: 30,
        clipPath: `inset(0 ${(1 - p) * 100}% 0 0 round 30px)`, transform: `translateX(${(1 - p) * -40}px)`,
      }}
    >
      <div style={{width: 92, height: 92, borderRadius: 46, background: COLORS.leaf, color: COLORS.ink, fontFamily: FONT, fontWeight: 800, fontSize: 58, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 6}}>
        {num}
      </div>
      <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 86, lineHeight: 1.08, color: '#ffffff', letterSpacing: -1}}>
        <div>{lines[0]}</div>
        <div style={{display: 'inline-block', background: COLORS.leaf, color: COLORS.ink, borderRadius: 18, padding: '0 18px', marginTop: 6}}>{lines[1]}</div>
      </div>
    </div>
  );
};

/* Narration caption, bottom-centre, max two lines. */
const Caption: React.FC<{text: string; start: number; end: number}> = ({text, start, end}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const inn = interpolate(frame, [start, start + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const out = interpolate(frame, [end - 8, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const o = Math.min(inn, out);
  return (
    <div style={{position: 'absolute', left: MARGIN_X, right: MARGIN_X, bottom: MARGIN_Y, display: 'flex', justifyContent: 'center', opacity: o, transform: `translateY(${(1 - inn) * 14}px)`}}>
      <div style={{background: PANEL, borderRadius: 24, padding: '16px 40px 20px', maxWidth: WIDTH - 2 * MARGIN_X, fontFamily: FONT, fontWeight: 700, fontSize: 70, lineHeight: 1.18, color: '#ffffff', textAlign: 'center', textWrap: 'balance' as never}}>
        {text}
      </div>
    </div>
  );
};

/* Essential label with leader line to a projected 3D anchor (camera shared with the 3D scene). */
const projCam = new THREE.PerspectiveCamera();
const Label: React.FC<{text: string; anchor: [number, number, number]; box: {x: number; y: number}; start: number; end: number}> = ({text, anchor, box, start, end}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  applyCamera(projCam, frame, WIDTH / HEIGHT);
  const v = new THREE.Vector3(...anchor).project(projCam);
  const ax = ((v.x + 1) / 2) * WIDTH;
  const ay = ((1 - v.y) / 2) * HEIGHT;
  const o = interpolate(frame, [start, start + 12, end - 10, end], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const draw = interpolate(frame, [start + 4, start + 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  // leader starts where the ray from the pill centre to the anchor leaves the pill
  const hw = (text.length * 35 + 76) / 2;
  const hh = 48;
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
        <line x1={bx} y1={by} x2={ex} y2={ey} stroke="#0b1a12" strokeWidth={9} strokeLinecap="round" opacity={0.55} />
        <line x1={bx} y1={by} x2={ex} y2={ey} stroke={COLORS.leaf} strokeWidth={4.5} strokeLinecap="round" />
        <circle cx={ex} cy={ey} r={13 * draw} fill={COLORS.leaf} stroke="#0b1a12" strokeWidth={4} />
      </svg>
      <div style={{position: 'absolute', left: box.x, top: box.y, transform: 'translate(-50%, -50%)', opacity: o, background: PANEL, border: `4px solid ${COLORS.leaf}`, borderRadius: 999, padding: '6px 34px 10px', fontFamily: FONT, fontWeight: 800, fontSize: 64, color: '#ffffff', whiteSpace: 'nowrap'}}>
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
      SILENT PREVIEW · SAMPLE 05–06 · {tc}
    </div>
  );
};

export const FormingPressingOverlay: React.FC<{showPreviewTag?: boolean}> = ({showPreviewTag = true}) => {
  useFonts();
  return (
    <AbsoluteFill>
      <Title num="5" lines={['Forming', 'the sheet']} start={0} end={240} />
      <Title num="6" lines={['Pressing', 'out water']} start={240} end={450} />
      <Caption text="Watery pulp spreads over a moving mesh." start={0} end={122} />
      <Caption text="Water drains, leaving a wet sheet." start={122} end={240} />
      <Caption text="Powerful rollers squeeze out more water and compact the sheet." start={248} end={450} />
      <Label text="Moving mesh" anchor={[-2.0, 0.0, 1.52]} box={{x: 1380, y: 560}} start={62} end={114} />
      <Label text="Fibres settle into a mat" anchor={[0.2, 0.05, 0.4]} box={{x: 1260, y: 250}} start={128} end={182} />
      <Label text="Steel press rollers" anchor={[8.3, 0.7, 1.5]} box={{x: 1480, y: 230}} start={262} end={332} />
      <Label text="Water squeezed out" anchor={[8.62, 0.12, 1.0]} box={{x: 1420, y: 320}} start={350} end={436} />
      {showPreviewTag && <PreviewTag />}
    </AbsoluteFill>
  );
};
