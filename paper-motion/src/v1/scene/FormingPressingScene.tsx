import React, {useLayoutEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {RectAreaLightUniformsLib} from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {EffectComposer, Bloom, Vignette, BrightnessContrast, HueSaturation} from '@react-three/postprocessing';
import {useSceneTime} from './useSceneTime';
import {applyCamera} from './camera';
import {
  useMaterials, Roll, PaperWeb, Fibres, Droplets, usePlate, makeWireTexture, makeFeltTexture,
} from './Machinery';
import {
  V, WEB_Z, WIRE_Z, HEADBOX_X, BREAST_X, COUCH_X, TABLE_R, WIRE_LEN, PRESS_X, PRESS_R, FELT_T,
  SHEET_IN, upperPressCenterY, lowerPressCenterY, webTop,
} from './layout';
import {makePulpTexture, makeStreakTexture} from './textures';
import {mulberry32} from '../rng';

const mod = (a: number, b: number) => ((a % b) + b) % b;

/* environment, fog, lights */
const Stage: React.FC = () => {
  const {gl, scene} = useThree();
  useMemo(() => {
    RectAreaLightUniformsLib.init();
    const pmrem = new THREE.PMREMGenerator(gl);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environmentIntensity = 1.15;
    scene.background = new THREE.Color('#c5d0d6');
    scene.fog = new THREE.Fog('#c9d3d8', 11, 40);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.0;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={['#f4f8ff', '#6b655c', 1.05]} />
      {/* warm key from high back-left: rim light on water and steel, soft shadows */}
      <directionalLight
        position={[-3, 14, -6]} intensity={1.9} color="#fff1dd" castShadow
        shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-bias={-0.0004}
        shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-camera-near={1} shadow-camera-far={40}
      />
      {/* cool fill from the camera side */}
      <directionalLight position={[4, 5, 12]} intensity={0.9} color="#d6e6ff" />
      {/* skylight strips over the forming table and the press */}
      <pointLight position={[7.4, 2.4, 3.2]} intensity={1.8} distance={7} decay={1.6} color="#ffe9cf" />
    </>
  );
};

const CameraRig: React.FC = () => {
  const {camera, size} = useThree();
  const {frame} = useSceneTime();
  useLayoutEffect(() => {
    applyCamera(camera as THREE.PerspectiveCamera, frame, size.width / size.height);
  }, [camera, frame, size]);
  applyCamera(camera as THREE.PerspectiveCamera, frame, size.width / size.height);
  return null;
};

/* ---------------------------------------------------------------- factory environment */
const Factory: React.FC<{mats: ReturnType<typeof useMaterials>}> = ({mats}) => {
  const plateA = usePlate('plate_forming.jpg');
  const plateB = usePlate('plate_press.jpg');
  const pillars = useMemo(() => Array.from({length: 9}, (_, i) => -14 + i * 4.5), []);
  return (
    <group>
      {/* L2 hybrid: blurred plates derived from the supplied keyframes as distant environment only */}
      <mesh position={[-6, 4.5, -24]}>
        <planeGeometry args={[52, 12.3]} />
        <meshBasicMaterial map={plateA} fog={false} toneMapped={false} color="#dfe4e8" />
      </mesh>
      <mesh position={[19, 5.5, -23.9]}>
        <planeGeometry args={[26, 18]} />
        <meshBasicMaterial map={plateB} fog={false} toneMapped={false} color="#dfe4e8" />
      </mesh>
      {/* floor grating */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3, -3, -2]} material={mats.floor}>
        <planeGeometry args={[70, 26]} />
      </mesh>
      {/* pillars + upper gallery with yellow rail */}
      {pillars.map((x) => (
        <group key={x}>
          <mesh position={[x, 2, -8.5]} material={mats.steelDark}>
            <boxGeometry args={[0.5, 10, 0.5]} />
          </mesh>
          <mesh position={[x, 3.15, -6.3]} material={mats.yellow}>
            <boxGeometry args={[0.07, 1.1, 0.07]} />
          </mesh>
        </group>
      ))}
      <mesh position={[4, 2.6, -6.8]} material={mats.steelDark}>
        <boxGeometry args={[40, 0.15, 1.6]} />
      </mesh>
      {[3.7, 3.2].map((y) => (
        <mesh key={y} position={[4, y, -6.3]} material={mats.yellow}>
          <boxGeometry args={[40, 0.07, 0.07]} />
        </mesh>
      ))}
      {/* process pipe run */}
      <mesh position={[2, 4.6, -5.2]} rotation={[0, 0, Math.PI / 2]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.22, 0.22, 34, 24]} />
      </mesh>
      {/* front walkway railing (foreground parallax near the press) */}
      {[...Array(6)].map((_, i) => (
        <mesh key={i} position={[5.5 + i * 1.9, -1.15, 2.75]} material={mats.yellow}>
          <boxGeometry args={[0.07, 1.2, 0.07]} />
        </mesh>
      ))}
      {[-0.55, -1.0].map((y) => (
        <mesh key={y} position={[10.3, y, 2.75]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.035, 0.035, 9.6, 12]} />
        </mesh>
      ))}
    </group>
  );
};

