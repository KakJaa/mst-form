import React, {useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {makeCameraPath} from '../cameraPath';
import {useClock} from '../clock';
import {FilmStage, CameraRig, FilmPost} from '../Stage';
import {makeBark, makeEndGrain, makeWood, makeBelt, makePerforated} from '../textures';
import {PathRibbon, linePts, arcPts, type P2} from '../PathRibbon';
import {mulberry32, smoothstep} from '../../rng';
import {useMaterials, rbox, usePlate, type Mats} from '../../scene/Machinery';

export const FROM = 180;
export const FRAMES = 210;

const VL = 1.25; // log feed speed
const VB = 1.4; // chip belt speed
const DRUM_X0 = -4.2;
const DRUM_X1 = 0.8;
const DRUM_R = 1.45;
const DRUM_Y = 1.25;
const LOG_Y = 0.62; // log axis height on the infeed / through the drum
const DEBARK_X = -1.4; // bark is gone beyond this x (inside the drum)
const CHIP_X = 6.4; // chipper disc plane
const BELT0: P2 = [7.4, 0.55];
const BELT1: P2 = [19, 0.95];
const G = 9.8;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export const cam = makeCameraPath(
  [
    {f: 0, pos: [-9.2, 2.6, 6.4], look: [-3.0, 0.9, 0], fov: 42},
    {f: 80, pos: [-3.6, 2.4, 6.6], look: [0.8, 1.0, 0], fov: 40},
    {f: 140, pos: [3.6, 2.3, 5.4], look: [7.0, 1.2, 0], fov: 40},
    {f: FRAMES - 1, pos: [10.2, 1.9, 4.0], look: [14.0, 0.75, 0], fov: 38},
  ],
  0.1, true, false,
);

/* logs: bark shell clipped at DEBARK_X (bark only before it), light wood core always present */
const Logs: React.FC<{t: number}> = ({t}) => {
  const {logs, barkMat, woodMat, endMat} = useMemo(() => {
    const r = mulberry32(5);
    const bark = makeBark(41);
    bark.map.repeat.set(2, 1);
    bark.normal.repeat.set(2, 1);
    const clip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), DEBARK_X);
    const barkMat = new THREE.MeshStandardMaterial({map: bark.map, normalMap: bark.normal, normalScale: new THREE.Vector2(2, 2), roughness: 0.9, color: '#d8c4ae', clippingPlanes: [clip]});
    const woodMat = new THREE.MeshStandardMaterial({map: makeWood(45), roughness: 0.7, color: '#f2dcc0'});
    const endMat = new THREE.MeshStandardMaterial({map: makeEndGrain(43), roughness: 0.75});
    const logs = Array.from({length: 8}, () => ({r: 0.24 + r() * 0.12, len: 2.0 + r() * 0.5, rot: r() * 6.28, wob: r() * 6.28}));
    return {logs, barkMat, woodMat, endMat};
  }, []);
  const x0 = -15.5;
  const L = CHIP_X + 0.6 - x0;
  return (
    <group>
      {logs.map((lg, i) => {
        const x = x0 + mod((i / logs.length) * L + VL * t, L);
        // logs disappear into the chipper housing (consumed at the disc)
        const vis = x - lg.len / 2 < CHIP_X;
        const roll = (VL * t) / lg.r * 0.15 + lg.rot;
        const inDrum = x > DRUM_X0 && x < DRUM_X1;
        const tumble = inDrum ? 0.12 * Math.sin(t * 3 + lg.wob) : 0;
        return (
          <group key={i} position={[x, LOG_Y + lg.r - 0.3 + (inDrum ? 0.15 * Math.sin(t * 2.2 + lg.wob) : 0), tumble]} rotation={[roll, 0, Math.PI / 2]} visible={vis}>
            <mesh material={woodMat} castShadow>
              <cylinderGeometry args={[lg.r * 0.95, lg.r * 0.95, lg.len, 28]} />
            </mesh>
            <mesh material={barkMat} castShadow>
              <cylinderGeometry args={[lg.r, lg.r * 1.02, lg.len * 0.995, 28, 1, true]} />
            </mesh>
            {[1, -1].map((s) => (
              <mesh key={s} position={[0, (s * lg.len) / 2, 0]} rotation={[s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0]} material={endMat}>
                <circleGeometry args={[lg.r * 0.95, 28]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
};

/* rotating debarking drum (axis X): perforated shell, internal lifter ribs, yellow end rings, trunnions */
const Drum: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const perf = useMemo(() => {
    const p = makePerforated();
    p.repeat.set(10, 4);
    return p;
  }, []);
  const ang = -0.9 * t;
  const len = DRUM_X1 - DRUM_X0;
  const cx = (DRUM_X0 + DRUM_X1) / 2;
  return (
    <group position={[cx, DRUM_Y, 0]}>
      <group rotation={[ang, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[DRUM_R, DRUM_R, len, 64, 1, true]} />
          <meshStandardMaterial map={perf} alphaTest={0.5} metalness={0.85} roughness={0.38} color="#c9ced3" side={THREE.DoubleSide} envMapIntensity={1.3} />
        </mesh>
        {Array.from({length: 10}, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <mesh key={i} position={[0, Math.cos(a) * (DRUM_R - 0.09), Math.sin(a) * (DRUM_R - 0.09)]} rotation={[a, 0, 0]} geometry={rbox(len - 0.1, 0.16, 0.08, 0.02)} material={mats.steelDark} />;
        })}
        {[-1, 1].map((s) => (
          <group key={s} position={[(s * len) / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <mesh material={mats.yellow} castShadow>
              <torusGeometry args={[DRUM_R + 0.06, 0.13, 12, 64]} />
            </mesh>
            {Array.from({length: 12}, (_, i) => {
              const a = (i / 12) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(a) * (DRUM_R + 0.06), Math.sin(a) * (DRUM_R + 0.06), s * 0.12]} rotation={[Math.PI / 2, 0, 0]} material={mats.bolt}>
                  <cylinderGeometry args={[0.035, 0.035, 0.05, 6]} />
                </mesh>
              );
            })}
          </group>
        ))}
        {/* riding rings */}
        {[-len / 4, len / 4].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.steelPlain}>
            <torusGeometry args={[DRUM_R + 0.05, 0.07, 10, 64]} />
          </mesh>
        ))}
      </group>
      {/* trunnion rollers and frame (static frame, rollers spin opposite) */}
      {[-len / 4, len / 4].map((x) =>
        [-1, 1].map((s) => (
          <group key={`${x}${s}`} position={[x, -DRUM_R * 0.78, s * DRUM_R * 0.66]} rotation={[-ang * (DRUM_R / 0.3), 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} material={mats.steelPlain}>
              <cylinderGeometry args={[0.3, 0.3, 0.3, 32]} />
            </mesh>
          </group>
        )),
      )}
      <mesh position={[0, -DRUM_R - 0.35, 0]} geometry={rbox(len + 0.6, 0.3, 2.6, 0.04)} material={mats.blue} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (len / 2 + 0.1), -0.55, 1.75]} geometry={rbox(0.3, 1.4, 0.3, 0.04)} material={mats.yellow} />
      ))}
      <mesh position={[len / 2 - 0.6, DRUM_R + 0.55, -0.9]} geometry={rbox(0.9, 0.7, 0.8, 0.05)} material={mats.blue} />
    </group>
  );
};

