import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  V, WEB_Z, WIRE_Z, HEADBOX_X, BREAST_X, COUCH_X, TABLE_R, WIRE_LEN, PRESS_X, PRESS_R,
  FELT_T, WEB_END_X, DRY_LINE_X, sheetThickness, waterHeight, webTop, webBase, wetness,
  upperPressCenterY, lowerPressCenterY,
} from './layout';
import {
  makeFeltTexture, makeGratingTexture, makeSteelTexture, makeWaterTexture, makeWireTexture,
  makeFibreMatTextures, makeRippleNormal, makeSteelRoughness, makePaintTexture,
} from './textures';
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

/* ------------------------------------------------------------------ materials (PBR, V2) */
export const useMaterials = () =>
  useMemo(() => {
    const steelTex = makeSteelTexture(3);
    const steelRough = makeSteelRoughness(13);
    const steel = new THREE.MeshStandardMaterial({color: '#f4f6f8', metalness: 0.82, roughness: 0.3, roughnessMap: steelRough, map: steelTex, envMapIntensity: 1.7});
    const steelDark = new THREE.MeshStandardMaterial({color: '#b4bbc2', metalness: 0.85, roughness: 0.4, roughnessMap: steelRough, envMapIntensity: 1.4});
    const steelPlain = new THREE.MeshStandardMaterial({color: '#dfe3e7', metalness: 0.82, roughness: 0.34, roughnessMap: steelRough, envMapIntensity: 1.5});
    const paint = makePaintTexture(17);
    const blue = new THREE.MeshStandardMaterial({color: '#41709a', map: paint, metalness: 0.15, roughness: 0.48});
    const yellow = new THREE.MeshStandardMaterial({color: '#e8b923', map: paint, metalness: 0.1, roughness: 0.42});
    const bolt = new THREE.MeshStandardMaterial({color: '#8d969e', metalness: 1, roughness: 0.3});
    // naturally tinted process water: slightly green-grey, clear, reflective
    const water = new THREE.MeshStandardMaterial({color: '#cfe2de', metalness: 0.0, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 2.2, depthWrite: false});
    const trayWaterTex = makeWaterTexture(5);
    trayWaterTex.repeat.set(4, 1.5);
    const ripple = makeRippleNormal(9);
    ripple.repeat.set(6, 2);
    const trayWater = new THREE.MeshStandardMaterial({color: '#5f8f94', map: trayWaterTex, normalMap: ripple, normalScale: new THREE.Vector2(0.6, 0.6), metalness: 0.0, roughness: 0.06, transparent: true, opacity: 0.88, envMapIntensity: 1.6});
    const grating = makeGratingTexture();
    grating.repeat.set(30, 12);
    const floor = new THREE.MeshStandardMaterial({color: '#9ba2a8', map: grating, metalness: 0.55, roughness: 0.62});
    return {steelTex, steel, steelDark, steelPlain, blue, yellow, bolt, water, trayWater, trayWaterTex, ripple, floor};
  }, []);
export type Mats = ReturnType<typeof useMaterials>;

/* ------------------------------------------------------------------ bevelled box */
const rboxCache = new Map<string, THREE.BufferGeometry>();
export const rbox = (w: number, h: number, d: number, r = 0.025) => {
  const k = `${w}|${h}|${d}|${r}`;
  if (!rboxCache.has(k)) rboxCache.set(k, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2)));
  return rboxCache.get(k)!;
};