/* ---------------------------------------------------------------- forming section */
// converging nozzle from the headbox body down to the slice lip (extruded profile across the machine)
const NOZZLE = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-7.2, 0.46);
  sh.lineTo(-5.7, 0.46);
  sh.lineTo(-5.54, 0.4);
  sh.lineTo(-5.54, 0.35);
  sh.lineTo(-6.2, 0.26);
  sh.lineTo(-7.2, 0.3);
  sh.closePath();
  return new THREE.ExtrudeGeometry(sh, {depth: 3.44, bevelEnabled: false});
})();

const Headbox: React.FC<{mats: ReturnType<typeof useMaterials>}> = ({mats}) => (
  <group>
    {/* main stainless body */}
    <mesh castShadow receiveShadow position={[-6.45, 0.98, 0]} material={mats.steelPlain}>
      <boxGeometry args={[1.5, 1.05, 3.55]} />
    </mesh>
    {/* stiffener ribs */}
    {Array.from({length: 7}, (_, i) => (
      <mesh key={i} castShadow position={[-5.7, 0.98, -1.5 + i * 0.5]} material={mats.steelDark}>
        <boxGeometry args={[0.06, 1.0, 0.06]} />
      </mesh>
    ))}
    {/* front beam with bolt row */}
    <mesh castShadow position={[-5.66, 1.32, 0]} material={mats.steel}>
      <boxGeometry args={[0.16, 0.26, 3.6]} />
    </mesh>
    {Array.from({length: 12}, (_, i) => (
      <mesh key={i} position={[-5.575, 1.32, -1.65 + i * 0.3]} rotation={[0, 0, Math.PI / 2]} material={mats.bolt}>
        <cylinderGeometry args={[0.04, 0.04, 0.035, 6]} />
      </mesh>
    ))}
    {/* tapered nozzle down to the slice lip */}
    <mesh castShadow position={[0, 0, -1.72]} geometry={NOZZLE} material={mats.steelPlain} />
    <mesh position={[-5.56, 0.375, 0]} material={mats.steelDark}>
      <boxGeometry args={[0.05, 0.05, 3.42]} />
    </mesh>
    {/* top cover + inlet manifold */}
    <mesh castShadow position={[-6.45, 1.56, 0]} material={mats.steelDark}>
      <boxGeometry args={[1.62, 0.1, 3.66]} />
    </mesh>
    <mesh castShadow position={[-7.5, 1.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.steelPlain}>
      <cylinderGeometry args={[0.3, 0.22, 3.6, 32]} />
    </mesh>
    {/* yellow lifting lugs */}
    {[-1.2, 1.2].map((z) => (
      <mesh key={z} position={[-6.45, 1.7, z]} material={mats.yellow}>
        <boxGeometry args={[0.35, 0.18, 0.08]} />
      </mesh>
    ))}
    {/* slender blue supports */}
    {[-1.85, 1.85].map((z) =>
      [-7.0, -5.95].map((x) => (
        <mesh key={`${x}${z}`} castShadow position={[x, -0.6, z]} material={mats.blue}>
          <boxGeometry args={[0.22, 3.0, 0.22]} />
        </mesh>
      )),
    )}
    {[-1.85, 1.85].map((z) => (
      <mesh key={z} castShadow position={[-6.47, 0.42, z]} material={mats.blue}>
        <boxGeometry args={[1.4, 0.24, 0.26]} />
      </mesh>
    ))}
  </group>
);

/* Drainage curtains: thin translucent falling-water sheets under the wire, texture scrolls downward. */
const Curtains: React.FC<{t: number}> = ({t}) => {
  const items = useMemo(() => {
    const r = mulberry32(404);
    const tex = makeStreakTexture(21);
    const out: {x: number; z0: number; z1: number; op: number; tex: THREE.Texture; speed: number}[] = [];
    for (let i = 0; i < 15; i++) {
      const x = BREAST_X + 0.55 + i * 0.58 + 0.08;
      const strength = Math.pow(1 - i / 15, 1.3);
      const segs = 3 + Math.floor(r() * 3);
      for (let k = 0; k < segs; k++) {
        const zc = (r() * 2 - 1) * (WEB_Z - 0.2);
        const w = 0.15 + r() * 0.45;
        const tx = tex.clone();
        tx.repeat.set(w * 1.6, 0.8);
        tx.offset.x = r();
        out.push({x, z0: zc - w / 2, z1: zc + w / 2, op: 0.25 + 0.6 * strength * (0.6 + r() * 0.4), tex: tx, speed: 1.4 + r() * 0.6});
      }
    }
    return out;
  }, []);
  return (
    <group>
      {items.map((c, i) => {
        c.tex.offset.y = (c.speed * t) % 1;
        return (
          <mesh key={i} position={[c.x, -0.36, (c.z0 + c.z1) / 2]} rotation={[0, Math.PI / 2, 0]} renderOrder={7}>
            <planeGeometry args={[c.z1 - c.z0, 0.62]} />
            <meshStandardMaterial map={c.tex} transparent opacity={c.op} depthWrite={false} roughness={0.05} metalness={0} color="#e8f6ff" side={THREE.DoubleSide} />
          </mesh>
        );
      })}
    </group>
  );
};

// Pulp jet from the slice lip onto the wire, with flow texture scrolling at jet speed.
const Jet: React.FC<{t: number}> = ({t}) => {
  const {geo, tex, streak} = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 1, 24);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const zz = p.getX(i) * 2 * WEB_Z;
      const s = p.getY(i) + 0.5; // 0 at lip, 1 at landing
      const x = HEADBOX_X + 0.02 + s * 0.6;
      const y = 0.38 - (0.38 - (SHEET_IN + 0.15)) * s * s;
      p.setXYZ(i, x, y, zz);
    }
    g.computeVertexNormals();
    const tx = makePulpTexture(19);
    tx.repeat.set(1.4, 0.6);
    const st = makeStreakTexture(31);
    st.repeat.set(5, 0.7);
    return {geo: g, tex: tx, streak: st};
  }, []);
  tex.offset.y = (V * 2.2 * t) / 0.6;
  streak.offset.y = (V * 3.0 * t) % 1;
  return (
    <group>
      <mesh geometry={geo} renderOrder={4}>
        <meshStandardMaterial map={tex} color="#c4d3d0" transparent opacity={0.6} roughness={0.1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={geo} renderOrder={4} position={[0.012, 0.01, 0]}>
        <meshStandardMaterial map={streak} transparent opacity={0.9} roughness={0.05} color="#ffffff" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
};

const Wire: React.FC<{t: number; mats: ReturnType<typeof useMaterials>}> = ({t, mats}) => {
  const tex = useMemo(() => {
    const w = makeWireTexture();
    w.repeat.set(WIRE_LEN / 0.11, (2 * WIRE_Z) / 0.11);
    return w;
  }, []);
  tex.offset.x = -(V * t) / 0.11;
  const foils = useMemo(() => Array.from({length: 15}, (_, i) => BREAST_X + 0.55 + i * 0.58), []);
  return (
    <group>
      <mesh position={[(BREAST_X + COUCH_X) / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[WIRE_LEN, 2 * WIRE_Z]} />
        <meshStandardMaterial map={tex} alphaTest={0.35} metalness={0.85} roughness={0.32} side={THREE.DoubleSide} />
      </mesh>
      <Roll x={BREAST_X} y={-TABLE_R} r={TABLE_R} len={2 * WIRE_Z + 0.1} t={t} dir={1} mats={mats} />
      <Roll x={COUCH_X} y={-TABLE_R} r={TABLE_R} len={2 * WIRE_Z + 0.1} t={t} dir={1} mats={mats} />
      {foils.map((x) => (
        <Roll key={x} x={x} y={-0.075} r={0.07} len={2 * WIRE_Z - 0.1} t={t} dir={1} mats={mats} caps={false} steelMat={mats.steelDark} />
      ))}
      {/* side frames + legs */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[(BREAST_X + COUCH_X) / 2, -0.3, s * (WIRE_Z + 0.22)]} material={mats.blue}>
            <boxGeometry args={[WIRE_LEN + 0.9, 0.3, 0.18]} />
          </mesh>
          {[-4.6, -1.6, 1.4, 3.9].map((x) => (
            <mesh key={x} position={[x, -1.7, s * (WIRE_Z + 0.22)]} material={mats.blue}>
              <boxGeometry args={[0.22, 2.6, 0.22]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
};

// Save-all trays below the wire (cutaway: front wall dropped so the water is visible).
const Tray: React.FC<{x0: number; x1: number; y: number; z: number; t: number; mats: ReturnType<typeof useMaterials>; dividers?: number}> = ({x0, x1, y, z, t, mats, dividers = 0}) => {
  const cx = (x0 + x1) / 2;
  const len = x1 - x0;
  mats.trayWaterTex.offset.set(mod(t * 0.05, 1), mod(t * 0.11, 1));
  return (
    <group>
      <mesh position={[cx, y - 0.2, 0]} material={mats.steelPlain}>
        <boxGeometry args={[len, 0.05, 2 * z]} />
      </mesh>
      <mesh position={[cx, y + 0.05, -z]} material={mats.steelPlain}>
        <boxGeometry args={[len, 0.55, 0.05]} />
      </mesh>
      <mesh position={[cx, y - 0.1, z]} material={mats.steelPlain}>
        <boxGeometry args={[len, 0.22, 0.05]} />
      </mesh>
      {[x0, x1].map((x) => (
        <mesh key={x} position={[x, y + 0.05, 0]} material={mats.steelPlain}>
          <boxGeometry args={[0.05, 0.55, 2 * z]} />
        </mesh>
      ))}
      {Array.from({length: dividers}, (_, i) => (
        <mesh key={i} position={[x0 + ((i + 1) * len) / (dividers + 1), y - 0.02, 0]} rotation={[0, 0, 0.5]} material={mats.steelPlain}>
          <boxGeometry args={[0.04, 0.42, 2 * z]} />
        </mesh>
      ))}
      <mesh position={[cx, y - 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.trayWater} renderOrder={3}>
        <planeGeometry args={[len - 0.06, 2 * z - 0.06]} />
      </mesh>
    </group>
  );
};

/* Felt loop through the press: path in XY, extruded across Z, texture scrolls at V. */
const Felt: React.FC<{t: number}> = ({t}) => {
  const {geo, tex} = useMemo(() => {
    const pts: [number, number][] = [];
    const rG = 0.22;
    const cy = -FELT_T - rG;
    const rc = rG + FELT_T / 2;
    const xa = 4.6;
    const xb = 13.0;
    for (let y = -2.2; y < cy; y += 0.1) pts.push([xa - rc, y]);
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI - (i / 16) * (Math.PI / 2);
      pts.push([xa + Math.cos(a) * rc, cy + Math.sin(a) * rc]);
    }
    for (let x = xa + 0.1; x < xb; x += 0.1) pts.push([x, -FELT_T / 2]);
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI / 2 - (i / 16) * (Math.PI / 2);
      pts.push([xb + Math.cos(a) * rc, cy + Math.sin(a) * rc]);
    }
    for (let y = cy - 0.1; y > -2.2; y -= 0.1) pts.push([xb + rc, y]);
    const Z = 1.55;
    const n = pts.length;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    let s = 0;
    const layers = [FELT_T / 2, -FELT_T / 2];
    const lengths: number[] = [0];
    for (let i = 1; i < n; i++) {
      s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      lengths.push(s);
    }
    layers.forEach((off, L) => {
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(n - 1, i + 1)];
        const tx = b[0] - a[0];
        const ty = b[1] - a[1];
        const l = Math.hypot(tx, ty);
        const nx = -ty / l;
        const ny = tx / l;
        for (const z of [-Z, Z]) {
          pos.push(pts[i][0] + nx * off, pts[i][1] + ny * off, z);
          uv.push(lengths[i] / 1.5, z > 0 ? 1 : 0);
        }
        if (i < n - 1) {
          const k = L * n * 2 + i * 2;
          idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        }
      }
    });
    // front/back edges
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tx = makeFeltTexture(11);
    tx.repeat.set(1, 3);
    return {geo: g, tex: tx};
  }, []);
  tex.offset.x = -(V * t) / 1.5;
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial map={tex} color="#9fc3c9" roughness={0.9} metalness={0.05} side={THREE.DoubleSide} />
    </mesh>
  );
};

const PressFrame: React.FC<{mats: ReturnType<typeof useMaterials>}> = ({mats}) => (
  <group>
    {[-1, 1].map((s) => (
      <group key={s} position={[PRESS_X, 0, s * 2.42]}>
        {/* bearing housings on the shaft ends */}
        <mesh position={[0, upperPressCenterY, 0]} material={mats.blue} visible={s < 0}>
          <boxGeometry args={[0.52, 0.46, 0.3]} />
        </mesh>
        <mesh position={[0, lowerPressCenterY, 0]} material={mats.blue}>
          <boxGeometry args={[0.52, 0.46, 0.3]} />
        </mesh>
        {/* pedestal under the lower housing; tall stand only on the far side */}
        <mesh position={[0, -2.15, 0]} material={mats.blue}>
          <boxGeometry args={[0.4, 1.75, 0.3]} />
        </mesh>
        {s < 0 && (
          <mesh position={[0.75, -0.2, 0]} material={mats.blue}>
            <boxGeometry args={[0.35, 5.4, 0.4]} />
          </mesh>
        )}
        <mesh position={[0, 2.35, 0]} material={mats.blue} visible={s < 0}>
          <boxGeometry args={[1.9, 0.35, 0.4]} />
        </mesh>
        {/* loading cylinder */}
        <mesh position={[0, 2.95, 0]} material={mats.steelPlain} visible={s < 0}>
          <cylinderGeometry args={[0.18, 0.18, 0.9, 20]} />
        </mesh>
        <mesh position={[0, 3.45, 0]} material={mats.yellow} visible={s < 0}>
          <boxGeometry args={[0.5, 0.12, 0.5]} />
        </mesh>
      </group>
    ))}
  </group>
);

/* ---------------------------------------------------------------- full scene */
export const FormingPressingScene: React.FC = () => {
  const {t} = useSceneTime();
  const mats = useMaterials();

  // Emitters are seeded once; each droplet's state is a pure function of t.
  const em = useMemo(() => {
    const underWire = {
      count: 1000,
      seed: 91,
      floorY: -0.67,
      spawn: (r: () => number) => {
        const x = BREAST_X + 0.35 + (WIRE_LEN - 1.0) * Math.pow(r(), 1.7); // heavier drainage near the headbox
        return {x, y: -0.02, z: (r() * 2 - 1) * (WEB_Z - 0.05), vx: V * (0.5 + r() * 0.4), vy: -r() * 0.3, vz: 0, size: 0.006 + r() * 0.008, period: 0.45 + r() * 0.9, off: r() * 5};
      },
    };
    const splash = {
      count: 260,
      seed: 77,
      floorY: (x: number) => webTop(x) - 0.01,
      spawn: (r: () => number) => ({
        x: BREAST_X + 0.12 + r() * 0.2, y: SHEET_IN + 0.13, z: (r() * 2 - 1) * WEB_Z,
        vx: 0.6 + r() * 1.4, vy: 0.5 + r() * 1.1, vz: (r() - 0.5) * 0.4, size: 0.006 + r() * 0.007, period: 0.35 + r() * 0.4, off: r() * 3,
      }),
    };
    const nipTop = {
      count: 380,
      seed: 55,
      floorY: (x: number) => webTop(x),
      spawn: (r: () => number) => ({
        x: PRESS_X - 0.3 - r() * 0.08, y: 0.07, z: (r() * 2 - 1) * (WEB_Z - 0.05),
        vx: -(0.4 + r() * 1.0), vy: 0.35 + r() * 0.9, vz: (r() - 0.5) * 0.3, size: 0.007 + r() * 0.008, period: 0.35 + r() * 0.45, off: r() * 4,
      }),
    };
    const pressDrain = {
      count: 560,
      seed: 33,
      floorY: -2.55,
      spawn: (r: () => number) => {
        const before = r() < 0.55;
        const x = before ? PRESS_X - PRESS_R - 0.55 + r() * 0.5 : PRESS_X + PRESS_R + 0.15 + r() * 2.7;
        return {x, y: -FELT_T - 0.01, z: (r() * 2 - 1) * 1.45, vx: before ? -0.1 : V * 0.6, vy: -r() * 0.4, vz: 0, size: 0.007 + r() * 0.009, period: 0.75 + r() * 0.7, off: r() * 5};
      },
    };
    return {underWire, splash, nipTop, pressDrain};
  }, []);

  return (
    <>
      <Stage />
      <CameraRig />
      <Factory mats={mats} />
      {/* forming */}
      <Headbox mats={mats} />
      <Jet t={t} />
      <Wire t={t} mats={mats} />
      <Tray x0={BREAST_X + 0.1} x1={COUCH_X - 0.3} y={-0.62} z={1.55} t={t} mats={mats} dividers={3} />
      <Fibres t={t} />
      <PaperWeb t={t} />
      <Curtains t={t} />
      <Droplets t={t} em={em.underWire} mat={mats.water} />
      <Droplets t={t} em={em.splash} mat={mats.water} />
      {/* press */}
      <Felt t={t} />
      <Roll x={4.6} y={-FELT_T - 0.22} r={0.22} len={3.2} t={t} dir={1} mats={mats} />
      <Roll x={13.0} y={-FELT_T - 0.22} r={0.22} len={3.2} t={t} dir={1} mats={mats} />
      <Roll x={PRESS_X} y={upperPressCenterY} r={PRESS_R} len={3.6} t={t} dir={-1} mats={mats} />
      <Roll x={PRESS_X} y={lowerPressCenterY} r={PRESS_R} len={3.6} t={t} dir={1} mats={mats} />
      <PressFrame mats={mats} />
      <Tray x0={6.6} x1={13.6} y={-2.5} z={1.85} t={t} mats={mats} />
      <Droplets t={t} em={em.nipTop} mat={mats.water} />
      <Droplets t={t} em={em.pressDrain} mat={mats.water} />
      <EffectComposer multisampling={4}>
        <Bloom intensity={0.45} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
        <HueSaturation saturation={0.08} />
        <BrightnessContrast contrast={0.06} />
        <Vignette offset={0.32} darkness={0.55} />
      </EffectComposer>
    </>
  );
};
