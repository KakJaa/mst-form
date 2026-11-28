import React, {useMemo} from 'react';
import * as THREE from 'three';
import {makeCameraPath} from '../cameraPath';
import {useClock} from '../clock';
import {FilmStage, CameraRig, FilmPost} from '../Stage';
import {makeWood, makeBelt, makeMist} from '../textures';
import {makeRippleNormal, makePulpTexture, makeStreakTexture} from '../../scene/textures';
import {PathRibbon, linePts, arcPts, type P2} from '../PathRibbon';
import {mulberry32, smoothstep, lerp} from '../../rng';
import {useMaterials, rbox, usePlate, type Mats} from '../../scene/Machinery';

export const FROM = 390;
export const FRAMES = 240;

const R = 2.0; // digester inner radius
const Y0 = 0.6; // vessel bottom
const H = 6.2; // straight wall height
const LEVEL = Y0 + 4.9; // liquor level
const OPEN = 1.9; // radians of the front cutaway
const G = 9.8;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export const cam = makeCameraPath(
  [
    {f: 0, pos: [-5.4, 8.6, 7.2], look: [-1.4, 7.0, 0], fov: 42},
    {f: 85, pos: [-1.6, 5.4, 9.0], look: [0, 4.2, 0], fov: 40},
    {f: 165, pos: [1.0, 2.9, 6.6], look: [0.4, 2.2, 0], fov: 36},
    {f: FRAMES - 1, pos: [5.2, 2.9, 4.6], look: [4.0, 0.2, 0.0], fov: 38},
  ],
  0.1, false, false,
);

// cooking progress by depth: chips at the top, separated fibres near the bottom
const cook = (y: number) => 1 - smoothstep(Y0 + 1.0, LEVEL - 0.6, y);

/* vessel: shell with front cutaway, dome, orange cut edges (cutaway convention), flanges, legs */
const Vessel: React.FC<{mats: Mats}> = ({mats}) => {
  const a0 = Math.PI / 2 + OPEN / 2; // three cylinder theta 0 is +z; open window centred on +z
  const thetaStart = -Math.PI / 2 + OPEN / 2 + Math.PI / 2;
  const thetaLen = Math.PI * 2 - OPEN;
  void a0;
  const edgeX = (s: number) => Math.sin(s * OPEN / 2) * (R + 0.06);
  const edgeZ = Math.cos(OPEN / 2) * (R + 0.06);
  return (
    <group>
      <mesh position={[0, Y0 + H / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R + 0.12, R + 0.12, H, 96, 1, true, thetaStart, thetaLen]} />
        <meshStandardMaterial color="#d7dce0" metalness={0.85} roughness={0.32} side={THREE.DoubleSide} envMapIntensity={1.3} />
      </mesh>
      {/* inner wall darker (process side) */}
      <mesh position={[0, Y0 + H / 2, 0]}>
        <cylinderGeometry args={[R + 0.02, R + 0.02, H, 96, 1, true, thetaStart, thetaLen]} />
        <meshStandardMaterial color="#8a7a66" metalness={0.6} roughness={0.5} side={THREE.BackSide} />
      </mesh>
      {/* cut edges */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[edgeX(s), Y0 + H / 2, edgeZ]} rotation={[0, s * OPEN / 2, 0]}>
          <boxGeometry args={[0.1, H, 0.12]} />
          <meshStandardMaterial color="#e2742a" roughness={0.5} metalness={0.2} />
        </mesh>
      ))}
      {/* dome */}
      <mesh position={[0, Y0 + H, 0]} castShadow>
        <sphereGeometry args={[R + 0.12, 64, 24, Math.PI / 2 + OPEN / 2, thetaLen, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#d7dce0" metalness={0.85} roughness={0.32} side={THREE.DoubleSide} />
      </mesh>
      {/* bottom cone */}
      <mesh position={[0, Y0 - 0.5, 0]} rotation={[Math.PI, 0, 0]} castShadow>
        <cylinderGeometry args={[0.4, R + 0.12, 1.0, 64, 1, true]} />
        <meshStandardMaterial color="#cdd2d6" metalness={0.85} roughness={0.34} side={THREE.DoubleSide} />
      </mesh>
      {/* stiffening rings + bolts on the shell */}
      {[1.2, 2.8, 4.4, 6.0].map((y) => (
        <group key={y} position={[0, Y0 + y, 0]} rotation={[0, -(Math.PI / 2 + OPEN / 2), 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R + 0.15, 0.05, 8, 96, thetaLen]} />
            <meshStandardMaterial color="#b9bfc5" metalness={0.9} roughness={0.3} />
          </mesh>
        </group>
      ))}
      {/* top inlet + feed chute */}
      <mesh position={[-0.7, Y0 + H + 1.6, 0]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.5, 0.5, 1.0, 32, 1, true]} />
      </mesh>
      {/* legs */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return <mesh key={i} position={[Math.sin(a) * (R + 0.2), (Y0 - 1.0) / 2 + 0.2, Math.cos(a) * (R + 0.2) - (Math.cos(a) > 0 ? 0 : 0)]} geometry={rbox(0.28, Y0 + 1.0, 0.28, 0.04)} material={mats.blue} castShadow />;
      })}
    </group>
  );
};

