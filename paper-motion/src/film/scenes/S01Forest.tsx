import React, {useMemo} from 'react';
import * as THREE from 'three';
import {makeCameraPath} from '../cameraPath';
import {useClock} from '../clock';
import {FilmStage, CameraRig, FilmPost} from '../Stage';
import {makeBark, makeLeaf, makeMist, makeShaft, makeGround, makeFir} from '../textures';
import {mulberry32, smoothstep} from '../../rng';
import {usePlate} from '../../scene/Machinery';

export const FROM = 0;
export const FRAMES = 180;
const TREE: [number, number, number] = [3.4, 0, -3.6];

export const cam = makeCameraPath(
  [
    {f: 0, pos: [-3.6, 3.3, 9.8], look: [-1.8, 1.8, -30], fov: 46},
    {f: 100, pos: [-1.0, 2.4, 4.6], look: [1.9, 2.1, -8], fov: 42},
    {f: FRAMES - 1, pos: [1.7, 1.45, -0.75], look: [3.05, 1.35, -3.0], fov: 38},
  ],
  0.1, true, false,
);

// hilltop: flat around the oak, dropping away into the valley beyond z < -6
export const hill = (x: number, z: number) => (z > -5 ? 0.08 * Math.sin(x * 0.7) * Math.cos(z * 0.5) : -Math.pow(-z - 5, 1.45) * 0.8 + 0.08 * Math.sin(x * 0.7)) - Math.max(0, Math.abs(x) - 14) * 0.25;

const wind = (t: number, x: number, z: number) => 0.6 * Math.sin(t * 0.9 + x * 0.3 + z * 0.2) + 0.4 * Math.sin(t * 2.3 + x * 0.7);