/* ------------------------------------------------------------------ rotating roll */
// Axis along Z. omega = V / r so surface speed matches the web. dir = +1: top surface moves +X.
export const Roll: React.FC<{x: number; y: number; r: number; len: number; t: number; dir: 1 | -1; mats: Mats; caps?: boolean; steelMat?: THREE.Material}> = ({x, y, r, len, t, dir, mats, caps = true, steelMat}) => {
  const angle = -dir * (V / r) * t;
  const bolts = useMemo(() => {
    const out: [number, number][] = [];
    const n = r > 0.5 ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66]);
    }
    return out;
  }, [r]);
  return (
    <group position={[x, y, 0]}>
      <group rotation={[0, 0, angle]}>
        <mesh castShadow receiveShadow rotation={[Math.PI / 2, 0, 0]} material={steelMat ?? mats.steel}>
          <cylinderGeometry args={[r, r, len, r > 0.5 ? 128 : 40, 1, false]} />
        </mesh>
        {caps &&
          [1, -1].map((s) => (
            <group key={s} position={[0, 0, (s * len) / 2]}>
              {/* chamfered steel rim */}
              <mesh position={[0, 0, 0]} material={mats.steelPlain}>
                <torusGeometry args={[r * 0.985, r * 0.022, 8, r > 0.5 ? 96 : 32]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.02]} material={mats.steelDark}>
                <cylinderGeometry args={[r * 0.93, r * 0.96, 0.04, 96]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.05]} material={mats.steelPlain}>
                <cylinderGeometry args={[r * 0.78, r * 0.8, 0.04, 96]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.14]} material={mats.steelPlain}>
                <cylinderGeometry args={[r * 0.32, r * 0.38, 0.18, 48]} />
              </mesh>
              {bolts.map(([bx, by], i) => (
                <mesh key={i} rotation={[Math.PI / 2, 0, 0]} position={[bx, by, s * 0.08]} material={mats.bolt}>
                  <cylinderGeometry args={[r * 0.04, r * 0.04, 0.035, 6]} />
                </mesh>
              ))}
              <mesh position={[r * 0.86, 0, s * 0.045]} material={mats.yellow}>
                <boxGeometry args={[r * 0.08, r * 0.035, 0.012]} />
              </mesh>
            </group>
          ))}
      </group>
      {caps && (
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.steelPlain}>
          <cylinderGeometry args={[r * 0.16, r * 0.16, len + 1.3, 24]} />
        </mesh>
      )}
    </group>
  );
};