/* amber cooking liquor: translucent volume, rippling surface; darkens as lignin dissolves */
const Liquor: React.FC<{t: number; local: number}> = ({t, local}) => {
  const ripple = useMemo(() => {
    const n = makeRippleNormal(31);
    n.repeat.set(3, 3);
    return n;
  }, []);
  ripple.offset.set(mod(t * 0.05, 1), mod(t * 0.08, 1));
  const dark = smoothstep(0, 8, local);
  const col = new THREE.Color('#e0a040').lerp(new THREE.Color('#b8661c'), dark * 0.5);
  const h = LEVEL - Y0;
  return (
    <group>
      <mesh position={[0, Y0 + h / 2, 0]} renderOrder={5}>
        <cylinderGeometry args={[R - 0.02, R - 0.02, h, 64, 1, false]} />
        <meshStandardMaterial color={col} transparent opacity={0.42} roughness={0.15} emissive={col} emissiveIntensity={0.35} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, LEVEL + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={6}>
        <circleGeometry args={[R - 0.02, 64]} />
        <meshStandardMaterial color="#f0c070" normalMap={ripple} normalScale={new THREE.Vector2(0.6, 0.6)} transparent opacity={0.55} roughness={0.05} metalness={0.1} depthWrite={false} envMapIntensity={1.5} />
      </mesh>
      {/* heated base glow (steam jacket) */}
      <mesh position={[0, Y0 + 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[R - 0.05, 64]} />
        <meshBasicMaterial color="#ffb050" transparent opacity={0.55 + 0.1 * Math.sin(t * 3)} toneMapped={false} />
      </mesh>
      <pointLight position={[0, Y0 + 1.2, 0.6]} intensity={14} distance={6} decay={1.6} color="#ffb35c" />
      <pointLight position={[0, Y0 + 3.6, 0.8]} intensity={8} distance={5} decay={1.6} color="#ffc27a" />
    </group>
  );
};

/* agitator: central shaft with helical flight paddles, rotating */
const Agitator: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const ang = 0.9 * t;
  return (
    <group rotation={[0, ang, 0]}>
      <mesh position={[0, Y0 + H / 2 + 0.5, 0]} material={mats.steelPlain} castShadow>
        <cylinderGeometry args={[0.12, 0.12, H + 1.5, 24]} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} position={[0, Y0 + 0.9 + i * 1.05, 0]} rotation={[0, i * 1.3, 0]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.85, 0, 0]} rotation={[s * 0.35, 0, 0]} geometry={rbox(1.4, 0.06, 0.32, 0.02)} material={mats.steelPlain} castShadow />
          ))}
        </group>
      ))}
    </group>
  );
};