/* bark strips falling out of the drum perforations into the bark chute (seeded, independent) */
const BarkFall: React.FC<{t: number}> = ({t}) => {
  const {mesh, data} = useMemo(() => {
    const r = mulberry32(17);
    const g = new THREE.PlaneGeometry(0.28, 0.08, 6, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.04 * Math.sin(p.getX(i) * 12));
    g.computeVertexNormals();
    const bark = makeBark(41);
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({map: bark.map, roughness: 0.9, side: THREE.DoubleSide, color: '#c8a888'}), 420);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    const data = Array.from({length: 420}, () => {
      const exitEnd = r() < 0.25;
      return {
        x: exitEnd ? DRUM_X1 + 0.1 : DRUM_X0 + 0.4 + r() * (DRUM_X1 - DRUM_X0 - 0.8), z: (r() - 0.5) * (exitEnd ? 1.6 : 2.2),
        y: exitEnd ? DRUM_Y - 0.3 + r() * 0.6 : DRUM_Y - DRUM_R + 0.05, vx: exitEnd ? 0.8 + r() * 1.4 : (r() - 0.5) * 0.3, vy: exitEnd ? 0.4 + r() * 1.2 : -r() * 0.5,
        period: 0.9 + r() * 0.8, off: r() * 5, spin: new THREE.Vector3(r() * 9, r() * 9, r() * 9), s: 0.6 + r() * 0.9,
      };
    });
    return {mesh, data};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  data.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const floorY = 0.05;
    let y = d.y + d.vy * age - 0.5 * G * age * age;
    let x = d.x + d.vx * age;
    let k = 1;
    if (y < floorY) {
      y = floorY;
      const tHit = (d.vy + Math.sqrt(d.vy * d.vy + 2 * G * (d.y - floorY))) / G;
      x = d.x + d.vx * tHit;
      k = Math.max(0, 1 - (age - tHit) * 3);
    }
    q.setFromEuler(e.set(d.spin.x * age, d.spin.y * age, d.spin.z * age));
    m.compose(new THREE.Vector3(x, y, d.z), q, new THREE.Vector3(d.s * k, d.s * k, d.s * k));
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

/* infeed roller conveyor: rollers rotate at VL / r */
const Infeed: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const xs = useMemo(() => Array.from({length: 22}, (_, i) => -15 + i * 0.5).filter((x) => x < DRUM_X0 - 0.2 || (x > DRUM_X1 + 0.2 && x < CHIP_X - 0.6)).concat(Array.from({length: 10}, (_, i) => DRUM_X1 + 0.4 + i * 0.5).filter((x) => x < CHIP_X - 0.8)), []);
  const rr = 0.12;
  return (
    <group>
      {xs.map((x) => (
        <group key={x} position={[x, LOG_Y - 0.42, 0]} rotation={[0, 0, -(VL / rr) * t]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.steelPlain} castShadow>
            <cylinderGeometry args={[rr, rr, 1.1, 20]} />
          </mesh>
          <mesh position={[rr * 0.7, 0, 0.56]} geometry={rbox(0.05, 0.02, 0.02, 0.005)} material={mats.yellow} />
        </group>
      ))}
      {[-0.62, 0.62].map((z) => (
        <mesh key={z} position={[-6.2, LOG_Y - 0.48, z]} geometry={rbox(18.6, 0.22, 0.12, 0.03)} material={mats.steelDark} castShadow />
      ))}
      {[-14.5, -11, -7.5, 2.0, 4.8].map((x) => (
        <mesh key={x} position={[x, (LOG_Y - 0.6) / 2, 0]} geometry={rbox(0.16, LOG_Y - 0.55, 1.2, 0.03)} material={mats.blue} />
      ))}
    </group>
  );
};

/* disc chipper: housing with a cutaway window, rotating knife disc (axis X) */
const Chipper: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const ang = 7.5 * t;
  return (
    <group position={[CHIP_X, 1.25, 0]}>
      {/* housing back + sides (front left open = cutaway) */}
      <mesh position={[0.45, 0, -1.25]} geometry={rbox(1.5, 2.7, 0.12, 0.04)} material={mats.steelPlain} castShadow />
      <mesh position={[0.45, 1.36, -0.1]} geometry={rbox(1.5, 0.12, 2.4, 0.04)} material={mats.steelPlain} castShadow />
      <mesh position={[1.15, 0, -0.1]} geometry={rbox(0.12, 2.7, 2.4, 0.04)} material={mats.steelPlain} castShadow />
      {/* cutaway rim, safety yellow */}
      {/* cutaway frame (safety yellow) */}
      <mesh position={[0.45, 1.33, 1.12]} geometry={rbox(1.56, 0.12, 0.06, 0.02)} material={mats.yellow} />
      <mesh position={[0.45, -1.33, 1.12]} geometry={rbox(1.56, 0.12, 0.06, 0.02)} material={mats.yellow} />
      <mesh position={[-0.27, 0, 1.12]} geometry={rbox(0.12, 2.78, 0.06, 0.02)} material={mats.yellow} />
      <mesh position={[1.17, 0, 1.12]} geometry={rbox(0.12, 2.78, 0.06, 0.02)} material={mats.yellow} />
      {/* rotating disc with knives */}
      <group rotation={[ang, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.steel} castShadow>
          <cylinderGeometry args={[1.08, 1.08, 0.14, 64]} />
        </mesh>
        {Array.from({length: 4}, (_, i) => {
          const a = (i / 4) * Math.PI * 2;
          return (
            <group key={i} rotation={[a, 0, 0]}>
              <mesh position={[-0.09, 0.55, 0.12]} geometry={rbox(0.05, 0.85, 0.12, 0.01)} material={mats.steelDark} />
              <mesh position={[-0.1, 0.55, 0.19]} geometry={rbox(0.02, 0.85, 0.03, 0.005)} material={mats.bolt} />
            </group>
          );
        })}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.12, 0, 0]} material={mats.yellow}>
          <cylinderGeometry args={[0.2, 0.2, 0.12, 24]} />
        </mesh>
      </group>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0.6, 0, 0]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.12, 0.12, 1.3, 20]} />
      </mesh>
      {/* motor + outlet spout */}
      <mesh position={[1.75, -0.3, -0.2]} geometry={rbox(0.9, 0.9, 0.9, 0.06)} material={mats.blue} castShadow />
      <mesh position={[0.95, 1.55, 0.2]} rotation={[0, 0, -0.5]} geometry={rbox(1.1, 0.5, 0.9, 0.05)} material={mats.steelPlain} castShadow />
      <mesh position={[0.45, -1.15, -0.1]} geometry={rbox(1.8, 0.5, 2.6, 0.04)} material={mats.blue} castShadow receiveShadow />
      {/* infeed spout */}
      <mesh position={[-0.55, -0.55, 0]} geometry={rbox(0.7, 0.9, 1.0, 0.05)} material={mats.steelDark} castShadow />
    </group>
  );
};

