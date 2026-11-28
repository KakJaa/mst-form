// SCENE 06 — Electrical conduction and heartbeat (frames 1260–1619)
// SA node (42–44 s) → atrial wave (44–46 s) → AV node delay (46–47 s) → His/branches/Purkinje (47–49 s)
// → synchronised ventricular contraction with valves (49–52 s) → relaxation & filling (52–54 s).
import type {TimedLabel} from './types';

export const labels06: TimedLabel[] = [
  {id: 'sa', text: 'SA node', sub: 'natural pacemaker', anchor: {x: 262, y: 322}, dx: -200, dy: -50, align: 'right', in: 1266, out: 1440},
  {id: 'aw', text: 'Signal spreads across the atria', anchor: {x: 716, y: 380}, dx: 250, dy: -70, in: 1322, out: 1400},
  {id: 'avn', text: 'AV node', sub: 'brief delay — atria finish contracting', anchor: {x: 386, y: 548}, dx: -320, dy: 20, align: 'right', in: 1376, out: 1480},
  {id: 'his', text: 'Bundle of His', anchor: {x: 480, y: 566}, dx: -400, dy: 120, align: 'right', in: 1408, out: 1490},
  {id: 'bb', text: 'Bundle branches', anchor: {x: 600, y: 720}, dx: 330, dy: 10, in: 1420, out: 1490},
  {id: 'pk', text: 'Purkinje fibres', anchor: {x: 800, y: 760}, dx: 170, dy: 80, in: 1440, out: 1500},
  {id: 'vc', text: 'Ventricles contract together', sub: 'mechanical response follows the signal', anchor: {x: 700, y: 700}, dx: 200, dy: 150, in: 1494, out: 1560},
  {id: 'fill', text: 'Relaxation and filling', anchor: {x: 420, y: 700}, dx: -340, dy: 60, align: 'right', in: 1562, out: 1619},
];