/* ------------------------------------------------------------------ shared shader patch: per-vertex wet sheen */
// aWet (0..1) drives roughness: glossy wet slurry -> matte pressed paper.
const patchWetRoughness = (mat: THREE.MeshStandardMaterial, wetRough: number, dryRough: number) => {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWet;\nvarying float vWet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWet;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(${dryRough.toFixed(3)}, ${wetRough.toFixed(3)}, clamp(vWet, 0.0, 1.0));`);
  };
  mat.customProgramCacheKey = () => `wet-${wetRough}-${dryRough}`;
};

/* ------------------------------------------------------------------ paper web: fibre mat -> wet sheet -> pressed paper */
const NX = 900;
const NZ = 30;
const WEB_START = BREAST_X - 0.02;

const earlyColor = new THREE.Color('#c9d1cd'); // thin mat seen through water
const matColor = new THREE.Color('#efede7');
const dryColor = new THREE.Color('#f6f4ee');
const tmpC = new THREE.Color();

// Ripples carried with the flow, decaying toward the dry line.
export const rippleAt = (x: number, z: number, t: number) => {
  const a = 0.022 * (1 - smoothstep(BREAST_X, DRY_LINE_X, x)) + 0.012 * Math.exp(-(x - BREAST_X) / 0.6);
  if (a < 1e-5) return 0;
  const u = x - V * t;
  return a * (0.55 * Math.sin(7.0 * u + 1.9 * Math.sin(1.4 * z)) + 0.35 * Math.sin(12.3 * u + 3.3 * z + 1.2) + 0.25 * Math.sin(19 * u - 2.6 * z) + 0.15 * Math.sin(29 * u + 5.1 * z));
};

// Gentle flutter of the free sheet after it leaves the felt (shows a thin flexible web).
const flutter = (x: number, z: number, t: number) => {
  const k = smoothstep(10.4, 12.0, x);
  if (k <= 0) return 0;
  return k * (0.006 * Math.sin(3.1 * (x - V * t) + 0.8 * z) + 0.004 * Math.sin(1.7 * z - 2.3 * t));
};

const webY = (x: number, z: number, t: number) => webTop(x) + flutter(x, z, t) + 0.002;

export const PaperWeb: React.FC<{t: number}> = ({t}) => {
  const {geom, mat, edgeGeom, edgeMat, tex} = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const n = (NX + 1) * (NZ + 1);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i <= NX; i++) {
      for (let j = 0; j <= NZ; j++) {
        const k = i * (NZ + 1) + j;
        const x = lerp(WEB_START, WEB_END_X, i / NX);
        uv[k * 2] = x / 2.2;
        uv[k * 2 + 1] = j / NZ;
        if (i < NX && j < NZ) idx.push(k, k + 1, k + NZ + 1, k + NZ + 1, k + 1, k + NZ + 2);
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    // edges: thin top-to-bottom strip on both sides, slightly darker & translucent
    const eg = new THREE.BufferGeometry();
    const en = (NX + 1) * 4;
    const eidx: number[] = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < NX; i++) {
      const a = s * (NX + 1) * 2 + i * 2;
      eidx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(en * 3), 3));
    eg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(en * 4), 4));
    eg.setIndex(eidx);
    const {map, normal} = makeFibreMatTextures(101);
    map.repeat.set(1, 2.4);
    normal.repeat.set(1, 2.4);
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, map, normalMap: normal, normalScale: new THREE.Vector2(0.9, 0.9), transparent: true,
      roughness: 0.6, metalness: 0, side: THREE.DoubleSide, color: '#c9c7c2', envMapIntensity: 0.32,
    });
    patchWetRoughness(m, 0.34, 0.8);
    const em = new THREE.MeshStandardMaterial({vertexColors: true, transparent: true, roughness: 0.7, side: THREE.DoubleSide});
    return {geom: g, mat: m, edgeGeom: eg, edgeMat: em, tex: [map, normal]};
  }, []);

  for (const tx of tex) tx.offset.x = -(V * t) / 2.2;
  const pos = geom.attributes.position.array as Float32Array;
  const col = geom.attributes.color.array as Float32Array;
  const wet = geom.attributes.aWet.array as Float32Array;
  const epos = edgeGeom.attributes.position.array as Float32Array;
  const ecol = edgeGeom.attributes.color.array as Float32Array;
  for (let i = 0; i <= NX; i++) {
    const x = lerp(WEB_START, WEB_END_X, i / NX);
    const w = wetness(x);
    const early = 1 - smoothstep(BREAST_X, -2.0, x);
    if (w > 0.38) tmpC.copy(matColor).lerp(earlyColor, early);
    else tmpC.copy(dryColor).lerp(matColor, w / 0.38);
    // the very first mat is thin enough to show the wire through it
    const alpha = lerp(1, 0.45, early);
    const base = webBase(x);
    for (let j = 0; j <= NZ; j++) {
      const z = lerp(-WEB_Z, WEB_Z, j / NZ);
      const k = i * (NZ + 1) + j;
      pos[k * 3] = x;
      pos[k * 3 + 1] = webY(x, z, t);
      pos[k * 3 + 2] = z;
      col[k * 4] = tmpC.r;
      col[k * 4 + 1] = tmpC.g;
      col[k * 4 + 2] = tmpC.b;
      col[k * 4 + 3] = alpha;
      wet[k] = w;
    }
    for (let s = 0; s < 2; s++) {
      const z = s === 0 ? WEB_Z : -WEB_Z;
      const b = (s * (NX + 1) + i) * 2;
      epos.set([x, webY(x, z, t), z, x, base + 0.002 + flutter(x, z, t) - (x > 10.4 ? 0.002 : 0), z], b * 3);
      const d = 0.8;
      ecol.set([tmpC.r * d, tmpC.g * d, tmpC.b * d, alpha * 0.9, tmpC.r * 0.7, tmpC.g * 0.7, tmpC.b * 0.7, alpha * 0.9], b * 4);
    }
  }
  geom.attributes.position.needsUpdate = true;
  geom.attributes.color.needsUpdate = true;
  geom.attributes.aWet.needsUpdate = true;
  geom.computeVertexNormals();
  edgeGeom.attributes.position.needsUpdate = true;
  edgeGeom.attributes.color.needsUpdate = true;
  edgeGeom.computeVertexNormals();

  return (
    <group>
      <mesh geometry={geom} material={mat} renderOrder={3} receiveShadow castShadow />
      <mesh geometry={edgeGeom} material={edgeMat} renderOrder={3} />
    </group>
  );
};

/* ------------------------------------------------------------------ translucent free-water layer over the forming mat */
const WNX = 420;
const WNZ = 30;
const WATER_END = DRY_LINE_X + 0.5;
export const WaterLayer: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {geom, mat, normal} = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const n = (WNX + 1) * (WNZ + 1);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i <= WNX; i++) for (let j = 0; j <= WNZ; j++) {
      const k = i * (WNZ + 1) + j;
      const x = lerp(WEB_START, WATER_END, i / WNX);
      uv[k * 2] = x / 1.4;
      uv[k * 2 + 1] = j / WNZ;
      if (i < WNX && j < WNZ) idx.push(k, k + 1, k + WNZ + 1, k + WNZ + 1, k + 1, k + WNZ + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const nm = makeRippleNormal(23);
    nm.repeat.set(1, 3);
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, transparent: true, roughness: 0.04, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(0.7, 0.7),
      envMapIntensity: 1.3, depthWrite: false, side: THREE.DoubleSide,
    });
    return {geom: g, mat: m, normal: nm};
  }, []);
  void mats;
  normal.offset.x = -(V * t) / 1.4;
  const pos = geom.attributes.position.array as Float32Array;
  const col = geom.attributes.color.array as Float32Array;
  for (let i = 0; i <= WNX; i++) {
    const x = lerp(WEB_START, WATER_END, i / WNX);
    const fade = 1 - smoothstep(DRY_LINE_X - 1.6, WATER_END, x);
    const depth = waterHeight(x) - sheetThickness(x);
    for (let j = 0; j <= WNZ; j++) {
      const z = lerp(-WEB_Z + 0.01, WEB_Z - 0.01, j / WNZ);
      const k = i * (WNZ + 1) + j;
      pos[k * 3] = x;
      pos[k * 3 + 1] = waterHeight(x) + rippleAt(x, z, t) + 0.004;
      pos[k * 3 + 2] = z;
      // tint deepens with depth; thin film near the dry line is nearly clear
      col[k * 4] = 0.78;
      col[k * 4 + 1] = 0.86;
      col[k * 4 + 2] = 0.84;
      col[k * 4 + 3] = fade * (0.22 + Math.min(0.36, depth * 3.6));
    }
  }
  geom.attributes.position.needsUpdate = true;
  geom.attributes.color.needsUpdate = true;
  geom.computeVertexNormals();
  return <mesh geometry={geom} material={mat} renderOrder={6} />;
};

/* ------------------------------------------------------------------ curled fibres, partially submerged, settling into the mat */
const FIB_VARIANTS = 6;
const N_FIB = 5400;
const FIB_X0 = BREAST_X + 0.12;
const FIB_X1 = DRY_LINE_X + 1.6;
const makeFibreGeometry = (seed: number) => {
  const r = mulberry32(seed);
  const pts: THREE.Vector3[] = [];
  let a = 0;
  let b = 0;
  const p = new THREE.Vector3(0, -0.5, 0);
  for (let i = 0; i < 6; i++) {
    pts.push(p.clone());
    a += (r() - 0.5) * 0.9;
    b += (r() - 0.5) * 0.9;
    p.add(new THREE.Vector3(Math.sin(a) * 0.2, 0.2, Math.sin(b) * 0.2));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.028, 4, false);
};
export const Fibres: React.FC<{t: number}> = ({t}) => {
  const {meshes, data} = useMemo(() => {
    const r = mulberry32(2024);
    const mat = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.5, envMapIntensity: 0.8, emissive: '#9c9890', emissiveIntensity: 0.55});
    const per = Math.ceil(N_FIB / FIB_VARIANTS);
    const meshes = Array.from({length: FIB_VARIANTS}, (_, v) => {
      const m = new THREE.InstancedMesh(makeFibreGeometry(500 + v * 17), mat, per);
      m.frustumCulled = false;
      m.castShadow = false;
      return m;
    });
    const data = Array.from({length: per * FIB_VARIANTS}, (_, i) => {
      const axis = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      const qRand = new THREE.Quaternion().setFromAxisAngle(axis, r() * Math.PI * 2);
      const yaw = (r() - 0.5) * 1.6; // machine-direction alignment bias
      const qFlat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, Math.PI / 2 + (r() - 0.5) * 0.25, 'YXZ'));
      const c = new THREE.Color().setHSL(0.1 + r() * 0.04, 0.12 + r() * 0.12, 0.84 + r() * 0.1);
      meshes[i % FIB_VARIANTS].setColorAt(Math.floor(i / FIB_VARIANTS), c);
      return {
        phase: r(), z: (r() * 2 - 1) * (WEB_Z - 0.04), len: 0.035 + r() * 0.07, hf: 0.05 + r() * 0.9,
        shift: (r() - 0.5) * 2.0, qRand, qFlat, tumble: (r() - 0.5) * 2.4, wob: r() * 6.28,
      };
    });
    meshes.forEach((m) => (m.instanceColor!.needsUpdate = true));
    return {meshes, data};
  }, []);

  const L = FIB_X1 - FIB_X0;
  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    const x = FIB_X0 + mod(d.phase * L + V * t, L);
    const s = smoothstep(BREAST_X + 0.3, DRY_LINE_X - 0.4, x + d.shift);
    const matTop = sheetThickness(x) - 0.0015;
    const ySusp = matTop + d.hf * (waterHeight(x) - matTop) + rippleAt(x, d.z, t) * 0.5 * d.hf;
    const y = lerp(ySusp, matTop, s);
    const z = d.z + (1 - s) * 0.025 * Math.sin(t * 1.9 + d.wob);
    tmpQ.setFromEuler(tmpE.set((1 - s) * d.tumble * t, 0, (1 - s) * d.tumble * 0.7 * t));
    tmpQ.premultiply(d.qRand);
    tmpQ2.copy(tmpQ).slerp(d.qFlat, s);
    // grow in at the slice, sink into the opaque mat downstream (never a pop)
    const grow = smoothstep(FIB_X0, FIB_X0 + 0.3, x) * (1 - smoothstep(FIB_X1 - 0.5, FIB_X1, x));
    const sc = d.len * grow + 1e-5;
    tmpS.set(sc, sc, sc);
    tmpP.set(x, y - (1 - grow) * 0.01, z);
    tmpM.compose(tmpP, tmpQ2, tmpS);
    meshes[i % FIB_VARIANTS].setMatrixAt(Math.floor(i / FIB_VARIANTS), tmpM);
  }
  meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} renderOrder={2} />
      ))}
    </group>
  );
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
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat, em.count);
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
    const born = smoothstep(0, 0.06, age);
    if (y < fy) {
      const tHit = (d.vy + Math.sqrt(Math.max(0, d.vy * d.vy + 2 * G * (d.y - fy)))) / G;
      const after = age - tHit;
      const k = after < 0.12 ? Math.sin((after / 0.12) * Math.PI) : 0;
      tmpP.set(d.x + d.vx * tHit, fy + 0.003, z);
      tmpQ.identity();
      tmpS.set(d.size * 2.2 * k + 1e-5, d.size * 0.2 * k + 1e-5, d.size * 2.2 * k + 1e-5);
    } else {
      tmpP.set(x, y, z);
      tmpQ.setFromUnitVectors(UP, tmpS.set(d.vx, vy, 0).normalize());
      const st = 1 + Math.min(3.2, speed * 0.45);
      tmpS.set(d.size * born, d.size * st * born, d.size * born);
    }
    tmpM.compose(tmpP, tmpQ, tmpS);
    mesh.setMatrixAt(i, tmpM);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} renderOrder={7} />;
};

/* ------------------------------------------------------------------ static image plates (L2 hybrid backdrop) */
// Loaded outside the canvas (see Root) so textures exist before the first WebGL frame.
export const PlateContext = React.createContext<Record<string, THREE.Texture>>({});
export const usePlate = (file: string) => React.useContext(PlateContext)[file];

export {makeWireTexture, makeFeltTexture, WIRE_Z, WIRE_LEN, COUCH_X, BREAST_X, TABLE_R, HEADBOX_X, PRESS_X, PRESS_R, FELT_T, upperPressCenterY, lowerPressCenterY, COLORS};
