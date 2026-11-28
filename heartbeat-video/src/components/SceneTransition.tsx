import React from 'react';
import {C} from '../theme';

/**
 * SceneTransition helpers. The film uses ONE continuous world and camera, so most
 * transitions are motivated camera moves; these utilities handle the remaining
 * dissolves, the cutaway reveal mask and the cinematic frame treatment.
 */

/** Cutaway reveal: an expanding soft-edged section through the anterior wall. */
export const CutawayMask: React.FC<{id: string; cx: number; cy: number; r: number}> = ({id, cx, cy, r}) => (
  <mask id={id} maskUnits="userSpaceOnUse" x={-3000} y={-3000} width={8000} height={8000}>
    <rect x={-3000} y={-3000} width={8000} height={8000} fill="#fff" />
    <radialGradient id={`${id}-g`} cx={cx} cy={cy} r={Math.max(1, r)} gradientUnits="userSpaceOnUse">
      <stop offset="0" stopColor="#000" stopOpacity="1" />
      <stop offset="0.9" stopColor="#000" stopOpacity="1" />
      <stop offset="1" stopColor="#000" stopOpacity="0" />
    </radialGradient>
    <circle cx={cx} cy={cy} r={Math.max(1, r)} fill={`url(#${id}-g)`} />
  </mask>
);

export const CutEdge: React.FC<{cx: number; cy: number; r: number; opacity: number; clipId: string}> = ({cx, cy, r, opacity, clipId}) =>
  opacity > 0.001 && r > 2 ? (
    <g clipPath={`url(#${clipId})`} opacity={opacity}>
      <circle cx={cx} cy={cy} r={r * 0.95} fill="none" stroke={C.rim} strokeWidth={3} opacity={0.8} />
      <circle cx={cx} cy={cy} r={r * 0.95} fill="none" stroke={C.rim} strokeWidth={16} opacity={0.15} />
    </g>
  ) : null;

/** Cinematic frame treatment: vignette + subtle depth haze (static, deterministic). */
export const FrameTreatment: React.FC = () => (
  <svg width={1920} height={1080} style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
    <defs>
      <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75">
        <stop offset="0.55" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.55" />
      </radialGradient>
    </defs>
    <rect width={1920} height={1080} fill="url(#vig)" />
  </svg>
);

/** Fade to/from black for opening and close. */
export const Fade: React.FC<{opacity: number}> = ({opacity}) =>
  opacity > 0.001 ? <div style={{position: 'absolute', inset: 0, background: '#000', opacity}} /> : null;