/* chips: thrown from the outlet in ballistic arcs onto the belt, then carried at belt speed */
const BELT_SLOPE = (BELT1[1] - BELT0[1]) / (BELT1[0] - BELT0[0]);
const beltY = (x: number) => BELT0[1] + (x - BELT0[0]) * BELT_SLOPE + 0.05;
const Chips: React.FC<{t: number}> = ({t}) => {
  const {fly, ride, flyData, rideData} = useMemo(() => {
    const r = mulberry32(29);
    const g = new THREE.BoxGeometry(0.06, 0.012, 0.04);
    const mat = new THREE.MeshStandardMaterial({map: makeWood(45), roughness: 0.75, color: '#fff3e2'});
    const fly = new THREE.InstancedMesh(g, mat, 520);
    const ride = new THREE.InstancedMesh(g, mat, 2600);
    fly.frustumCulled = ride.frustumCulled = false;
    fly.castShadow = ride.castShadow = true;
    ride.receiveShadow = true;
    const col = (i: number, m: THREE.InstancedMesh) => m.setColorAt(i, new THREE.Color().setHSL(0.09 + r() * 0.03, 0.3 + r() * 0.15, 0.74 + r() * 0.12));
    const flyData = Array.from({length: 520}, (_, i) => {
      col(i, fly);
      return {x: CHIP_X + 1.3, y: 2.95, z: (r() - 0.5) * 0.6, vx: 1.6 + r() * 1.4, vy: 0.6 + r() * 1.6, vz: (r() - 0.5) * 0.9, period: 0.7 + r() * 0.6, off: r() * 4, spin: new THREE.Vector3(r() * 14, r() * 14, r() * 14), s: 0.7 + r() * 0.7};
    });
    const rideData = Array.from({length: 2600}, (_, i) => {
      col(i, ride);
      return {u: r(), z: (r() - 0.5) * 1.0 * (1 - 0.5 * r()), h: r(), rot: new THREE.Euler(r() * 0.4, r() * 6.28, r() * 0.4), s: 0.7 + r() * 0.7};
    });
    fly.instanceColor!.needsUpdate = ride.instanceColor!.needsUpdate = true;
    return {fly, ride, flyData, rideData};
  }, []);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  flyData.forEach((d, i) => {
    const age = mod(t + d.off, d.period);
    const x = d.x + d.vx * age;
    let y = d.y + d.vy * age - 0.5 * G * age * age;
    const fy = beltY(x) + 0.02;
    let k = 1;
    if (y < fy) {
      y = fy;
      k = 0; // lands into the riding layer (which already contains chips there)
    }
    q.setFromEuler(e.set(d.spin.x * age, d.spin.y * age, d.spin.z * age));
    m.compose(new THREE.Vector3(x, y, d.z + d.vz * age), q, sc.setScalar(d.s * k + 1e-5));
    fly.setMatrixAt(i, m);
  });
  const X0 = CHIP_X + 2.2;
  const L = BELT1[0] - 0.6 - X0;
  rideData.forEach((d, i) => {
    const x = X0 + mod(d.u * L + VB * t, L);
    // pile thickness grows after the landing zone, thins at the edges
    const thick = 0.12 * smoothstep(X0, X0 + 1.2, x) * (1 - Math.abs(d.z) / 0.6);
    const edge = smoothstep(X0, X0 + 0.5, x) * (1 - smoothstep(BELT1[0] - 1.2, BELT1[0] - 0.6, x));
    q.setFromEuler(d.rot);
    m.compose(new THREE.Vector3(x, beltY(x) + d.h * thick, d.z), q, sc.setScalar(d.s * edge + 1e-5));
    ride.setMatrixAt(i, m);
  });
  fly.instanceMatrix.needsUpdate = ride.instanceMatrix.needsUpdate = true;
  return (
    <>
      <primitive object={fly} />
      <primitive object={ride} />
    </>
  );
};

