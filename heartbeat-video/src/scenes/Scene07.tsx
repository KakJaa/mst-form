// SCENE 07 — Continuous circulation (frames 1620–1799)
// Pull back (54–56 s) → body silhouette + vascular network (56–58 s) → stable hold with circulating
// particles and a subtly beating heart, final text (58–60 s).
import React from 'react';
import {FinalText} from '../components/Hud';
import type {OverlayProps, TimedLabel} from './types';

export const labels07: TimedLabel[] = [];
export const Scene07Overlay: React.FC<OverlayProps> = ({frame}) => (frame >= 1700 ? <FinalText frame={frame} /> : null);
