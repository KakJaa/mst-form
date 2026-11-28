// SCENE 04 — Gas exchange in the lungs (frames 720–959)
// Track blood along pulmonary arteries (24–26 s) → magnified alveolar–capillary cutaway (26–28 s)
// → O₂ in / CO₂ out (28–30 s) → indicator blue→red, follow blood to pulmonary veins (30–32 s).
import type {TimedLabel} from './types';

export const labels04: TimedLabel[] = [
  {id: 'pa', text: 'Pulmonary arteries', sub: 'carry oxygen-poor blood to the lungs', anchor: {x: 850, y: 176}, dx: 150, dy: -110, in: 748, out: 806},
  {id: 'rl', text: 'Right lung', anchor: {x: -250, y: 640}, dx: -40, dy: 110, align: 'right', in: 755, out: 800},
  {id: 'll', text: 'Left lung', anchor: {x: 1250, y: 760}, dx: 70, dy: 90, in: 758, out: 800},
  {id: 'pvn', text: 'Pulmonary veins', sub: 'carry oxygen-rich blood to the heart', anchor: {x: 950, y: 445}, dx: 120, dy: 120, in: 935, out: 972},
];
