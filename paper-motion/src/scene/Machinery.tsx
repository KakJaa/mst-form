import React, {useMemo} from 'react';
import * as THREE from 'three';
import {
  V, WEB_Z, WIRE_Z, HEADBOX_X, BREAST_X, COUCH_X, TABLE_R, WIRE_LEN, PRESS_X, PRESS_R,
  FELT_T, SHEET_IN, WEB_END_X, slurryHeight, webTop, wetness, upperPressCenterY, lowerPressCenterY,
} from './layout';
import {makeFeltTexture, makeGratingTexture, makePulpTexture, makeSteelTexture, makeWaterTexture, makeWireTexture} from './textures';
import {mulberry32, smoothstep, lerp} from '../rng';
import {COLORS} from '../timeline';

const G = 9.8;
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpE = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const mod = (a: number, b: number) => ((a % b) + b) % b;

/* ------------------------------------------------------------------ materials */
export const useMaterials = () =>
  useMemo(() => {
    const steelTex = makeSteelTexture(3);
    const steel = new THREE.MeshStandardMaterial({color: '#e6eaee', metalness: 0.95, roughness: 0.17, map: steelTex, envMapIntensity: 1.35});
    const steelDark = new THREE.MeshStandardMaterial({color: '#9aa3ab', metalness: 0.85, roughness: 0.38});
    const steelPlain = new THREE.MeshStandardMaterial({color: '#c4cad0', metalness: 0.9, roughness: 0.3});
    const blue = new THREE.MeshStandardMaterial({color: COLORS.steelBlue, metalness: 0.35, roughness: 0.45});
    const yellow = new THREE.MeshStandardMaterial({color: COLORS.rail, metalness: 0.2, roughness: 0.45});
    const bolt = new THREE.MeshStandardMaterial({color: '#7d868e', metalness: 0.9, roughness: 0.3});
    const water = new THREE.MeshStandardMaterial({color: '#c9ecfb', emissive: '#2f6f88', emissiveIntensity: 0.18, metalness: 0.2, roughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 1.6});
    const trayWaterTex = makeWaterTexture(5);
    trayWaterTex.repeat.set(4, 1.5);
    const trayWater = new THREE.MeshStandardMaterial({color: '#7cc2d8', map: trayWaterTex, metalness: 0.1, roughness: 0.12, transparent: true, opacity: 0.9});
    const grating = makeGratingTexture();
    grating.repeat.set(30, 12);
    const floor = new THREE.MeshStandardMaterial({color: '#a9b0b6', map: grating, metalness: 0.5, roughness: 0.55});
    return {steelTex, steel, steelDark, steelPlain, blue, yellow, bolt, water, trayWater, trayWaterTex, floor};
  }, []);
export type Mats = ReturnType<typeof useMaterials>;

/* ------------------------------------------------------------------ rotating roll */
// Axis along Z. omega = V / r so surface speed matches the web. dir = +1 means the top
// surface moves +X (clockwise seen from +Z), -1 means the bottom surface moves +X.
export const Roll: React.FC<{x: number; y: number; r: number; len: number; t: number; dir: 1 | -1; mats: Mats; caps?: boolean; steelMat?: THREE.Material}> = ({x, y, r, len, t, dir, mats, caps = true, steelMat}) => {
  const angle = -dir * (V / r) * t;
  const bolts = useMemo(() => {
    const out: [number, number][] = [];
    const n = r > 0.5 ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62]);
    }
    return out;
  }, [r]);
  return (
    <group position={[x, y, 0]}>
      <group rotation={[0, 0, angle]}>
        <mesh castShadow receiveShadow rotation={[Math.PI / 2, 0, 0]} material={steelMat ?? mats.steel}>
          <cylinderGeometry args={[r, r, len, r > 0.5 ? 96 : 40, 1, false]} />
        </mesh>
        {caps &&
          [1, -1].map((s) => (
            <group key={s} position={[0, 0, (s * len) / 2]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.03]} material={mats.steelDark}>
                <cylinderGeometry args={[r * 0.82, r * 0.86, 0.06, 64]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.12]} material={mats.steelPlain}>
                <cylinderGeometry args={[r * 0.34, r * 0.4, 0.2, 40]} />
              </mesh>
              {bolts.map(([bx, by], i) => (
                <mesh key={i} rotation={[Math.PI / 2, 0, 0]} position={[bx, by, s * 0.075]} material={mats.bolt}>
                  <cylinderGeometry args={[r * 0.045, r * 0.045, 0.05, 6]} />
                </mesh>
              ))}
              {/* asymmetric marker so rotation is legible */}
              <mesh position={[r * 0.72, 0, s * 0.065]} material={mats.blue}>
                <boxGeometry args={[r * 0.12, r * 0.05, 0.02]} />
              </mesh>
            </group>
          ))}
      </group>
      {caps && (
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.steelPlain}>
        <cylinderGeometry args={[r * 0.18, r * 0.18, len + 1.3, 24]} />
      </mesh>
      )}
    </group>
  );
};

