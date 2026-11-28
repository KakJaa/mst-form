import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {makeCameraPath} from '../cameraPath';
import {useClock} from '../clock';
import {FilmStage, CameraRig, FilmPost} from '../Stage';
import {makePerforated} from '../textures';
import {makeRippleNormal, makePulpTexture, makeStreakTexture} from '../../scene/textures';
import {PathRibbon, linePts, type P2} from '../PathRibbon';
import {mulberry32, smoothstep} from '../../rng';
import {useMaterials, rbox, usePlate, type Mats} from '../../scene/Machinery';

export const FROM = 630;
export const FRAMES = 210;

const WATER_Y = -0.35;
const SCREEN_A: P2 = [-3.2, 1.55];
const SCREEN_B: P2 = [3.0, 0.35];
const DRUM: [number, number, number] = [-1.2, 2.55, -1.1];
const G = 9.8;
const mod = (a: number, b: number) => ((a % b) + b) % b;
const screenY = (x: number) => SCREEN_A[1] + ((x - SCREEN_A[0]) / (SCREEN_B[0] - SCREEN_A[0])) * (SCREEN_B[1] - SCREEN_A[1]);

export const cam = makeCameraPath(
  [
    {f: 0, pos: [-6.4, 3.4, 6.6], look: [-0.6, 1.2, 0], fov: 42},
    {f: 80, pos: [-1.2, 2.3, 4.6], look: [0.9, 0.7, 0], fov: 40},
    {f: 145, pos: [2.2, 0.55, 2.6], look: [2.8, -0.7, 0.1], fov: 38},
    {f: FRAMES - 1, pos: [2.9, -1.05, 1.0], look: [3.2, -1.15, -0.8], fov: 40},
  ],
  0.1, false, false,
);

/* underwater look: when the camera dips below the water, fog and background turn to clear cool water */
const Underwater: React.FC<{frame: number}> = ({frame}) => {
  const {scene} = useThree();
  const y = cam(frame).pos.y;
  const k = smoothstep(WATER_Y + 0.05, WATER_Y - 0.25, y);
  const fog = scene.fog as THREE.Fog;
  if (fog) {
    fog.color.set('#c6d4dc').lerp(new THREE.Color('#2f7b93'), k);
    fog.near = 12 * (1 - k) + 0.2 * k;
    fog.far = 42 * (1 - k) + 4.5 * k;
  }
  (scene.background as THREE.Color)?.set?.('#c6d4dc');
  if (k > 0) (scene.background as THREE.Color).lerp(new THREE.Color('#2f7b93'), k);
  return null;
};

/* inclined perforated screen with the slurry sheet flowing over it (brightening = bleaching cue) */
const Screen: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {perf, pulp, streak, pts} = useMemo(() => {
    const p = makePerforated();
    p.repeat.set(30, 8);
    const pu = makePulpTexture(23);
    const st = makeStreakTexture(51);
    st.repeat.set(3, 1);
    return {perf: p, pulp: pu, streak: st, pts: linePts(SCREEN_A, SCREEN_B, 0.1)};
  }, []);
  const len = Math.hypot(SCREEN_B[0] - SCREEN_A[0], SCREEN_B[1] - SCREEN_A[1]);
  const ang = Math.atan2(SCREEN_B[1] - SCREEN_A[1], SCREEN_B[0] - SCREEN_A[0]);
  const slurryPts = useMemo<P2[]>(() => pts.map(([x, y]) => [x, y + 0.045]), [pts]);
  return (
    <group>
      <mesh position={[(SCREEN_A[0] + SCREEN_B[0]) / 2, (SCREEN_A[1] + SCREEN_B[1]) / 2, 0]} rotation={[0, 0, ang]}>
        <boxGeometry args={[len, 0.03, 2.2]} />
        <meshStandardMaterial map={perf} alphaTest={0.5} metalness={0.85} roughness={0.32} color="#dfe4e8" side={THREE.DoubleSide} envMapIntensity={1.4} />
      </mesh>
      {/* slurry sheet: two scrolling layers (fibre texture + white water streaks) */}
      <PathRibbon pts={slurryPts} halfZ={0.95} t={t} speed={1.8} tex={pulp} uvScale={1.0} color="#efe8da" roughness={0.25} />
      <group position={[0, 0.02, 0]}>
        <PathRibbon pts={slurryPts} halfZ={0.98} t={t} speed={2.6} tex={streak} uvScale={1.4} color="#ffffff" roughness={0.05} />
      </group>
      {[-1.15, 1.15].map((z) => (
        <mesh key={z} position={[(SCREEN_A[0] + SCREEN_B[0]) / 2, (SCREEN_A[1] + SCREEN_B[1]) / 2 + 0.08, z]} rotation={[0, 0, ang]} geometry={rbox(len + 0.2, 0.32, 0.08, 0.02)} material={mats.steelPlain} castShadow />
      ))}
      {[-2.6, 0].map((x) => (
        <mesh key={x} position={[x, (screenY(x) + WATER_Y) / 2 - 0.4, 1.2]} geometry={rbox(0.16, screenY(x) - WATER_Y + 0.6, 0.16, 0.03)} material={mats.blue} castShadow />
      ))}
      {/* inlet box (pulp from scene 03) */}
      <mesh position={[SCREEN_A[0] - 0.5, SCREEN_A[1] + 0.35, 0]} geometry={rbox(1.0, 0.8, 2.3, 0.05)} material={mats.steelPlain} castShadow />
      <mesh position={[SCREEN_A[0] - 1.6, SCREEN_A[1] + 0.5, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.3, 0.3, 1.4, 32]} />
      </mesh>
    </group>
  );
};

