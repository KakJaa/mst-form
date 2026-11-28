import React, {useMemo} from 'react';
import * as THREE from 'three';
import {makeCameraPath, type CameraFn} from '../cameraPath';
import {useClock} from '../clock';
import {FilmStage, CameraRig, FilmPost} from '../Stage';
import {makePaper, makeTable, makeLeaf, makeBelt} from '../textures';
import {PathRibbon, arcPts, linePts, type P2} from '../PathRibbon';
import {mulberry32, smoothstep} from '../../rng';
import {useMaterials, rbox, usePlate, type Mats} from '../../scene/Machinery';

export const FROM = 1530;
export const FRAMES = 270;
export const CUT = 150; // local frame of the match-cut to the table

const V = 1.15;
const ROLL_R = 1.15;
const ROLL: P2 = [0, 1.75];
const BELT_Y = 0.6;
const CUTTER_X = 4.6;
const CUTTER_R = 0.32;
const SHEET_L = 1.05; // cut length along the web
const V2 = V * 1.45; // separating conveyor (gaps between sheets)
const STACK_X = 9.6;
const HALF_Z = 0.75;
const SHEET_T = 0.006;
const T_ = [100, 0, 0]; // table set origin (far from the mill set)

const camA = makeCameraPath([
  {f: 0, pos: [-2.8, 3.2, 6.4], look: [2.4, 1.0, 0], fov: 42},
  {f: 80, pos: [3.0, 2.2, 4.6], look: [4.8, 0.7, 0], fov: 38},
  {f: CUT - 1, pos: [7.2, 2.4, 4.4], look: [9.4, 0.6, 0], fov: 38},
], 0.1, false, false);
const camB = makeCameraPath([
  {f: 0, pos: [T_[0] + 0.35, 1.32, 2.7], look: [T_[0] - 0.05, 0.98, 0], fov: 40},
  {f: 75, pos: [T_[0] + 0.12, 1.2, 2.05], look: [T_[0] - 0.1, 0.97, 0], fov: 38},
  {f: FRAMES - CUT - 1, pos: [T_[0] + 0.12, 1.2, 2.05], look: [T_[0] - 0.1, 0.97, 0], fov: 38},
], 0.25, false, true);
export const cam: CameraFn = (f) => (f < CUT ? camA(f) : camB(Math.min(f - CUT, 74)));