/* chips swirling down through the digester, cooking into fibre bundles by depth */
const Charge: React.FC<{t: number}> = ({t}) => {
  const {chips, fibres, cData, fData} = useMemo(() => {
    const r = mulberry32(61);
    const chipMat = new THREE.MeshStandardMaterial({map: makeWood(45), roughness: 0.7});
    const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.02, 0.06), chipMat, 1400);
    const curve = (seed: number) => {
      const rr = mulberry32(seed);
      const pts = [new THREE.Vector3(0, -0.5, 0)];
      let a = 0;
      for (let i = 1; i < 6; i++) {
        a += (rr() - 0.5) * 1.2;
        pts.push(new THREE.Vector3(Math.sin(a) * 0.25, -0.5 + i * 0.2, Math.cos(a * 1.3) * 0.15));
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.035, 4);
    };
    const fibMat = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.6, emissive: '#6b5030', emissiveIntensity: 0.25});
    const fibres = new THREE.InstancedMesh(curve(7), fibMat, 2200);
    chips.frustumCulled = fibres.frustumCulled = false;
    const cData = Array.from({length: 1400}, () => ({u: r(), rad: 0.3 + Math.sqrt(r()) * (R - 0.5), ph: r() * 6.28, sw: 0.25 + r() * 0.35, rot: new THREE.Vector3(r() * 6, r() * 6, r() * 6), s: 0.7 + r() * 0.7, sh: (r() - 0.5) * 0.8}));
    const fData = Array.from({length: 2200}, () => ({u: r(), rad: 0.25 + Math.sqrt(r()) * (R - 0.4), ph: r() * 6.28, sw: 0.2 + r() * 0.3, rot: new THREE.Vector3(r() * 6, r() * 6, r() * 6), s: 0.08 + r() * 0.12, sh: (r() - 0.5) * 0.8, hue: r()}));
    return {chips, fibres, cData, fData};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const c = new THREE.Color();
  const raw = new THREE.Color('#f0d3a4');
  const ambered = new THREE.Color('#9c5f26');
  const span = LEVEL - Y0 - 0.25;
  const sink = 0.32; // descent speed
  cData.forEach((d, i) => {
    const y = LEVEL - 0.1 - mod(d.u * span + sink * t, span);
    const k = cook(y + d.sh);
    const ang = d.ph + d.sw * t * (1 + 0.5 * k);
    const s = d.s * (1 - smoothstep(0.55, 0.85, k));
    q.setFromEuler(e.set(d.rot.x + t * 0.6, d.rot.y + t * 0.4, d.rot.z));
    m.compose(sc.set(Math.cos(ang) * d.rad, y + 0.05 * Math.sin(t * 2 + d.ph), Math.sin(ang) * d.rad), q, new THREE.Vector3(s, s, s).addScalar(1e-5));
    chips.setMatrixAt(i, m);
    chips.setColorAt(i, c.copy(raw).lerp(ambered, smoothstep(0.1, 0.6, k)));
  });
  fData.forEach((d, i) => {
    const y = LEVEL - 0.1 - mod(d.u * span + sink * t, span);
    const k = cook(y + d.sh);
    const ang = d.ph + d.sw * t * 1.4;
    const s = d.s * smoothstep(0.45, 0.8, k) * 3;
    q.setFromEuler(e.set(d.rot.x + t * 0.9, d.rot.y + t * 0.5, d.rot.z + t * 0.3));
    m.compose(sc.set(Math.cos(ang) * d.rad, y, Math.sin(ang) * d.rad), q, new THREE.Vector3(s, s, s).addScalar(1e-5));
    fibres.setMatrixAt(i, m);
    fibres.setColorAt(i, c.setHSL(0.09 + d.hue * 0.03, 0.4, 0.68 + d.hue * 0.12));
  });
  chips.instanceMatrix.needsUpdate = fibres.instanceMatrix.needsUpdate = true;
  chips.instanceColor!.needsUpdate = fibres.instanceColor!.needsUpdate = true;
  return (
    <>
      <primitive object={chips} />
      <primitive object={fibres} />
    </>
  );
};

