// Dev helper: prints screen-space (1920x1080) positions of the V2 label anchors over each label's lifetime.
import * as THREE from 'three';
import {applyCamera} from '../src/scene/camera';
const cam = new THREE.PerspectiveCamera();
const LABELS: [string, [number, number, number], number, number][] = [
  ['mesh', [-2.2, 0.0, 1.5], 58, 116],
  ['fibres', [-0.55, 0.03, 0.55], 132, 196],
  ['felt', [7.4, -0.03, 1.55], 262, 336],
  ['nip', [9.0, 0.02, 1.0], 350, 430],
];
for (const [name, p, a, b] of LABELS) {
  const row: string[] = [];
  for (let f = a; f <= b; f += 6) {
    applyCamera(cam, f, 16 / 9);
    const v = new THREE.Vector3(...p).project(cam);
    row.push(`${f}:${Math.round(((v.x + 1) / 2) * 1920)},${Math.round(((1 - v.y) / 2) * 1080)}`);
  }
  console.log(name, row.join(' '));
}
