// SCENE 03 — Right-heart circulation (frames 420–719)
// Venae cavae → RA (14–17 s) → tricuspid opens, filling (17–20 s) → atrial contraction (20–22 s)
// → tricuspid closes, isovolumetric contraction, pulmonary valve opens, ejection (22–24 s).
import type {TimedLabel} from './types';

const av = (o: number) => (o > 0.5 ? 'open' : 'closed');
export const labels03: TimedLabel[] = [
  {id: 'svc', text: 'Superior vena cava', anchor: {x: 262, y: 210}, dx: -150, dy: 60, align: 'right', in: 436, out: 525},
  {id: 'ivc', text: 'Inferior vena cava', anchor: {x: 172, y: 700}, dx: -170, dy: 30, align: 'right', in: 444, out: 560},
  {id: 'opb', text: 'Oxygen-poor blood', sub: 'returning from the body', anchor: {x: 266, y: 300}, dx: 150, dy: -20, color: '#7DB6EA', in: 450, out: 525},
  {id: 'ra3', text: 'Right atrium', anchor: {x: 300, y: 440}, dx: -290, dy: -40, align: 'right', in: 470, out: 600},
  {id: 'tv', text: 'Tricuspid valve', anchor: {x: 323, y: 579}, dx: -310, dy: 10, align: 'right', in: 505, out: 719, dynamicSub: (s) => av(s.valves.tricuspid)},
  {id: 'rv3', text: 'Right ventricle', anchor: {x: 410, y: 700}, dx: 330, dy: 40, in: 530, out: 719},
  {id: 'pv', text: 'Pulmonary valve', anchor: {x: 545, y: 300}, dx: 170, dy: 60, in: 655, out: 719, dynamicSub: (s) => av(s.valves.pulmonary)},
];