/* rising bubbles from the heated base (heat cue), independent and seeded */
const Bubbles: React.FC<{t: number}> = ({t}) => {
  const {mesh, data} = useMemo(() => {
    const r = mulberry32(71);
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({color: '#fff4dc', transparent: true, opacity: 0.32, roughness: 0.02, envMapIntensity: 2.5, depthWrite: false}), 260);
    mesh.frustumCulled = false;
    const data = Array.from({length: 260}, () => ({x: (r() - 0.5) * 2 * (R - 0.4), z: (r() - 0.5) * 2 * (R - 0.4), period: 2 + r() * 2.5, off: r() * 6, s: 0.012 + r() * 0.022, ph: r() * 6}));
    return {mesh, data};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  data.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const y = Y0 + 0.1 + (age / d.period) * (LEVEL - Y0 - 0.1);
    const s = d.s * (1 + age * 0.3) * (1 - smoothstep(0.92, 1, age / d.period));
    m.compose(new THREE.Vector3(d.x + 0.06 * Math.sin(age * 4 + d.ph), y, d.z), q, new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} renderOrder={7} />;
};

/* chips arriving from the belt, falling into the top inlet (continues scene 02 motion) */
const FeedIn: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {mesh, data, belt} = useMemo(() => {
    const r = mulberry32(83);
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.012, 0.04), new THREE.MeshStandardMaterial({map: makeWood(45), roughness: 0.7, color: '#fff3e2'}), 420);
    mesh.frustumCulled = false;
    const data = Array.from({length: 420}, () => ({x: -0.9 + (r() - 0.5) * 0.3, z: (r() - 0.5) * 0.4, vx: 0.9 + r() * 0.5, period: 0.55 + r() * 0.3, off: r() * 3, spin: new THREE.Vector3(r() * 10, r() * 10, r() * 10)}));
    return {mesh, data, belt: makeBelt(53)};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const top = Y0 + H + 2.4;
  data.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const y = top - 0.5 * G * age * age;
    q.setFromEuler(e.set(d.spin.x * age, d.spin.y * age, d.spin.z * age));
    m.compose(new THREE.Vector3(d.x + d.vx * age * 0.3, y, d.z), q, new THREE.Vector3(1, 1, 1).multiplyScalar(y > LEVEL ? 1 : 0.0001));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  const beltPts = useMemo<P2[]>(() => linePts([-9, Y0 + H + 1.2], [-1.0, Y0 + H + 2.5], 0.2), []);
  return (
    <group>
      <primitive object={mesh} />
      <PathRibbon pts={beltPts} halfZ={0.55} t={t} speed={1.4} tex={belt} uvScale={1.2} color="#9aa0a4" roughness={0.85} />
      <mesh position={[-5, Y0 + H + 1.75, 0.62]} rotation={[0, 0, 0.16]} geometry={rbox(8.3, 0.25, 0.06, 0.02)} material={mats.steelPlain} />
      <mesh position={[-5, Y0 + H + 1.75, -0.62]} rotation={[0, 0, 0.16]} geometry={rbox(8.3, 0.25, 0.06, 0.02)} material={mats.steelPlain} />
    </group>
  );
};

