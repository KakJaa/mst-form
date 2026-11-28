// Dev helper: prints screen-space (1920x1080) positions of candidate label anchors per frame.
import * as THREE from 'three';
import {applyCamera} from '../src/scene/camera';
const cam = new THREE.PerspectiveCamera();
const pts: Record<string, [number, number, number]> = {
  wA: [-1.5, 0.0, 1.5], wB: [-0.5, 0.0, 1.5], wC: [-2.0, 0.0, 1.52], fib: [0.2, 0.05, 0.4], fib2: [-0.2, 0.05, 0.0],
  upperRollFront: [8.3, 0.7, 1.5], nipWater: [8.62, 0.12, 1.0],
};
for (const f of [34, 50, 70, 100, 118, 128, 150, 170, 185, 262, 300, 340, 352, 380, 436, 449]) {
  applyCamera(cam, f, 16 / 9);
  const row = Object.entries(pts).map(([k, p]) => {
    const v = new THREE.Vector3(...p).project(cam);
    return `${k}:${Math.round(((v.x + 1) / 2) * 1920)},${Math.round(((1 - v.y) / 2) * 1080)}`;
  });
  console.log(f, row.join('  '));
}