/* ------------------------------------------------------------------ paper web */
const NX = 760;
const NZ = 26;
const WEB_START = BREAST_X - 0.02;

const wetColor = new THREE.Color('#b4c6c4');
const matColor = new THREE.Color('#ece7da');
const dryColor = new THREE.Color('#f1ece0');
const tmpC = new THREE.Color();

const rippleAt = (x: number, z: number, t: number) => {
  const a = 0.032 * Math.exp(-(x - BREAST_X) / 1.25);
  if (a < 1e-4) return 0;
  const u = x - V * t; // ripples are carried with the flow
  return a * (0.6 * Math.sin(7.0 * u + 1.9 * Math.sin(1.4 * z)) + 0.4 * Math.sin(11.3 * u + 3.3 * z + 1.2) + 0.25 * Math.sin(17 * u - 2.1 * z));
};

export const PaperWeb: React.FC<{t: number}> = ({t}) => {
  const {geom, mat, edgeGeom, tex} = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array((NX + 1) * (NZ + 1) * 3);
    const col = new Float32Array((NX + 1) * (NZ + 1) * 4);
    const uv = new Float32Array((NX + 1) * (NZ + 1) * 2);
    const idx: number[] = [];
    for (let i = 0; i <= NX; i++) {
      for (let j = 0; j <= NZ; j++) {
        const k = i * (NZ + 1) + j;
        const x = lerp(WEB_START, WEB_END_X, i / NX);
        uv[k * 2] = x / 2.2;
        uv[k * 2 + 1] = j / NZ;
        if (i < NX && j < NZ) {
          const a = k;
          const b = k + NZ + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    // edges (both sides + leading face) as a separate strip
    const eg = new THREE.BufferGeometry();
    const epos = new Float32Array((NX + 1) * 2 * 2 * 3);
    const ecol = new Float32Array((NX + 1) * 2 * 2 * 4);
    const eidx: number[] = [];
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < NX; i++) {
        const base = s * (NX + 1) * 2;
        const a = base + i * 2;
        eidx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    eg.setAttribute('position', new THREE.BufferAttribute(epos, 3));
    eg.setAttribute('color', new THREE.BufferAttribute(ecol, 4));
    eg.setIndex(eidx);
    const tx = makePulpTexture(7);
    tx.repeat.set(1, 2.2);
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, map: tx, transparent: true, roughness: 0.42, metalness: 0.0, side: THREE.DoubleSide, color: '#cbc8c1', envMapIntensity: 0.35,
    });
    return {geom: g, mat: m, edgeGeom: eg, tex: tx};
  }, []);

  // ---- per-frame deterministic update
  tex.offset.x = -(V * t) / 2.2;
  const pos = geom.attributes.position.array as Float32Array;
  const col = geom.attributes.color.array as Float32Array;
  const epos = edgeGeom.attributes.position.array as Float32Array;
  const ecol = edgeGeom.attributes.color.array as Float32Array;
  for (let i = 0; i <= NX; i++) {
    const x = lerp(WEB_START, WEB_END_X, i / NX);
    const h = webTop(x);
    const w = wetness(x);
    if (w > 0.4) tmpC.copy(matColor).lerp(wetColor, (w - 0.4) / 0.6);
    else tmpC.copy(dryColor).lerp(matColor, w / 0.4);
    const alpha = w > 0.4 ? lerp(1, 0.6, Math.pow((w - 0.4) / 0.6, 1.5)) : 1;
    for (let j = 0; j <= NZ; j++) {
      const z = lerp(-WEB_Z, WEB_Z, j / NZ);
      const k = i * (NZ + 1) + j;
      pos[k * 3] = x;
      pos[k * 3 + 1] = h + rippleAt(x, z, t) + 0.003;
      pos[k * 3 + 2] = z;
      col[k * 4] = tmpC.r;
      col[k * 4 + 1] = tmpC.g;
      col[k * 4 + 2] = tmpC.b;
      col[k * 4 + 3] = alpha;
    }
    for (let s = 0; s < 2; s++) {
      const z = s === 0 ? WEB_Z : -WEB_Z;
      const base = (s * (NX + 1) + i) * 2;
      const top = h + rippleAt(x, z, t) + 0.003;
      epos.set([x, top, z, x, 0.003, z], base * 3);
      const d = 0.86;
      ecol.set([tmpC.r * d, tmpC.g * d, tmpC.b * d, alpha, tmpC.r * 0.8, tmpC.g * 0.8, tmpC.b * 0.8, alpha], base * 4);
    }
  }
  geom.attributes.position.needsUpdate = true;
  geom.attributes.color.needsUpdate = true;
  geom.computeVertexNormals();
  edgeGeom.attributes.position.needsUpdate = true;
  edgeGeom.attributes.color.needsUpdate = true;
  edgeGeom.computeVertexNormals();

  return (
    <group>
      <mesh geometry={geom} material={mat} renderOrder={5} receiveShadow castShadow />
      <mesh geometry={edgeGeom} renderOrder={5}>
        <meshStandardMaterial vertexColors transparent roughness={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

/* ------------------------------------------------------------------ fibres settling into a mat */
const N_FIB = 4200;
const FIB_X0 = BREAST_X + 0.15;
const FIB_X1 = COUCH_X - 0.6;
export const Fibres: React.FC<{t: number}> = ({t}) => {
  const {mesh, data} = useMemo(() => {
    const r = mulberry32(2024);
    const geo = new THREE.CylinderGeometry(0.0032, 0.0032, 1, 5, 1);
    const mat = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.5, emissive: '#34312c', emissiveIntensity: 0.35});
    const m = new THREE.InstancedMesh(geo, mat, N_FIB);
    const data = Array.from({length: N_FIB}, (_, i) => {
      const axis = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      const qRand = new THREE.Quaternion().setFromAxisAngle(axis, r() * Math.PI * 2);
      const yaw = (r() - 0.5) * 1.3; // machine-direction alignment bias
      const qFlat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, Math.PI / 2, 'YXZ'));
      const c = new THREE.Color().setHSL(0.1 + r() * 0.03, 0.18 + r() * 0.15, 0.82 + r() * 0.12);
      m.setColorAt(i, c);
      return {
        phase: r(), z: (r() * 2 - 1) * (WEB_Z - 0.04), len: 0.045 + r() * 0.09, hf: 0.25 + r() * 0.7,
        shift: (r() - 0.5) * 1.8, qRand, qFlat, tumble: (r() - 0.5) * 3, wob: r() * 6.28,
      };
    });
    m.instanceColor!.needsUpdate = true;
    m.frustumCulled = false;
    return {mesh: m, data};
  }, []);

  const L = FIB_X1 - FIB_X0;
  for (let i = 0; i < N_FIB; i++) {
    const d = data[i];
    const x = FIB_X0 + mod(d.phase * L + V * t, L);
    const s = smoothstep(BREAST_X + 0.4, 0.9, x + d.shift);
    const matTop = SHEET_IN * smoothstep(BREAST_X, 0.6, x) - 0.006;
    const ySusp = d.hf * slurryHeight(x) + rippleAt(x, d.z, t) * 0.6;
    const y = lerp(ySusp, matTop, s);
    const z = d.z + (1 - s) * 0.03 * Math.sin(t * 2.1 + d.wob);
    tmpQ.setFromEuler(tmpE.set((1 - s) * d.tumble * t, 0, (1 - s) * d.tumble * 0.7 * t));
    tmpQ.premultiply(d.qRand);
    tmpQ2.copy(tmpQ).slerp(d.qFlat, s);
    const grow = smoothstep(FIB_X0, FIB_X0 + 0.35, x) * (1 - smoothstep(FIB_X1 - 0.3, FIB_X1, x));
    tmpS.set(grow, d.len * grow, grow);
    tmpP.set(x, y, z);
    tmpM.compose(tmpP, tmpQ2, tmpS);
    mesh.setMatrixAt(i, tmpM);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} renderOrder={2} />;
};

