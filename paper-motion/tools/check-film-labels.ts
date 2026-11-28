// Checks every film callout: anchor must stay on-screen, out of the caption band and the title box,
// for the whole label lifetime. Prints failures (frame, screen position).
import * as THREE from 'three';
import {applyCameraFn} from '../src/film/cameraPath';
import {SCENES_3D} from '../src/film/scenes';
const cam = new THREE.PerspectiveCamera();
let bad = 0;
for (const s of SCENES_3D) for (const l of s.text.labels) {
  const issues: string[] = [];
  for (let f = l.start + 6; f < l.end - 6; f += 3) {
    applyCameraFn(cam, s.cam, f, 16 / 9);
    const v = new THREE.Vector3(...l.anchor).project(cam);
    const x = ((v.x + 1) / 2) * 1920;
    const y = ((1 - v.y) / 2) * 1080;
    if (v.z > 1 || x < 96 || x > 1824 || y < 54 || y > 900 || (x < 760 && y < 320)) issues.push(`${f}:${Math.round(x)},${Math.round(y)}`);
  }
  if (issues.length) { bad++; console.log(`FAIL ${s.id} "${l.text}" ${issues.slice(0, 6).join(' ')}${issues.length > 6 ? ' ...' : ''}`); }
  else console.log(`ok   ${s.id} "${l.text}"`);
}
process.exit(bad ? 1 : 0);
