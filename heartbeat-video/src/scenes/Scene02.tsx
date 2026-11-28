// SCENE 02 — Inside the Heart (frames 180–419)
// Animated cutaway mask → atria highlighted (8–10 s) → ventricles (10–12 s) → labelled hold (12–14 s).
import React from 'react';
import type {OverlayProps, TimedLabel} from './types';

export const labels02: TimedLabel[] = [
  {id: 'ra', text: 'Right atrium', sub: 'receives blood from the body', anchor: {x: 285, y: 432}, dx: -220, dy: -70, align: 'right', in: 240, out: 419},
  {id: 'la', text: 'Left atrium', sub: 'receives blood from the lungs', anchor: {x: 716, y: 396}, dx: 240, dy: -80, in: 244, out: 419},
  {id: 'rv', text: 'Right ventricle', sub: 'pumps blood to the lungs', anchor: {x: 400, y: 720}, dx: -330, dy: 40, align: 'right', in: 300, out: 419},
  {id: 'lv', text: 'Left ventricle', sub: 'pumps blood to the body', anchor: {x: 710, y: 690}, dx: 270, dy: 10, in: 304, out: 419},
  {id: 'lvw', text: 'Thick left-ventricular wall', anchor: {x: 846, y: 760}, dx: 140, dy: 92, in: 360, out: 419},
  {id: 'sep', text: 'Septum', sub: 'divides right and left', anchor: {x: 585, y: 770}, dx: -300, dy: 96, align: 'right', in: 362, out: 419},
];

export const Scene02Overlay: React.FC<OverlayProps> = () => null;
