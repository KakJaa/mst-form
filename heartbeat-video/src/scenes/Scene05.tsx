// SCENE 05 — Left-heart circulation (frames 960–1259)
// Pulmonary veins → LA (32–35 s) → open mitral, LV filling (35–37 s) → mitral closes (37–38 s)
// → LV wall contracts inward, aortic valve opens (38–40 s) → ejection into aorta (40–42 s).
import type {TimedLabel} from './types';

const st = (o: number) => (o > 0.5 ? 'open' : 'closed');
export const labels05: TimedLabel[] = [
  {id: 'orb', text: 'Oxygen-rich blood', sub: 'from the lungs', anchor: {x: 960, y: 445}, dx: 120, dy: 110, color: '#E07A88', in: 974, out: 1060},
  {id: 'la5', text: 'Left atrium', anchor: {x: 716, y: 396}, dx: -270, dy: -50, align: 'right', in: 985, out: 1075},
  {id: 'mv', text: 'Mitral valve', anchor: {x: 708, y: 491}, dx: -330, dy: 10, align: 'right', in: 1045, out: 1165, dynamicSub: (s) => st(s.valves.mitral)},
  {id: 'lv5', text: 'Left ventricle', sub: 'thick muscular wall contracts inward', anchor: {x: 760, y: 680}, dx: 230, dy: 40, in: 1070, out: 1170},
  {id: 'av', text: 'Aortic valve', anchor: {x: 470, y: 422}, dx: -270, dy: 40, align: 'right', in: 1135, out: 1259, dynamicSub: (s) => st(s.valves.aortic)},
  {id: 'ao', text: 'Aorta', sub: 'to the body', anchor: {x: 600, y: 34}, dx: -220, dy: 10, align: 'right', in: 1190, out: 1259},
];