/* chemical inlet pipe with a visible translucent flow section; outlet pipe with pulp flow */
const Pipes: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {pulpTex, streak, flowPts} = useMemo(() => {
    const p = makePulpTexture(19);
    const s = makeStreakTexture(41);
    s.repeat.set(2, 1);
    const flow: P2[] = [...linePts([R + 0.2, Y0 + 0.25], [3.3, Y0 + 0.25], 0.1), ...arcPts(3.3, Y0 - 0.25, 0.5, Math.PI / 2, 0, 10), ...linePts([3.8, Y0 - 0.25], [3.85, -0.25], 0.1)];
    return {pulpTex: p, streak: s, flowPts: flow};
  }, []);
  streak.offset.y = mod(t * 1.5, 1);
  return (
    <group>
      {/* chemical (white liquor) inlet, left side */}
      <mesh position={[-R - 1.2, Y0 + 3.2, 0.6]} rotation={[0, 0, Math.PI / 2]} material={mats.steelPlain} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 2.4, 24]} />
      </mesh>
      <mesh position={[-R - 0.1, Y0 + 3.2, 0.6]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
        <cylinderGeometry args={[0.24, 0.24, 0.12, 24]} />
      </mesh>
      <mesh position={[-R - 2.4, Y0 + 3.2, 0.6]} geometry={rbox(0.4, 0.5, 0.4, 0.05)} material={mats.blue} />
      {/* outlet: open pulp flow from the bottom nozzle into the blow tank */}
      <mesh position={[R + 0.5, Y0 + 0.25, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.steelPlain} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 1.1, 32, 1, true]} />
      </mesh>
      <PathRibbon pts={flowPts} halfZ={0.3} t={t} speed={1.6} tex={pulpTex} uvScale={0.8} thickness={0.2} color="#ecd6a8" roughness={0.4} />
      {/* blow tank: open-topped, walls only, so the pulp surface is visible */}
      {[[4.3, -1.2], [4.3, 1.2]].map(([x, z]) => <mesh key={z} position={[x, -0.15, z]} geometry={rbox(2.6, 1.1, 0.08, 0.02)} material={mats.steelPlain} castShadow />)}
      {[3.0, 5.6].map((x) => <mesh key={x} position={[x, -0.15, 0]} geometry={rbox(0.08, 1.1, 2.4, 0.02)} material={mats.steelPlain} castShadow />)}
      <mesh position={[4.3, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 2.3]} />
        <meshStandardMaterial map={pulpTex} color="#e2c690" roughness={0.35} />
      </mesh>
    </group>
  );
};

const Steam: React.FC<{t: number}> = ({t}) => {
  const mist = useMemo(() => makeMist(49), []);
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const age = mod(t * 0.35 + i / 3, 1);
        return (
          <mesh key={i} position={[-0.7 + Math.sin(i) * 0.3, Y0 + H + 2.2 + age * 2.5, 0]} renderOrder={9}>
            <planeGeometry args={[2.0 + age * 2, 1.2 + age]} />
            <meshBasicMaterial map={mist} transparent opacity={0.5 * Math.sin(age * Math.PI)} depthWrite={false} color="#ffffff" />
          </mesh>
        );
      })}
    </group>
  );
};

const Hall: React.FC<{mats: Mats}> = ({mats}) => {
  const plate = usePlate('plate_pulp.jpg');
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.7, 0]} receiveShadow>
        <planeGeometry args={[60, 40]} />
        <meshStandardMaterial color="#7f8487" roughness={0.8} />
      </mesh>
      <mesh position={[6, 6, -18]}>
        <planeGeometry args={[40, 39]} />
        <meshBasicMaterial map={plate} fog={false} toneMapped={false} color="#dfe3e6" />
      </mesh>
      <mesh position={[-14, 6, -18]}>
        <planeGeometry args={[40, 39]} />
        <meshBasicMaterial map={plate} fog={false} toneMapped={false} color="#d6dade" />
      </mesh>
      {[-8, -4, 5, 9].map((x) => (
        <mesh key={x} position={[x, 5, -6]} geometry={rbox(0.45, 12, 0.45, 0.04)} material={mats.blue} />
      ))}
      {[3.2, 2.7].map((y) => (
        <mesh key={y} position={[0, y + 4, -4.5]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.035, 0.035, 30, 10]} />
        </mesh>
      ))}
      <mesh position={[0, 6.45, -4.9]} geometry={rbox(30, 0.14, 1.4, 0.03)} material={mats.steelDark} />
    </group>
  );
};

export const Pulp3D: React.FC = () => {
  const {frame, t, local} = useClock(FROM);
  const mats = useMaterials();
  return (
    <>
      <FilmStage preset="digester" shadowBox={[-10, 10, 12, -4]} keyTarget={[0, 2, 0]} />
      <CameraRig fn={cam} frame={frame} />
      <Hall mats={mats} />
      <Vessel mats={mats} />
      <Agitator t={t} mats={mats} />
      <Charge t={t} />
      <Bubbles t={t} />
      <Liquor t={t} local={local} />
      <FeedIn t={t} mats={mats} />
      <Pipes t={t} mats={mats} />
      <Steam t={t} />
      <FilmPost bloom={0.22} warm={1} />
    </>
  );
};
void lerp;
