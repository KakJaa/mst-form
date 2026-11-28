import React, {useMemo} from 'react';
import * as THREE from 'three';
import {makeCameraPath} from '../cameraPath';
import {useClock} from '../clock';
import {FilmStage, CameraRig, FilmPost} from '../Stage';
import {makeMist, makePaper} from '../textures';
import {PathRibbon, arcPts, linePts, type P2} from '../PathRibbon';
import {mulberry32, smoothstep} from '../../rng';
import {useMaterials, rbox, usePlate, type Mats} from '../../scene/Machinery';

export const FROM = 1290;
export const FRAMES = 240;

const V = 1.15; // same web speed as forming/pressing
const RD = 0.9; // dryer cylinder radius
const TOP_Y = 2.7;
const BOT_Y = 0.75;
const TOPS = [0, 2.3, 4.6, 6.9];
const BOTS = [1.15, 3.45, 5.75];
const CAL_X = 11.4;
const RC = 0.42; // calender roll radius
const WEB_Y = TOP_Y + RD; // web height leaving the last dryer
const HALF_Z = 1.2;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export const cam = makeCameraPath(
  [
    {f: 0, pos: [-4.6, 3.6, 7.8], look: [1.6, 2.3, 0], fov: 42},
    {f: 100, pos: [2.2, 2.5, 7.6], look: [3.6, 1.9, 0], fov: 40},
    {f: 170, pos: [8.2, 4.9, 5.4], look: [10.8, 3.4, 0], fov: 38},
    {f: FRAMES - 1, pos: [12.4, 4.7, 4.9], look: [13.0, 3.4, 0], fov: 38},
  ],
  0.1, false, true,
);

type C = {x: number; y: number; cw: boolean};
// internal tangent between two equal circles; departure from a (dir a.cw), arrival on b (dir b.cw)
const tangent = (a: C, b: C, r: number) => {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const pick = (c: C, toward: [number, number], depart: boolean) => {
    const dx = toward[0] - c.x;
    const dy = toward[1] - c.y;
    const d = Math.hypot(dx, dy);
    const base = Math.atan2(dy, dx);
    const al = Math.acos(r / d);
    for (const s of [1, -1]) {
      const phi = base + s * al;
      const px = c.x + Math.cos(phi) * r;
      const py = c.y + Math.sin(phi) * r;
      const tdir = c.cw ? [Math.sin(phi), -Math.cos(phi)] : [-Math.sin(phi), Math.cos(phi)];
      const v = depart ? [toward[0] - px, toward[1] - py] : [px - toward[0], py - toward[1]];
      if (v[0] * tdir[0] + v[1] * tdir[1] > 0) return phi;
    }
    return base;
  };
  return {dep: pick(a, [mx, my], true), arr: pick(b, [mx, my], false)};
};

// Serpentine web path: entry -> top0 (cw) -> bot0 (ccw) -> top1 ... -> top3 -> calender -> exit
const buildWebPath = (): P2[] => {
  const circles: C[] = [];
  TOPS.forEach((x, i) => {
    circles.push({x, y: TOP_Y, cw: true});
    if (i < BOTS.length) circles.push({x: BOTS[i], y: BOT_Y, cw: false});
  });
  const pts: P2[] = [...linePts([-9, TOP_Y + RD], [0, TOP_Y + RD], 0.12)];
  let arrive = Math.PI / 2; // enters top0 at its top
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    let depart: number;
    let nextArrive = 0;
    if (i < circles.length - 1) {
      const tg = tangent(c, circles[i + 1], RD);
      depart = tg.dep;
      nextArrive = tg.arr;
    } else depart = Math.PI / 2 - Math.PI * 2; // last top: leave at its top, heading +x
    // arc from arrive to depart following the direction
    let a0 = arrive;
    let a1 = depart;
    if (c.cw) {
      while (a1 > a0) a1 -= Math.PI * 2;
      while (a0 - a1 > Math.PI * 2) a1 += Math.PI * 2;
    } else {
      while (a1 < a0) a1 += Math.PI * 2;
      while (a1 - a0 > Math.PI * 2) a1 -= Math.PI * 2;
    }
    pts.push(...arcPts(c.x, c.y, RD, a0, a1, Math.max(8, Math.round(Math.abs(a1 - a0) * 18))));
    if (i < circles.length - 1) {
      const n = circles[i + 1];
      pts.push(...linePts([c.x + Math.cos(depart) * RD, c.y + Math.sin(depart) * RD], [n.x + Math.cos(nextArrive) * RD, n.y + Math.sin(nextArrive) * RD], 0.1));
      arrive = nextArrive;
    }
  }
  pts.push(...linePts([TOPS[TOPS.length - 1], WEB_Y], [18, WEB_Y], 0.12));
  return pts;
};