const Belt: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {tex, path} = useMemo(() => {
    const tx = makeBelt(53);
    const rr = 0.18;
    const a: P2 = [BELT0[0], BELT0[1]];
    const b: P2 = [BELT1[0], BELT1[1]];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const ca: P2 = [a[0] - nx * rr, a[1] - ny * rr];
    const cb: P2 = [b[0] - nx * rr, b[1] - ny * rr];
    const top = linePts(a, b, 0.2);
    const arcB = arcPts(cb[0], cb[1], rr, angle + Math.PI / 2, angle - Math.PI / 2, 12);
    const bottom = linePts([cb[0] + nx * -rr, cb[1] + ny * -rr], [ca[0] + nx * -rr, ca[1] + ny * -rr], 0.2);
    const arcA = arcPts(ca[0], ca[1], rr, angle - Math.PI / 2, angle - (3 * Math.PI) / 2, 12);
    return {tex: tx, path: [...top, ...arcB, ...bottom, ...arcA] as P2[]};
  }, []);
  return (
    <group>
      <PathRibbon pts={path} halfZ={0.62} t={t} speed={VB} tex={tex} uvScale={1.2} roughness={0.85} color="#9aa0a4" />
      {[-0.72, 0.72].map((z) => (
        <mesh key={z} position={[(BELT0[0] + BELT1[0]) / 2, (BELT0[1] + BELT1[1]) / 2 - 0.02, z]} rotation={[0, 0, Math.atan(BELT_SLOPE)]} geometry={rbox(BELT1[0] - BELT0[0] + 0.3, 0.3, 0.07, 0.02)} material={mats.steelPlain} castShadow />
      ))}
      {[9, 12, 15, 18].map((x) => (
        <group key={x}>
          <mesh position={[x, beltY(x) / 2 - 0.1, 0.72]} geometry={rbox(0.12, beltY(x) - 0.1, 0.12, 0.02)} material={mats.blue} />
          <mesh position={[x, beltY(x) / 2 - 0.1, -0.72]} geometry={rbox(0.12, beltY(x) - 0.1, 0.12, 0.02)} material={mats.blue} />
          <mesh position={[x, beltY(x) + 0.16, 0.76]} geometry={rbox(0.16, 0.08, 0.04, 0.01)} material={mats.yellow} />
        </group>
      ))}
    </group>
  );
};

