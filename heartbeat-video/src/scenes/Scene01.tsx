// SCENE 01 — The Incredible Human Pump (frames 0–179)
// Rim-light reveal → rhythmic localised contractions → vessel path reveal → masked title → push-in.
import React from 'react';
import {TitleCard} from '../components/Hud';
import type {OverlayProps, TimedLabel} from './types';

export const labels01: TimedLabel[] = [];

export const Scene01Overlay: React.FC<OverlayProps> = ({frame}) => (frame < 180 ? <TitleCard frame={frame} from={90} /> : null);