const Dryers: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const warmSteel = useMemo(() => {
    const m = mats.steel.clone();
    m.color.set('#f4e9dc'); // subtly warm (heated), not glowing
    return m;
  }, [mats.steel]);
  const w = V / RD;
  const cyl = (x: number, y: number, dir: number, k: number) => (
    <group key={`${x}${y}`} position={[x, y, 0]}>
      <group rotation={[0, 0, dir * w * t]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={warmSteel} castShadow receiveShadow>
          <cylinderGeometry args={[RD - 0.012, RD - 0.012, 2 * HALF_Z + 0.5, 96]} />
        </mesh>
        {[1, -1].map((s) => (
          <group key={s} position={[0, 0, s * (HALF_Z + 0.25)]}>
            <mesh material={mats.steelPlain}>
              <torusGeometry args={[RD * 0.97, 0.025, 8, 72]} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, s * 0.02]} material={mats.steelDark}>
              <cylinderGeometry args={[RD * 0.9, RD * 0.9, 0.04, 72]} />
            </mesh>
            {Array.from({length: 10}, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.cos(a) * RD * 0.7, Math.sin(a) * RD * 0.7, s * 0.05]} rotation={[Math.PI / 2, 0, 0]} material={mats.bolt}>
                  <cylinderGeometry args={[0.035, 0.035, 0.035, 6]} />
                </mesh>
              );
            })}
            <mesh position={[RD * 0.8, 0, s * 0.045]} geometry={rbox(0.08, 0.03, 0.01, 0.004)} material={mats.yellow} />
          </group>
        ))}
      </group>
      {/* steam joint + bearing housings (static) on the far side */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -(HALF_Z + 0.7)]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.14, 0.14, 0.6, 20]} />
      </mesh>
      <mesh position={[0, 0, -(HALF_Z + 1.05)]} geometry={rbox(0.42, 0.42, 0.3, 0.04)} material={mats.blue} />
      <mesh position={[0, 0, HALF_Z + 0.55]} geometry={rbox(0.36, 0.36, 0.2, 0.04)} material={mats.blue} visible={k < 0} />
    </group>
  );
  return (
    <group>
      {TOPS.map((x) => cyl(x, TOP_Y, -1, 1))}
      {BOTS.map((x) => cyl(x, BOT_Y, 1, 1))}
      {/* frame */}
      <mesh position={[3.45, 1.7, -(HALF_Z + 1.3)]} geometry={rbox(9.6, 4.2, 0.25, 0.05)} material={mats.blue} receiveShadow />
      {[-1.2, 8.1].map((x) => <mesh key={x} position={[x, 1.6, HALF_Z + 0.75]} geometry={rbox(0.3, 3.6, 0.3, 0.04)} material={mats.blue} castShadow />)}
      <mesh position={[3.45, 4.0, HALF_Z + 0.75]} geometry={rbox(9.6, 0.25, 0.3, 0.04)} material={mats.blue} castShadow />
      {[4.45, 4.95].map((y) => (
        <mesh key={y} position={[3.45, y, HALF_Z + 0.75]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.03, 0.03, 9.6, 10]} />
        </mesh>
      ))}
    </group>
  );
};