/* ------------------------------------------------------------ mill set: unwind, cut, stack */
const Finishing: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const {paper, belt, webPts} = useMemo(() => {
    const p = makePaper(59);
    const b = makeBelt(53);
    // web leaves the roll at its bottom (unwinding clockwise -> bottom moves +x) and runs to the cutter
    const pts: P2[] = [...linePts([ROLL[0], ROLL[1] - ROLL_R], [1.6, BELT_Y + 0.02], 0.08), ...linePts([1.6, BELT_Y + 0.02], [CUTTER_X, BELT_Y + 0.02], 0.08)];
    return {paper: p, belt: b, webPts: pts};
  }, []);
  // roll: surface speed V -> omega = V / R; wraps texture as concentric layers
  const rollAng = -(V / ROLL_R) * t;
  const period = SHEET_L / V; // one cut per period
  const cutterAng = -((t / period) * Math.PI * 2) + Math.PI / 2; // blade at the bottom at each cut time
  // discrete sheets after the cutter: carried on the faster belt, then slide onto the stack
  const kNow = Math.floor(t / period);
  const stackH = 0.16 + (t - FROM / 30) * 0.012; // grows by one sheet per cut (exaggerated thickness)
  const stackTop = BELT_Y - 0.36 + stackH;
  const sheets: {x: number; y: number; tilt: number; k: number}[] = [];
  for (let k = kNow - 8; k <= kNow; k++) {
    const age = t - k * period;
    if (age < 0) continue;
    const x = CUTTER_X + SHEET_L / 2 + 0.05 + V2 * age;
    if (x > STACK_X + 0.65) continue; // landed: now part of the stack
    let y = BELT_Y + 0.02;
    let tilt = 0;
    if (x > STACK_X) {
      const u = Math.min(1, (x - STACK_X) / 0.65);
      y = y + (stackTop - y) * u * u;
      tilt = -0.12 * Math.sin(u * Math.PI);
    }
    sheets.push({x: Math.min(x, STACK_X + 0.6), y, tilt, k});
  }
  return (
    <group>
      {/* parent roll with visible layered edge */}
      <group position={[ROLL[0], ROLL[1], 0]} rotation={[0, 0, rollAng]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[ROLL_R, ROLL_R, 2 * HALF_Z, 96]} />
          <meshStandardMaterial map={paper} color="#efebe2" roughness={0.75} />
        </mesh>
        {[1, -1].map((s) => (
          <group key={s} position={[0, 0, s * (HALF_Z + 0.001)]}>
            {Array.from({length: 14}, (_, i) => (
              <mesh key={i}>
                <torusGeometry args={[0.28 + i * 0.062, 0.004, 4, 80]} />
                <meshStandardMaterial color="#d8d2c4" roughness={0.9} />
              </mesh>
            ))}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.26, 0.26, 0.04, 32]} />
              <meshStandardMaterial color="#9a7a55" roughness={0.8} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[ROLL[0], ROLL[1], 0]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.12, 0.12, 2 * HALF_Z + 1.4, 24]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[ROLL[0], ROLL[1] / 2, s * (HALF_Z + 0.6)]} geometry={rbox(0.4, ROLL[1] + 0.3, 0.3, 0.04)} material={mats.blue} castShadow />
      ))}
      {/* web into the cutter */}
      <PathRibbon pts={webPts} halfZ={HALF_Z} t={t} speed={V} tex={paper} uvScale={1.2} thickness={0.006} color="#ece8de" roughness={0.65} />
      {/* rotary cutter drum with one blade, synchronised to one cut per sheet length */}
      <group position={[CUTTER_X, BELT_Y + 0.02 + CUTTER_R + 0.004, 0]} rotation={[0, 0, cutterAng]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.steel} castShadow>
          <cylinderGeometry args={[CUTTER_R, CUTTER_R, 2 * HALF_Z + 0.3, 48]} />
        </mesh>
        <mesh position={[CUTTER_R + 0.03, 0, 0]} geometry={rbox(0.09, 0.025, 2 * HALF_Z + 0.25, 0.008)} material={mats.bolt} />
        {[1, -1].map((s) => <mesh key={s} position={[CUTTER_R * 0.7, 0, s * (HALF_Z + 0.16)]} geometry={rbox(0.06, 0.03, 0.01, 0.004)} material={mats.yellow} />)}
      </group>
      <mesh position={[CUTTER_X, BELT_Y - 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.steelDark}>
        <cylinderGeometry args={[0.2, 0.2, 2 * HALF_Z + 0.3, 32]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[CUTTER_X, BELT_Y + 0.2, s * (HALF_Z + 0.35)]} geometry={rbox(0.7, 1.1, 0.25, 0.04)} material={mats.blue} castShadow visible={s < 0} />
      ))}
      <mesh position={[CUTTER_X, BELT_Y + 0.95, -(HALF_Z + 0.35)]} geometry={rbox(0.6, 0.25, 0.4, 0.04)} material={mats.yellow} />
      {/* separating belt */}
      <PathRibbon pts={[...linePts([CUTTER_X + 0.3, BELT_Y], [STACK_X - 0.1, BELT_Y], 0.2), ...arcPts(STACK_X - 0.1, BELT_Y - 0.1, 0.1, Math.PI / 2, -Math.PI / 2, 8), ...linePts([STACK_X - 0.1, BELT_Y - 0.2], [CUTTER_X + 0.3, BELT_Y - 0.2], 0.2)]} halfZ={HALF_Z + 0.1} t={t} speed={V2} tex={belt} uvScale={1.0} color="#8c9295" roughness={0.85} />
      {sheets.map((s) => (
        <mesh key={s.k} position={[s.x, s.y + SHEET_T, 0]} rotation={[0, 0, s.tilt]} castShadow receiveShadow>
          <boxGeometry args={[SHEET_L - 0.02, SHEET_T, 2 * HALF_Z]} />
          <meshStandardMaterial map={paper} color="#f3efe6" roughness={0.7} />
        </mesh>
      ))}
      {/* growing stack on a pallet */}
      <mesh position={[STACK_X + 0.6, BELT_Y - 0.36 + stackH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[SHEET_L + 0.04, stackH, 2 * HALF_Z + 0.04]} />
        <meshStandardMaterial map={paper} color="#f0ece3" roughness={0.8} />
      </mesh>
      <mesh position={[STACK_X + 0.6, (BELT_Y - 0.36) / 2, 0]} geometry={rbox(SHEET_L + 0.3, BELT_Y - 0.36, 2 * HALF_Z + 0.3, 0.03)} material={mats.blue} castShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial color="#80868a" roughness={0.8} />
      </mesh>
    </group>
  );
};

