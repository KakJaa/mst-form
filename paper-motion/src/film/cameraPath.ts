import * as THREE from 'three';

// Generic camera path (same method as the approved V2 sample): centripetal Catmull-Rom through
// keyed poses; time->parameter piecewise linear between keys, eased only at the path ends.
export type CamKey = {f: number; pos: [number, number, number]; look: [number, number, number]; fov: number};
export type CameraFn = (frame: number) => {pos: THREE.Vector3; look: THREE.Vector3; fov: number};

export const makeCameraPath = (keys: CamKey[], easeEdge = 0.08, easeStart = true, easeEnd = true): CameraFn => {
  const frames = keys[keys.length - 1].f + 1;
  const posCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.look)), false, 'centripetal');
  const a = easeEdge;
  const ease = (t: number) => {
    if (easeStart && t < a) return (t * t) / (2 * a * (1 - (easeEnd ? a : a / 2)));
    if (easeEnd && t > 1 - a) return 1 - ((1 - t) * (1 - t)) / (2 * a * (1 - (easeStart ? a : a / 2)));
    if (easeStart && easeEnd) return (t - a / 2) / (1 - a);
    if (easeStart) return (t - a / 2) / (1 - a / 2);
    if (easeEnd) return t / (1 - a / 2);
    return t;
  };
  return (frame: number) => {
    const f = Math.min(Math.max(frame, 0), frames - 1);
    const te = Math.min(1, Math.max(0, ease(f / (frames - 1)))) * (frames - 1);
    let i = 0;
    while (i < keys.length - 2 && te > keys[i + 1].f) i++;
    const k0 = keys[i];
    const k1 = keys[i + 1];
    const local = Math.min(1, Math.max(0, (te - k0.f) / (k1.f - k0.f)));
    const u = (i + local) / (keys.length - 1);
    const s = local * local * (3 - 2 * local);
    return {pos: posCurve.getPoint(u), look: lookCurve.getPoint(u), fov: k0.fov + (k1.fov - k0.fov) * s};
  };
};

export const applyCameraFn = (cam: THREE.PerspectiveCamera, fn: CameraFn, frame: number, aspect: number) => {
  const c = fn(frame);
  cam.position.copy(c.pos);
  cam.fov = c.fov;
  cam.aspect = aspect;
  cam.near = 0.03;
  cam.far = 260;
  cam.lookAt(c.look);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
};
