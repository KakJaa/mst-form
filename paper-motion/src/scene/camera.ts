import * as THREE from 'three';
import {SAMPLE_FRAMES} from '../timeline';

// Camera path: Catmull-Rom spline through keyed poses, sampled with a time->parameter
// map that is piecewise linear between key times and eased only at the very start/end.
// Pure function of frame -> deterministic and shared with the overlay (label leaders).
type Key = {f: number; pos: [number, number, number]; look: [number, number, number]; fov: number};

const KEYS: Key[] = [
  // matches keyframe 05: low 3/4 view, headbox near-left, wire receding right, drainage foreground
  {f: 0, pos: [-4.0, 1.45, 3.6], look: [-4.3, 0.0, -0.8], fov: 44},
  {f: 85, pos: [-3.3, 1.0, 3.0], look: [-2.0, -0.15, -0.5], fov: 40},
  // close: individual fibres settling into a mat, water draining below
  {f: 160, pos: [-1.95, 0.42, 1.95], look: [-0.2, -0.06, 0.2], fov: 34},
  // track along the sheet toward the press
  {f: 225, pos: [0.9, 0.85, 3.05], look: [4.6, -0.1, 0.0], fov: 38},
  // matches keyframe 06: wet sheet entering the nip, roll ends facing camera
  {f: 290, pos: [5.7, 1.15, 4.4], look: [8.8, 0.1, 0.0], fov: 40},
  {f: 372, pos: [7.05, 0.42, 3.55], look: [8.95, -0.08, 0.3], fov: 38},
  {f: SAMPLE_FRAMES - 1, pos: [6.2, 2.1, 7.6], look: [9.9, -0.15, 0.0], fov: 38},
];

const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
const lookCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.look)), false, 'centripetal');

const ease = (t: number) => {
  // gentle ease-in over first 8% and ease-out over last 8%, linear between (no stop-start)
  const a = 0.08;
  if (t < a) return (t * t) / (2 * a * (1 - a));
  if (t > 1 - a) return 1 - ((1 - t) * (1 - t)) / (2 * a * (1 - a));
  return (t - a / 2) / (1 - a);
};

export const cameraAt = (frame: number) => {
  const f = Math.min(Math.max(frame, 0), SAMPLE_FRAMES - 1);
  const te = ease(f / (SAMPLE_FRAMES - 1)) * (SAMPLE_FRAMES - 1);
  let i = 0;
  while (i < KEYS.length - 2 && te > KEYS[i + 1].f) i++;
  const k0 = KEYS[i];
  const k1 = KEYS[i + 1];
  const local = (te - k0.f) / (k1.f - k0.f);
  const u = (i + local) / (KEYS.length - 1);
  const s = local * local * (3 - 2 * local);
  return {
    pos: posCurve.getPoint(u),
    look: lookCurve.getPoint(u),
    fov: k0.fov + (k1.fov - k0.fov) * s,
  };
};

export const applyCamera = (cam: THREE.PerspectiveCamera, frame: number, aspect: number) => {
  const c = cameraAt(frame);
  cam.position.copy(c.pos);
  cam.fov = c.fov;
  cam.aspect = aspect;
  cam.near = 0.05;
  cam.far = 220;
  cam.lookAt(c.look);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
};