/* ------------------------------------------------------------ table set: the finished paper in use */
const Table: React.FC<{t: number}> = ({t}) => {
  const {oak, paper, leaf} = useMemo(() => ({oak: makeTable(57), paper: makePaper(63), leaf: makeLeaf(67, '#3f8a3a')}), []);
  const forest = usePlate('forest_mid.png');
  const plants = useMemo(() => {
    const r = mulberry32(301);
    return Array.from({length: 26}, () => ({a: r() * 6.28, tilt: 0.3 + r() * 0.8, h: 0.12 + r() * 0.16, s: 0.7 + r() * 0.6, ph: r() * 6}));
  }, []);
  const sway = (ph: number) => 0.04 * Math.sin(t * 1.3 + ph);
  return (
    <group position={T_ as unknown as [number, number, number]}>
      {/* table */}
      <mesh position={[0, 0.7, 0]} receiveShadow castShadow>
        <boxGeometry args={[4.2, 0.08, 2.4]} />
        <meshStandardMaterial map={oak} roughness={0.5} color="#d8c3ab" />
      </mesh>
      {/* paper stack: individual sheets with slight offsets */}
      {Array.from({length: 46}, (_, i) => (
        <mesh key={i} position={[0.05 + Math.sin(i * 1.7) * 0.006, 0.745 + i * 0.0045, 0.12 + Math.cos(i * 2.3) * 0.006]} rotation={[0, 0.05 + Math.sin(i) * 0.01, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.0035, 0.86]} />
          <meshStandardMaterial map={paper} color="#f7f4ec" roughness={0.75} />
        </mesh>
      ))}
      {/* top sheet lifts slightly in a gentle draught */}
      <mesh position={[0.07, 0.96 + 0.006 * Math.sin(t * 1.6), 0.1]} rotation={[0.02 * Math.sin(t * 1.3), 0.08, 0.015 * Math.sin(t * 1.1)]} castShadow>
        <boxGeometry args={[0.62, 0.003, 0.86]} />
        <meshStandardMaterial map={paper} color="#faf7f0" roughness={0.7} />
      </mesh>
      {/* books */}
      {[
        {p: [-0.82, 0.78, -0.15], s: [0.55, 0.08, 0.78], c: '#245D38', r: 0.12},
        {p: [-0.8, 0.86, -0.12], s: [0.5, 0.07, 0.72], c: '#2f5f86', r: 0.05},
        {p: [-0.84, 0.925, -0.14], s: [0.46, 0.06, 0.66], c: '#b5683a', r: -0.06},
      ].map((b, i) => (
        <group key={i} position={b.p as [number, number, number]} rotation={[0, b.r, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={b.s as [number, number, number]} />
            <meshStandardMaterial color={b.c} roughness={0.6} />
          </mesh>
          <mesh position={[0.012, 0, 0]}>
            <boxGeometry args={[b.s[0] - 0.01, b.s[1] - 0.014, b.s[2] - 0.01]} />
            <meshStandardMaterial map={paper} color="#f2eee4" roughness={0.8} />
          </mesh>
        </group>
      ))}
      {/* spiral notebook with pen */}
      <group position={[0.85, 0.755, 0.3]} rotation={[0, -0.35, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.5, 0.025, 0.68]} />
          <meshStandardMaterial map={paper} color="#fbf8f1" roughness={0.7} />
        </mesh>
        {Array.from({length: 16}, (_, i) => (
          <mesh key={i} position={[-0.25, 0.012, -0.3 + i * 0.04]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.018, 0.003, 6, 16]} />
            <meshStandardMaterial color="#9aa1a8" metalness={0.9} roughness={0.3} />
          </mesh>
        ))}
        {Array.from({length: 12}, (_, i) => (
          <mesh key={`l${i}`} position={[0.02, 0.0131, -0.25 + i * 0.045]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.4, 0.002]} />
            <meshBasicMaterial color="#9fb7d0" />
          </mesh>
        ))}
        <mesh position={[0.12, 0.03, 0.1]} rotation={[0, 0.5, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, 0.42, 16]} />
          <meshStandardMaterial color="#1f2b3a" roughness={0.35} metalness={0.3} />
        </mesh>
      </group>
      {/* small plant (leaves sway independently) */}
      <group position={[-1.05, 0.74, 0.35]} scale={1.7}>
        <mesh castShadow>
          <cylinderGeometry args={[0.12, 0.09, 0.2, 32]} />
          <meshStandardMaterial color="#c9b9a2" roughness={0.8} />
        </mesh>
        {plants.map((p, i) => (
          <mesh key={i} position={[Math.cos(p.a) * 0.04, 0.12 + p.h, Math.sin(p.a) * 0.04]} rotation={[p.tilt + sway(p.ph), p.a, 0, 'YXZ']} scale={p.s}>
            <planeGeometry args={[0.12, 0.2]} />
            <meshStandardMaterial map={leaf} alphaTest={0.4} side={THREE.DoubleSide} roughness={0.6} />
          </mesh>
        ))}
      </group>
      {/* soft back wall + window glow */}
      <mesh position={[0, 1.6, -1.6]}>
        <planeGeometry args={[8, 3.6]} />
        <meshStandardMaterial color="#e7dccb" roughness={0.95} />
      </mesh>
      {/* window onto the forest valley (bookend to scene 01) */}
      <mesh position={[-0.5, 1.75, -1.58]}>
        <planeGeometry args={[2.6, 1.5]} />
        <meshBasicMaterial map={forest} toneMapped={false} color="#fff4e6" />
      </mesh>
      {[[-0.5, 2.52, 2.7, 0.06], [-0.5, 0.98, 2.7, 0.06], [-1.82, 1.75, 0.06, 1.6], [0.82, 1.75, 0.06, 1.6], [-0.5, 1.75, 0.04, 1.5]].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, -1.56]}>
          <boxGeometry args={[w, h, 0.04]} />
          <meshStandardMaterial color="#f2ede4" roughness={0.6} />
        </mesh>
      ))}
      <spotLight position={[-1.6, 2.6, 1.4]} angle={0.7} penumbra={0.8} intensity={30} distance={8} decay={1.6} color="#ffe2b8" castShadow target-position={[T_[0], 0.75, 0]} />
      <pointLight position={[1.4, 1.6, 1.6]} intensity={2.5} distance={6} decay={1.6} color="#e8eef8" />
    </group>
  );
};