/* hero oak: lathe trunk with bark relief, tube limbs, leaf-cluster canopy */
const Oak: React.FC<{t: number}> = ({t}) => {
  const {trunk, limbs, bark, leafMesh, leafData} = useMemo(() => {
    const prof: THREE.Vector2[] = [];
    const R = (h: number) => 0.68 + 0.85 * Math.exp(-h / 0.6) - 0.02 * h;
    for (let i = 0; i <= 40; i++) {
      const h = (i / 40) * 7.2;
      prof.push(new THREE.Vector2(R(h), h));
    }
    const g = new THREE.LatheGeometry(prof, 96);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const d = 1 + 0.05 * Math.sin(a * 9 + y * 0.8) + 0.03 * Math.sin(a * 23 - y * 2.1) + (y < 1 ? 0.12 * Math.max(0, Math.sin(a * 5)) * (1 - y) : 0);
      p.setXYZ(i, x * d, y, z * d);
    }
    g.computeVertexNormals();
    const bark = makeBark(41);
    bark.map.repeat.set(3, 2.2);
    bark.normal.repeat.set(3, 2.2);
    const r = mulberry32(11);
    const limbDefs: {curve: THREE.CatmullRomCurve3; end: THREE.Vector3}[] = [];
    for (let i = 0; i < 6; i++) {
      const h = 3.8 + i * 0.55;
      const a = i * 2.1 + r() * 0.6;
      const len = 2.8 + r() * 1.6;
      const pts = [
        new THREE.Vector3(0, h, 0),
        new THREE.Vector3(Math.cos(a) * len * 0.4, h + 0.6, Math.sin(a) * len * 0.4),
        new THREE.Vector3(Math.cos(a) * len * 0.8, h + 1.3 + r() * 0.5, Math.sin(a) * len * 0.8),
        new THREE.Vector3(Math.cos(a) * len, h + 1.9 + r() * 0.6, Math.sin(a) * len),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      limbDefs.push({curve, end: pts[3]});
    }
    const limbs = limbDefs.map((l, i) => new THREE.TubeGeometry(l.curve, 20, 0.3 - i * 0.02, 10, false));
    // canopy clusters at limb ends + crown
    const centers = [...limbDefs.map((l) => l.end), new THREE.Vector3(0, 8.2, 0), new THREE.Vector3(0.8, 7.4, 0.9), new THREE.Vector3(-0.9, 7.6, -0.6)];
    const N = 7000;
    const leafTex = makeLeaf(47);
    const mat = new THREE.MeshStandardMaterial({map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, emissive: '#2f4a12', emissiveIntensity: 0.35});
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.34), mat, N);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    const data = Array.from({length: N}, (_, i) => {
      const c = centers[i % centers.length];
      const u = r() * Math.PI * 2;
      const v = Math.acos(2 * r() - 1);
      const rad = Math.cbrt(r()) * 2.0;
      const pos = new THREE.Vector3(c.x + Math.sin(v) * Math.cos(u) * rad * 1.3, c.y + Math.cos(v) * rad * 0.8, c.z + Math.sin(v) * Math.sin(u) * rad * 1.3);
      const col = new THREE.Color().setHSL(0.24 + r() * 0.07, 0.45 + r() * 0.25, 0.32 + r() * 0.2);
      mesh.setColorAt(i, col);
      return {pos, rot: new THREE.Euler(r() * 6.28, r() * 6.28, r() * 6.28), ph: r() * 6.28, w: 1.5 + r() * 2.5, s: 0.7 + r() * 0.7};
    });
    mesh.instanceColor!.needsUpdate = true;
    return {trunk: g, limbs, bark, leafMesh: mesh, leafData: data};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const pp = new THREE.Vector3();
  for (let i = 0; i < leafData.length; i++) {
    const d = leafData[i];
    const w = wind(t, d.pos.x, d.pos.z);
    e.set(d.rot.x + 0.35 * Math.sin(t * d.w + d.ph) * (0.6 + 0.4 * w), d.rot.y + 0.2 * w, d.rot.z + 0.25 * Math.sin(t * d.w * 0.7 + d.ph));
    q.setFromEuler(e);
    pp.set(d.pos.x + 0.04 * w + 0.015 * Math.sin(t * d.w + d.ph), d.pos.y + 0.012 * Math.sin(t * d.w * 1.3 + d.ph), d.pos.z + 0.03 * w);
    sc.setScalar(d.s);
    m.compose(pp, q, sc);
    leafMesh.setMatrixAt(i, m);
  }
  leafMesh.instanceMatrix.needsUpdate = true;
  const sway = 0.006 * Math.sin(t * 0.7);
  return (
    <group position={TREE} rotation={[sway, 0, sway * 0.6]}>
      <mesh geometry={trunk} castShadow receiveShadow>
        <meshStandardMaterial map={bark.map} normalMap={bark.normal} normalScale={new THREE.Vector2(2.6, 2.6)} roughness={0.86} color="#dccab6" />
      </mesh>
      {limbs.map((g, i) => (
        <mesh key={i} geometry={g} castShadow>
          <meshStandardMaterial map={bark.map} normalMap={bark.normal} roughness={0.92} color="#cbb8a4" />
        </mesh>
      ))}
      <primitive object={leafMesh} />
    </group>
  );
};