const Floor: React.FC<{mats: Mats}> = ({mats}) => {
  const plate = usePlate('plate_chips.jpg');
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2, 0, -2]} receiveShadow>
        <planeGeometry args={[80, 30]} />
        <meshStandardMaterial color="#7f8487" roughness={0.8} metalness={0.05} />
      </mesh>
      <mesh position={[2, 6.5, -22]}>
        <planeGeometry args={[110, 20]} />
        <meshBasicMaterial map={plate} fog={false} toneMapped={false} color="#dfe3e6" />
      </mesh>
      {[-14, -8, -2, 4, 10, 16].map((x) => (
        <group key={x}>
          <mesh position={[x, 4, -7.5]} geometry={rbox(0.45, 8, 0.45, 0.04)} material={mats.blue} />
          <mesh position={[x, 3.4, -5.6]} geometry={rbox(0.07, 1.1, 0.07, 0.015)} material={mats.yellow} />
        </group>
      ))}
      {[3.9, 3.4].map((y) => (
        <mesh key={y} position={[1, y, -5.6]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.035, 0.035, 34, 10]} />
        </mesh>
      ))}
      <mesh position={[1, 2.9, -6.2]} geometry={rbox(34, 0.14, 1.4, 0.03)} material={mats.steelDark} />
      {/* bark collection bin under the drum */}
      <mesh position={[(DRUM_X0 + DRUM_X1) / 2, 0.15, 0]} geometry={rbox(DRUM_X1 - DRUM_X0 + 0.4, 0.3, 2.4, 0.04)} material={mats.steelDark} receiveShadow />
    </group>
  );
};

const Clipping: React.FC = () => {
  const {gl} = useThree();
  gl.localClippingEnabled = true;
  return null;
};

export const Chips3D: React.FC = () => {
  const {frame, t} = useClock(FROM);
  const mats = useMaterials();
  return (
    <>
      <Clipping />
      <FilmStage preset="factory" shadowBox={[-16, 20, 8, -8]} keyTarget={[2, 0, 0]} />
      <CameraRig fn={cam} frame={frame} />
      <Floor mats={mats} />
      <Infeed t={t} mats={mats} />
      <Logs t={t} />
      <Drum t={t} mats={mats} />
      <BarkFall t={t} />
      <Chipper t={t} mats={mats} />
      <Belt t={t} mats={mats} />
      <Chips t={t} />
      <FilmPost />
    </>
  );
};