/* water draining through the screen: seeded drops + streak curtains into the tank */
const Drain: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {mesh, data, curtains} = useMemo(() => {
    const r = mulberry32(97);
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mats.water, 900);
    mesh.frustumCulled = false;
    const data = Array.from({length: 900}, () => {
      const x = SCREEN_A[0] + 0.3 + Math.pow(r(), 1.4) * (SCREEN_B[0] - SCREEN_A[0] - 0.4);
      return {x, z: (r() - 0.5) * 1.9, y: screenY(x) - 0.03, vx: 0.4 + r() * 0.4, period: 0.4 + r() * 0.6, off: r() * 5, s: 0.006 + r() * 0.008};
    });
    const tex = makeStreakTexture(61);
    const curtains = Array.from({length: 14}, (_, i) => {
      const x = SCREEN_A[0] + 0.6 + i * 0.42;
      const tx = tex.clone();
      tx.repeat.set(1.5, 0.7);
      tx.offset.x = r();
      return {x, h: screenY(x) - WATER_Y, tx, op: 0.55 - i * 0.025, z: (r() - 0.5) * 0.6, w: 0.9 + r() * 0.6};
    });
    return {mesh, data, curtains};
  }, [mats.water]);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  data.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const y = d.y - 0.5 * G * age * age;
    const k = y > WATER_Y ? 1 : 0;
    m.compose(new THREE.Vector3(d.x + d.vx * age, y, d.z), q, new THREE.Vector3(d.s, d.s * (1 + age * 6), d.s).multiplyScalar(k + 1e-4));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return (
    <group>
      <primitive object={mesh} renderOrder={7} />
      {curtains.map((c, i) => {
        c.tx.offset.y = mod(t * 1.8 + i * 0.1, 1);
        return (
          <mesh key={i} position={[c.x, WATER_Y + c.h / 2 - 0.04, c.z]} rotation={[0, Math.PI / 2, 0]} renderOrder={7}>
            <planeGeometry args={[c.w, c.h]} />
            <meshStandardMaterial map={c.tx} transparent opacity={c.op} depthWrite={false} roughness={0.03} color="#e6f4ff" side={THREE.DoubleSide} envMapIntensity={1.6} />
          </mesh>
        );
      })}
    </group>
  );
};