// calender stack: 4 rolls; the web passes the nip between rolls 2 and 3; adjacent rolls counter-rotate
const Calender: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const w = V / RC;
  const ys = [WEB_Y + 3 * RC + 0.02, WEB_Y + RC + 0.006, WEB_Y - RC - 0.006, WEB_Y - 3 * RC - 0.02];
  const dirs = [-1, 1, -1, 1];
  return (
    <group position={[CAL_X, 0, 0]}>
      {ys.map((y, i) => (
        <group key={i} position={[0, y, 0]} rotation={[0, 0, dirs[i] * w * t]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.steel} castShadow receiveShadow>
            <cylinderGeometry args={[RC, RC, 2 * HALF_Z + 0.4, 72]} />
          </mesh>
          {[1, -1].map((s) => (
            <group key={s} position={[0, 0, s * (HALF_Z + 0.2)]}>
              <mesh material={mats.steelPlain}>
                <torusGeometry args={[RC * 0.96, 0.018, 8, 48]} />
              </mesh>
              {Array.from({length: 6}, (_, k) => {
                const a = (k / 6) * Math.PI * 2;
                return (
                  <mesh key={k} position={[Math.cos(a) * RC * 0.6, Math.sin(a) * RC * 0.6, s * 0.02]} rotation={[Math.PI / 2, 0, 0]} material={mats.bolt}>
                    <cylinderGeometry args={[0.025, 0.025, 0.03, 6]} />
                  </mesh>
                );
              })}
              <mesh position={[RC * 0.8, 0, s * 0.02]} geometry={rbox(0.06, 0.025, 0.01, 0.004)} material={mats.yellow} />
            </group>
          ))}
        </group>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, WEB_Y, s * (HALF_Z + 0.55)]} geometry={rbox(0.5, 8 * RC + 0.9, 0.3, 0.05)} material={mats.blue} castShadow visible={s < 0} />
      ))}
      <mesh position={[0, WEB_Y + 4 * RC + 0.5, -(HALF_Z + 0.55)]} geometry={rbox(0.9, 0.3, 0.5, 0.04)} material={mats.yellow} />
      <mesh position={[0, (WEB_Y - 4 * RC) / 2 - 0.1, 0]} geometry={rbox(1.2, WEB_Y - 4 * RC - 0.2, 2.8, 0.05)} material={mats.blue} castShadow />
    </group>
  );
};

/* gentle moisture wisps leaving the web; fewer downstream as the sheet dries */
const Moisture: React.FC<{t: number}> = ({t}) => {
  const {mist, items} = useMemo(() => {
    const r = mulberry32(211);
    return {mist: makeMist(219), items: Array.from({length: 22}, () => ({x: -0.5 + r() * 8.2, z: (r() - 0.5) * 2.0, period: 2.5 + r() * 2, off: r() * 5, w: 0.9 + r() * 0.8}))};
  }, []);
  return (
    <group>
      {items.map((it, i) => {
        const age = mod(t + it.off, it.period) / it.period;
        const dry = 1 - smoothstep(0, 8, it.x);
        return (
          <mesh key={i} position={[it.x, TOP_Y + RD + 0.25 + age * 1.6, it.z]} renderOrder={9}>
            <planeGeometry args={[it.w * (1 + age), 0.6 + age * 0.6]} />
            <meshBasicMaterial map={mist} transparent opacity={0.35 * dry * Math.sin(age * Math.PI)} depthWrite={false} color="#ffffff" />
          </mesh>
        );
      })}
    </group>
  );
};

const Hall: React.FC<{mats: Mats}> = ({mats}) => {
  const plate = usePlate('plate_press.jpg');
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, -0.25, 0]} receiveShadow>
        <planeGeometry args={[70, 40]} />
        <meshStandardMaterial color="#80878b" roughness={0.8} />
      </mesh>
      {[-8, 12, 32].map((x) => (
        <mesh key={x} position={[x, 7, -20]}>
          <planeGeometry args={[20, 14]} />
          <meshBasicMaterial map={plate} fog={false} toneMapped={false} color="#dde2e6" />
        </mesh>
      ))}
      {[-6, 0, 6, 12, 18].map((x) => <mesh key={x} position={[x, 4, -7]} geometry={rbox(0.45, 9, 0.45, 0.04)} material={mats.blue} />)}
    </group>
  );
};

export const Drying3D: React.FC = () => {
  const {frame, t} = useClock(FROM);
  const mats = useMaterials();
  const {pts, paper} = useMemo(() => ({pts: buildWebPath(), paper: makePaper(59)}), []);
  return (
    <>
      <FilmStage preset="factory" shadowBox={[-8, 16, 8, -4]} keyTarget={[4, 1.5, 0]} />
      <CameraRig fn={cam} frame={frame} />
      <Hall mats={mats} />
      <Dryers t={t} mats={mats} />
      <Calender t={t} mats={mats} />
      <PathRibbon pts={pts} halfZ={HALF_Z} t={t} speed={V} tex={paper} uvScale={1.5} thickness={0.008} color="#e6e1d6" roughness={0.65} />
      <Moisture t={t} />
      <pointLight position={[3.5, 2.0, 2.5]} intensity={4} distance={8} decay={1.6} color="#ffd9a8" />
      <FilmPost bloom={0.18} warm={1} />
    </>
  );
};