const Backdrop: React.FC<{mats: Mats}> = ({mats}) => {
  const plate = usePlate('plate_press.jpg');
  return (
    <group>
      {[-6, 14].map((x) => (
        <mesh key={x} position={[x, 6, -18]}>
          <planeGeometry args={[20, 14]} />
          <meshBasicMaterial map={plate} fog={false} toneMapped={false} color="#dde2e6" />
        </mesh>
      ))}
      {[-4, 2, 8, 14].map((x) => <mesh key={x} position={[x, 4, -6]} geometry={rbox(0.45, 9, 0.45, 0.04)} material={mats.blue} />)}
    </group>
  );
};

export const Finish3D: React.FC = () => {
  const {frame, t} = useClock(FROM);
  const mats = useMaterials();
  const table = frame >= CUT;
  return (
    <>
      <FilmStage preset={table ? 'warmRoom' : 'factory'} shadowBox={table ? [-3, 3, 3, -3] : [-6, 14, 6, -4]} keyTarget={table ? [T_[0], 0.75, 0] : [4, 0.5, 0]} />
      <CameraRig fn={cam} frame={frame} />
      {!table && <Backdrop mats={mats} />}
      {!table && <Finishing t={t} mats={mats} />}
      {table && <Table t={t} />}
      <FilmPost bloom={table ? 0.22 : 0.16} warm={table ? 1 : 0} />
    </>
  );
};
void smoothstep;