/* conifers on the slopes: crossed alpha fir cards (independent gentle sway) */
const ForestLayers: React.FC<{t: number}> = ({t}) => {
  const {cards, data} = useMemo(() => {
    const r = mulberry32(77);
    const g1 = new THREE.PlaneGeometry(1, 1);
    g1.translate(0, 0.5, 0);
    const g2 = g1.clone().rotateY(Math.PI / 2);
    const merged = new THREE.BufferGeometry();
    const pos = [...(g1.attributes.position.array as Float32Array), ...(g2.attributes.position.array as Float32Array)];
    const uv = [...(g1.attributes.uv.array as Float32Array), ...(g2.attributes.uv.array as Float32Array)];
    const nrm = [...(g1.attributes.normal.array as Float32Array), ...(g2.attributes.normal.array as Float32Array)];
    const idx = [...(g1.index!.array as Uint16Array), ...Array.from(g2.index!.array as Uint16Array, (v) => v + 4)];
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    merged.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({map: makeFir(61), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9});
    const cards = new THREE.InstancedMesh(merged, mat, 160);
    cards.castShadow = true;
    const data: {p: THREE.Vector3; h: number; yaw: number; ph: number}[] = [];
    for (let k = 0; k < 160; k++) {
      const side = k % 2 ? 1 : -1;
      const x = side * (6 + r() * 26) + (side > 0 ? 3.5 : -1.5);
      const z = -4 - r() * 30;
      if (side > 0 && x < 9 && z > -8) continue;
      if (side < 0 && x > -11 && z > -14) continue;
      const h = 5 + r() * 9;
      data.push({p: new THREE.Vector3(x, hill(x, z) - 0.2, z), h, yaw: r() * Math.PI, ph: r() * 6});
      cards.setColorAt(data.length - 1, new THREE.Color().setHSL(0.33 + r() * 0.05, 0.3, 0.55 + r() * 0.2));
    }
    cards.count = data.length;
    cards.instanceColor!.needsUpdate = true;
    return {cards, data};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  data.forEach((d, i) => {
    q.setFromEuler(e.set(0.012 * Math.sin(t * 0.8 + d.ph), d.yaw, 0.018 * Math.sin(t * 0.6 + d.ph)));
    m.compose(d.p, q, new THREE.Vector3(d.h * 0.55, d.h, d.h * 0.55));
    cards.setMatrixAt(i, m);
  });
  cards.instanceMatrix.needsUpdate = true;
  return <primitive object={cards} />;
};

/* foreground ferns and grass tufts (independent sway) */
const Undergrowth: React.FC<{t: number}> = ({t}) => {
  const {ferns, fernData} = useMemo(() => {
    const r = mulberry32(91);
    const g = new THREE.PlaneGeometry(0.22, 1.1, 1, 10);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.55;
      p.setXYZ(i, p.getX(i) * (1 - y * 0.6), y, -0.35 * y * y);
    }
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({map: makeLeaf(93, '#3f7a2a'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7, emissive: '#1f3a0c', emissiveIntensity: 0.3});
    const ferns = new THREE.InstancedMesh(g, mat, 520);
    ferns.frustumCulled = false;
    const fernData = Array.from({length: 520}, (_, i) => {
      void i;
      const cluster = Math.floor(i / 13);
      const cr = mulberry32(300 + cluster);
      const cx = TREE[0] + (cr() - 0.5) * 9;
      const cz = TREE[2] + 1 + cr() * 5;
      const a = r() * Math.PI * 2;
      ferns.setColorAt(i, new THREE.Color().setHSL(0.27 + r() * 0.05, 0.5, 0.35 + r() * 0.15));
      return {p: new THREE.Vector3(cx, hill(cx, cz), cz), yaw: a, tilt: 0.5 + r() * 0.5, s: 0.4 + r() * 0.45, ph: r() * 6};
    });
    ferns.instanceColor!.needsUpdate = true;
    return {ferns, fernData};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  fernData.forEach((d, i) => {
    q.setFromEuler(e.set(d.tilt + 0.06 * Math.sin(t * 1.7 + d.ph), d.yaw, 0.04 * Math.sin(t * 2.1 + d.ph), 'YXZ'));
    m.compose(d.p, q, new THREE.Vector3(d.s, d.s, d.s));
    ferns.setMatrixAt(i, m);
  });
  ferns.instanceMatrix.needsUpdate = true;
  return <primitive object={ferns} />;
};

const FallingLeaves: React.FC<{t: number}> = ({t}) => {
  const {mesh, data} = useMemo(() => {
    const r = mulberry32(123);
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshStandardMaterial({map: makeLeaf(129, '#7a9a2a'), alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#3a3a10', emissiveIntensity: 0.3}), 70);
    mesh.frustumCulled = false;
    const data = Array.from({length: 70}, () => ({x: TREE[0] + (r() - 0.6) * 7, z: TREE[2] + (r() - 0.2) * 6, period: 5 + r() * 4, off: r() * 9, ph: r() * 6, spin: 1 + r() * 3}));
    return {mesh, data};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  data.forEach((d, i) => {
    const age = (((t + d.off) % d.period) + d.period) % d.period;
    const y = 7.5 - age * (7.5 / d.period);
    q.setFromEuler(e.set(age * d.spin + d.ph, age * d.spin * 0.6, Math.sin(age * 3 + d.ph)));
    const p = new THREE.Vector3(d.x + 0.5 * Math.sin(age * 1.3 + d.ph) + age * 0.25, y, d.z + 0.3 * Math.cos(age * 1.1 + d.ph));
    const s = smoothstep(0, 0.4, age) * (1 - smoothstep(d.period - 0.4, d.period, age));
    m.compose(p, q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

const Atmosphere: React.FC<{t: number}> = ({t}) => {
  const {mist, shaft} = useMemo(() => ({mist: makeMist(49), shaft: makeShaft()}), []);
  const mists = [
    {z: -40, y: -12, w: 80, h: 6, sp: 0.18, o: 0.22},
    {z: -70, y: -18, w: 130, h: 9, sp: -0.12, o: 0.25},
    {z: -110, y: -24, w: 200, h: 12, sp: 0.08, o: 0.28},
  ];
  return (
    <group>
      {mists.map((m, i) => (
        <mesh key={i} position={[((t * m.sp * 3) % 20) - 4 + i * 3, m.y, m.z]} renderOrder={10}>
          <planeGeometry args={[m.w, m.h]} />
          <meshBasicMaterial map={mist} transparent opacity={m.o} depthWrite={false} color="#fff1dc" fog={false} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={`s${i}`} position={[TREE[0] - 2.5 + i * 1.3, 5.2, TREE[2] + 0.5 - i * 0.6]} rotation={[0, 0.3, -0.65]} renderOrder={11}>
          <planeGeometry args={[0.7 + (i % 2) * 0.5, 11]} />
          <meshBasicMaterial map={shaft} transparent opacity={0.09 + 0.05 * Math.sin(t * 0.6 + i * 1.7)} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
      ))}
    </group>
  );
};

const Hill: React.FC<{map: THREE.Texture}> = ({map}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(90, 60, 120, 90);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, hill(p.getX(i), p.getZ(i) - 10) );
    g.translate(0, 0, -10);
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial map={map} roughness={0.95} color="#a9be8c" />
    </mesh>
  );
};

const Plate: React.FC<{file: string; z: number; y: number; w: number; h: number; x?: number; tint?: string}> = ({file, z, y, w, h, x = 0, tint = '#ffffff'}) => {
  const tx = usePlate(file);
  return (
    <mesh position={[x, y, z]} renderOrder={-1}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tx} fog={false} toneMapped={false} transparent={file.endsWith('.png')} depthWrite={false} color={tint} />
    </mesh>
  );
};

export const Forest3D: React.FC = () => {
  const {frame, t} = useClock(FROM);
  const ground = useMemo(() => makeGround(51), []);
  return (
    <>
      <FilmStage preset="forest" shadowBox={[-10, 10, 10, -6]} keyTarget={TREE} />
      <CameraRig fn={cam} frame={frame} />
      {/* L2 hybrid depth layers from keyframe 01 (sky/sun, valley, near canopy) for real parallax */}
      <Plate file="forest_sky.png" z={-230} y={62} w={440} h={279} x={-40} tint="#f4efe6" />
      <Plate file="forest_mid.png" z={-130} y={-17} w={360} h={110} x={10} tint="#eef0e6" />
      <Hill map={ground} />
      <ForestLayers t={t} />
      <Oak t={t} />
      <Undergrowth t={t} />
      <FallingLeaves t={t} />
      <Atmosphere t={t} />
      <FilmPost bloom={0.3} warm={1} />
    </>
  );
};