/* tank of cool clear water (illustrative colour) with rippled surface, visible from above and below */
const Tank: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const ripple = useMemo(() => {
    const n = makeRippleNormal(77);
    n.repeat.set(5, 3);
    return n;
  }, []);
  ripple.offset.set(mod(t * 0.07, 1), mod(t * 0.11, 1));
  return (
    <group>
      <mesh position={[0.5, WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <planeGeometry args={[9.4, 4.4]} />
        <meshStandardMaterial color="#5aa6c0" normalMap={ripple} normalScale={new THREE.Vector2(0.7, 0.7)} transparent opacity={0.72} roughness={0.04} metalness={0.05} envMapIntensity={1.6} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* walls: back + ends; front wall is glass-like (cutaway) */}
      <mesh position={[0.5, -1.3, -2.25]} geometry={rbox(9.6, 2.1, 0.1, 0.02)} material={mats.steelPlain} receiveShadow />
      {[-4.3, 5.3].map((x) => <mesh key={x} position={[x, -1.3, 0]} geometry={rbox(0.1, 2.1, 4.6, 0.02)} material={mats.steelPlain} />)}
      <mesh position={[0.5, -2.35, 0]} geometry={rbox(9.6, 0.1, 4.6, 0.02)} material={mats.steelDark} receiveShadow />
      <mesh position={[0.5, -0.27, 2.25]} geometry={rbox(9.6, 0.14, 0.1, 0.02)} material={mats.yellow} />
    </group>
  );
};

/* rotating drum screen (axis Z) behind: rejects (dark shives) tumble out into a reject chute */
const DrumScreen: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {perf, rej, rejData} = useMemo(() => {
    const p = makePerforated();
    p.repeat.set(16, 5);
    const r = mulberry32(131);
    const rej = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.025, 0.035), new THREE.MeshStandardMaterial({color: '#5d4630', roughness: 0.85}), 160);
    rej.frustumCulled = false;
    const rejData = Array.from({length: 160}, () => ({z: (r() - 0.5) * 1.6, period: 0.8 + r() * 0.6, off: r() * 4, vx: -0.6 - r() * 0.8, vy: 0.2 + r() * 0.6, spin: new THREE.Vector3(r() * 10, r() * 10, r() * 10)}));
    return {perf: p, rej, rejData};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  rejData.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const x = DRUM[0] - 1.25 + d.vx * age;
    const y = DRUM[1] - 0.5 + d.vy * age - 0.5 * G * age * age;
    q.setFromEuler(e.set(d.spin.x * age, d.spin.y * age, d.spin.z * age));
    m.compose(new THREE.Vector3(x, y, DRUM[2] + d.z), q, new THREE.Vector3(1, 1, 1).multiplyScalar(y > 0.2 ? 1 : 1e-4));
    rej.setMatrixAt(i, m);
  });
  rej.instanceMatrix.needsUpdate = true;
  return (
    <group>
      <group position={DRUM} rotation={[0, 0, 0.6 * t]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[1.1, 1.1, 2.0, 64, 1, true]} />
          <meshStandardMaterial map={perf} alphaTest={0.5} metalness={0.85} roughness={0.35} color="#d3d8dc" side={THREE.DoubleSide} envMapIntensity={1.3} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, 0, s * 1.0]} material={mats.steelPlain}>
            <torusGeometry args={[1.12, 0.07, 10, 64]} />
          </mesh>
        ))}
        {Array.from({length: 6}, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return <mesh key={i} position={[Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0]} rotation={[0, 0, a]} geometry={rbox(0.12, 0.06, 1.95, 0.01)} material={mats.steelDark} />;
        })}
      </group>
      {[-1, 1].map((sx) => <mesh key={sx} position={[DRUM[0] + sx * 1.0, (DRUM[1] - 1.1 + 0.2) / 2, DRUM[2] - 1.3]} geometry={rbox(0.18, DRUM[1] - 0.9, 0.18, 0.03)} material={mats.blue} castShadow />)}
      {/* reject chute + bin */}
      <mesh position={[DRUM[0] - 2.2, 0.1, DRUM[2]]} geometry={rbox(1.0, 0.6, 1.8, 0.04)} material={mats.steelDark} castShadow />
      <primitive object={rej} />
    </group>
  );
};