/* ------------------------------------------------------------------ droplets (generic seeded emitter) */
type Emitter = {
  count: number;
  seed: number;
  spawn: (r: () => number) => {x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; period: number; off: number};
  floorY: number | ((x: number) => number);
};
export const Droplets: React.FC<{t: number; em: Emitter; mat: THREE.Material}> = ({t, em, mat}) => {
  const {mesh, data} = useMemo(() => {
    const r = mulberry32(em.seed);
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat, em.count);
    m.frustumCulled = false;
    return {mesh: m, data: Array.from({length: em.count}, () => em.spawn(r))};
  }, [em, mat]);
  for (let i = 0; i < em.count; i++) {
    const d = data[i];
    const age = mod(t + d.off, d.period);
    const x = d.x + d.vx * age;
    const y = d.y + d.vy * age - 0.5 * G * age * age;
    const z = d.z + d.vz * age;
    const fy = typeof em.floorY === 'number' ? em.floorY : em.floorY(x);
    const vy = d.vy - G * age;
    const speed = Math.hypot(d.vx, vy);
    const born = smoothstep(0, 0.05, age);
    if (y < fy) {
      // tiny flattened splash ring for 0.12 s after impact, then gone
      const tHit = (d.vy + Math.sqrt(Math.max(0, d.vy * d.vy + 2 * G * (d.y - fy)))) / G;
      const after = age - tHit;
      const k = after < 0.12 ? Math.sin((after / 0.12) * Math.PI) : 0;
      tmpP.set(d.x + d.vx * tHit, fy + 0.004, z);
      tmpQ.identity();
      tmpS.set(d.size * 2.6 * k + 1e-5, d.size * 0.25 * k + 1e-5, d.size * 2.6 * k + 1e-5);
    } else {
      tmpP.set(x, y, z);
      // stretch along velocity direction (motion streak)
      tmpQ.setFromUnitVectors(UP, tmpS.set(d.vx, vy, 0).normalize());
      const st = 1 + Math.min(4, speed * 0.55);
      tmpS.set(d.size * born, d.size * st * born, d.size * born);
    }
    tmpM.compose(tmpP, tmpQ, tmpS);
    mesh.setMatrixAt(i, tmpM);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} renderOrder={6} />;
};

/* ------------------------------------------------------------------ static image plates (L2 hybrid backdrop) */
// Loaded outside the canvas (see Root) so textures exist before the first WebGL frame.
export const PlateContext = React.createContext<Record<string, THREE.Texture>>({});
export const usePlate = (file: string) => React.useContext(PlateContext)[file];

export {makeWireTexture, makeFeltTexture, WIRE_Z, WIRE_LEN, COUCH_X, BREAST_X, TABLE_R, HEADBOX_X, PRESS_X, PRESS_R, FELT_T, upperPressCenterY, lowerPressCenterY};
