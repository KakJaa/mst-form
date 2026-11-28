import * as THREE from 'three';
import {SAMPLE_FRAMES} from '../timeline';

// Camera path: Catmull-Rom spline through keyed poses, sampled with a time->parameter
// map that is piecewise linear between key times and eased only at the very start/end.
// Pure function of frame -> deterministic and shared with the overlay (label leaders).
type Key = {f: number; pos: [number, number, number]; look: [number, number, number]; fov: number};

const KEYS: Key[] = [
  // V2 — wide establishing: headbox, jet landing on the wire, wire receding, trays (ref. keyframe 05)
  {f: 0, pos: [-2.9, 2.35, 5.7], look: [-3.6, -0.05, -0.6], fov: 42},
  // medium forming detail: water layer, mesh at the sheet edge, drainage below
  {f: 88, pos: [-3.05, 0.95, 2.85], look: [-1.7, -0.12, -0.3], fov: 38},
  // close: individual fibres settling into the mat under a thin film of water
  {f: 165, pos: [-1.3, 0.3, 1.5], look: [-0.45, 0.0, 0.45], fov: 32},
  // continuous track along the wet sheet toward the press
  {f: 228, pos: [1.6, 0.85, 3.1], look: [4.9, -0.05, 0.0], fov: 38},
  // medium press: felt, sheet and both rolls (ref. keyframe 06)
  {f: 292, pos: [6.05, 0.9, 3.95], look: [8.85, 0.0, 0.2], fov: 38},
  // close-up on the nip: contact, bead of squeezed water, compaction
  {f: 372, pos: [7.15, 0.42, 3.45], look: [9.0, -0.06, 0.55], fov: 33},
  // follow the thinner sheet as it leaves the nip and lifts off the felt
  {f: SAMPLE_FRAMES - 1, pos: [10.2, 0.95, 4.1], look: [11.6, 0.1, 0.2], fov: 35},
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