/* underwater macro: individual cellulose fibres drifting with bubbles (transition via fibres) */
const Macro: React.FC<{t: number}> = ({t}) => {
  const {meshes, data, bubbles, bData} = useMemo(() => {
    const r = mulberry32(151);
    const mk = (seed: number) => {
      const rr = mulberry32(seed);
      const pts = [new THREE.Vector3(0, -0.5, 0)];
      let a = 0;
      for (let i = 1; i < 7; i++) {
        a += (rr() - 0.5) * 0.9;
        pts.push(new THREE.Vector3(Math.sin(a) * 0.12, -0.5 + i * 0.16, Math.cos(a * 1.7) * 0.08));
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 6);
    };
    const mat = new THREE.MeshStandardMaterial({color: '#f4fbff', roughness: 0.35, transparent: true, opacity: 0.88, emissive: '#5a8aa0', emissiveIntensity: 0.25});
    const meshes = [0, 1, 2, 3].map((v) => {
      const im = new THREE.InstancedMesh(mk(170 + v * 7), mat, 90);
      im.frustumCulled = false;
      return im;
    });
    const data = Array.from({length: 360}, () => ({p: new THREE.Vector3(2.2 + r() * 2.2, WATER_Y - 0.3 - r() * 1.6, -1.8 + r() * 2.6), rot: new THREE.Vector3(r() * 6, r() * 6, r() * 6), s: 0.25 + r() * 0.45, ph: r() * 6, dr: new THREE.Vector3((r() - 0.5) * 0.05, (r() - 0.5) * 0.03, (r() - 0.5) * 0.05)}));
    const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshStandardMaterial({color: '#ffffff', transparent: true, opacity: 0.35, roughness: 0.02, envMapIntensity: 2.5, depthWrite: false}), 120);
    bubbles.frustumCulled = false;
    const bData = Array.from({length: 120}, () => ({x: 2.2 + r() * 2.2, z: -1.8 + r() * 2.6, period: 2 + r() * 3, off: r() * 5, s: 0.008 + r() * 0.03}));
    return {meshes, data, bubbles, bData};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  data.forEach((d, i) => {
    q.setFromEuler(e.set(d.rot.x + 0.15 * Math.sin(t * 0.5 + d.ph), d.rot.y + 0.1 * t, d.rot.z));
    const p = d.p.clone().addScaledVector(d.dr, Math.sin(t * 0.4 + d.ph) * 4);
    m.compose(p, q, new THREE.Vector3(d.s, d.s, d.s));
    meshes[i % 4].setMatrixAt(Math.floor(i / 4), m);
  });
  meshes.forEach((im) => (im.instanceMatrix.needsUpdate = true));
  bData.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const y = WATER_Y - 2.0 + (age / d.period) * 1.9;
    m.compose(new THREE.Vector3(d.x + 0.03 * Math.sin(age * 5), y, d.z), q.identity(), new THREE.Vector3(d.s, d.s, d.s));
    bubbles.setMatrixAt(i, m);
  });
  bubbles.instanceMatrix.needsUpdate = true;
  return (
    <group>
      {meshes.map((im, i) => <primitive key={i} object={im} />)}
      <primitive object={bubbles} renderOrder={8} />
    </group>
  );
};

const Hall: React.FC<{mats: Mats}> = ({mats}) => {
  const plate = usePlate('plate_clean.jpg');
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.4, 0]} receiveShadow>
        <planeGeometry args={[60, 40]} />
        <meshStandardMaterial color="#7d8487" roughness={0.8} />
      </mesh>
      <mesh position={[2, 5, -18]}>
        <planeGeometry args={[70, 25]} />
        <meshBasicMaterial map={plate} fog={false} toneMapped={false} color="#dfe6ea" />
      </mesh>
      {[-8, -3, 6, 10].map((x) => <mesh key={x} position={[x, 3, -6]} geometry={rbox(0.45, 11, 0.45, 0.04)} material={mats.blue} />)}
      {[4.2, 3.7].map((y) => (
        <mesh key={y} position={[1, y, -4.6]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.035, 0.035, 30, 10]} />
        </mesh>
      ))}
      <mesh position={[1, 3.15, -5.0]} geometry={rbox(30, 0.14, 1.4, 0.03)} material={mats.steelDark} />
    </group>
  );
};

export const Cleaning3D: React.FC = () => {
  const {frame, t} = useClock(FROM);
  const mats = useMaterials();
  return (
    <>
      <FilmStage preset="cool" shadowBox={[-10, 10, 8, -6]} keyTarget={[0, 0, 0]} />
      <Underwater frame={frame} />
      <CameraRig fn={cam} frame={frame} />
      <Hall mats={mats} />
      <Tank t={t} mats={mats} />
      <Screen t={t} mats={mats} />
      <Drain t={t} mats={mats} />
      <DrumScreen t={t} mats={mats} />
      <Macro t={t} />
      <FilmPost bloom={0.2} />
    </>
  );
};
