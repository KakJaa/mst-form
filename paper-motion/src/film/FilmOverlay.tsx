import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, Easing} from 'remotion';
import * as THREE from 'three';
import {FONT, useFonts} from '../overlay/Overlay';
import {COLORS, HEIGHT, WIDTH} from '../timeline';
import {applyCameraFn, type CameraFn} from './cameraPath';

// Same type system as the approved V2 (title 80px, captions 74px, labels 70px, 5% margins,
// lighter blurred backing). Frames here are LOCAL to the scene's <Sequence>.
const PANEL = 'rgba(9, 22, 16, 0.64)';
const BLUR = 'blur(10px) saturate(1.1)';
const SHADOW = '0 2px 10px rgba(0,0,0,0.45)';
const MX = 96;
const MY = 54;

const wipe = (frame: number, start: number, end: number, inn = true, out = true) => {
  const a = inn ? interpolate(frame, [start, start + 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)}) : 1;
  const b = out ? interpolate(frame, [end - 12, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic)}) : 1;
  return Math.min(a, b);
};

export const FilmTitle: React.FC<{num: string; lines: readonly [string, string]; start: number; end: number; size?: number; hold?: boolean}> = ({num, lines, start, end, size = 80, hold = false}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const p = wipe(frame, start, end, true, !hold);
  return (
    <div style={{position: 'absolute', left: MX, top: MY, display: 'flex', alignItems: 'flex-start', gap: 20, padding: '16px 30px 20px 18px', background: PANEL, backdropFilter: BLUR, borderRadius: 26, clipPath: `inset(0 ${(1 - p) * 100}% 0 0 round 26px)`, transform: `translateX(${(1 - p) * -40}px)`}}>
      {num && (
        <div style={{width: 80, height: 80, borderRadius: 40, background: COLORS.leaf, color: COLORS.ink, fontFamily: FONT, fontWeight: 800, fontSize: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 8}}>{num}</div>
      )}
      <div style={{fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.06, color: '#fff', letterSpacing: -1, textShadow: SHADOW}}>
        <div>{lines[0]}</div>
        <div style={{display: 'inline-block', background: COLORS.leaf, color: COLORS.ink, borderRadius: 16, padding: '0 16px', marginTop: 4, textShadow: 'none'}}>{lines[1]}</div>
      </div>
    </div>
  );
};

export const FilmCaption: React.FC<{text: string; start: number; end: number; fadeOut?: boolean}> = ({text, start, end, fadeOut = true}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const inn = interpolate(frame, [start, start + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const out = fadeOut ? interpolate(frame, [end - 8, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
  return (
    <div style={{position: 'absolute', left: MX, right: MX, bottom: MY, display: 'flex', justifyContent: 'center', opacity: Math.min(inn, out), transform: `translateY(${(1 - inn) * 12}px)`}}>
      <div style={{background: PANEL, backdropFilter: BLUR, borderRadius: 22, padding: '10px 36px 14px', maxWidth: WIDTH - 2 * MX, fontFamily: FONT, fontWeight: 700, fontSize: 74, lineHeight: 1.16, color: '#fff', textAlign: 'center', whiteSpace: 'nowrap', textShadow: SHADOW}}>{text}</div>
    </div>
  );
};

const projCam = new THREE.PerspectiveCamera();
export const project = (fn: CameraFn, frame: number, p: [number, number, number]) => {
  applyCameraFn(projCam, fn, frame, WIDTH / HEIGHT);
  const v = new THREE.Vector3(...p).project(projCam);
  return {x: ((v.x + 1) / 2) * WIDTH, y: ((1 - v.y) / 2) * HEIGHT};
};

export type LabelSpec = {text: string; anchor: [number, number, number]; box: {x: number; y: number}; start: number; end: number};
export const FilmLabel: React.FC<LabelSpec & {cam: CameraFn}> = ({text, anchor, box, start, end, cam}) => {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;
  const {x: ax, y: ay} = project(cam, frame, anchor);
  const o = interpolate(frame, [start, start + 12, end - 10, end], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const draw = interpolate(frame, [start + 4, start + 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const hw = (text.length * 38 + 64) / 2;
  const dx = ax - box.x;
  const dy = ay - box.y;
  const k = Math.min(Math.abs(dx) > 1e-3 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-3 ? 50 / Math.abs(dy) : Infinity, 1);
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
      <div style={{position: 'absolute', left: box.x, top: box.y, transform: 'translate(-50%, -50%)', opacity: o, background: PANEL, backdropFilter: BLUR, border: `3px solid ${COLORS.leaf}`, borderRadius: 999, padding: '4px 30px 8px', fontFamily: FONT, fontWeight: 800, fontSize: 70, color: '#fff', whiteSpace: 'nowrap', textShadow: SHADOW}}>{text}</div>
    </>
  );
};

export type SceneText = {
  num: string; title: readonly [string, string]; frames: number;
  captions: {from: number; to: number; caption: string}[];
  labels: LabelSpec[]; holdTitle?: boolean; titleSize?: number;
};
export const FilmOverlay: React.FC<{text: SceneText; cam: CameraFn; lastScene?: boolean}> = ({text, cam, lastScene}) => {
  useFonts();
  return (
    <AbsoluteFill>
      <FilmTitle num={text.num} lines={text.title} start={0} end={text.frames} hold={text.holdTitle} size={text.titleSize} />
      {text.captions.map((c, i) => (
        <FilmCaption key={i} text={c.caption} start={c.from} end={c.to} fadeOut={!(lastScene && i === text.captions.length - 1)} />
      ))}
      {text.labels.map((l) => (
        <FilmLabel key={l.text} {...l} cam={cam} />
      ))}
    </AbsoluteFill>
  );
};
