import React, {useLayoutEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {EffectComposer, Bloom, Vignette, BrightnessContrast, HueSaturation, N8AO} from '@react-three/postprocessing';
import {useSceneTime} from './useSceneTime';
import {applyCamera} from './camera';
import {useMaterials, Roll, PaperWeb, WaterLayer, Fibres, Droplets, usePlate, makeWireTexture, makeFeltTexture, rbox, type Mats} from './Machinery';
import {
  V, WEB_Z, WIRE_Z, HEADBOX_X, BREAST_X, COUCH_X, TABLE_R, WIRE_LEN, PRESS_X, PRESS_R, FELT_T,
  SHEET_IN, upperPressCenterY, lowerPressCenterY, webTop, waterHeight, LIFT_X0,
} from './layout';
import {makePulpTexture, makeStreakTexture} from './textures';
import {mulberry32} from '../rng';

const mod = (a: number, b: number) => ((a % b) + b) % b;

/* ---------------------------------------------------------------- procedural industrial-hall reflection environment */
// Original, procedural: warm overhead light strips, cool side windows, mid-grey walls, dark floor.
const buildHallEnvironment = () => {
  const env = new THREE.Scene();
  const hall = new THREE.Mesh(new THREE.BoxGeometry(60, 18, 40), new THREE.MeshBasicMaterial({color: '#a0a6ab', side: THREE.BackSide}));
  hall.position.y = 6;
  env.add(hall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshBasicMaterial({color: '#5d6266'}));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.9;
  env.add(floor);
  const warm = new THREE.MeshBasicMaterial({color: new THREE.Color('#ffe9cc').multiplyScalar(4.2)});
  for (let i = -2; i <= 2; i++) {
    for (const z of [-6, 0, 6]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.9), warm);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(i * 11, 14.8, z);
      env.add(strip);
    }
  }
  const cool = new THREE.MeshBasicMaterial({color: new THREE.Color('#cfe2ff').multiplyScalar(2.6)});
  for (const [x, rz] of [[-29.9, Math.PI / 2], [29.9, -Math.PI / 2]] as const) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(36, 5), cool);
    win.rotation.y = rz;
    win.position.set(x, 8, 0);
    env.add(win);
  }
  // soft bright reflector on the camera side, low: gives rolls a clean lower highlight band
  const front = new THREE.Mesh(new THREE.PlaneGeometry(40, 3), new THREE.MeshBasicMaterial({color: new THREE.Color('#e8eef4').multiplyScalar(1.8)}));
  front.rotation.y = Math.PI;
  front.position.set(0, 1.5, 19.9);
  env.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(50, 4), cool);
  back.position.set(0, 9, -19.9);
  env.add(back);
  // a few blue/yellow machine masses so steel picks up plausible coloured reflections
  const blue = new THREE.MeshBasicMaterial({color: '#2f557a'});
  const yel = new THREE.MeshBasicMaterial({color: '#a88a1c'});
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 2), i % 3 === 0 ? yel : blue);
    b.position.set(-25 + i * 10, -1, i % 2 ? -14 : 14);
    env.add(b);
  }
  return env;
};

const Stage: React.FC = () => {
  const {gl, scene} = useThree();
  useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    scene.environment = pmrem.fromScene(buildHallEnvironment(), 0.035).texture;
    scene.environmentIntensity = 0.85;
    scene.background = new THREE.Color('#c9d2d6');
    scene.fog = new THREE.Fog('#cdd5d8', 13, 44);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.98;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={['#eef3f8', '#6a645b', 0.55]} />
      {/* warm overhead key: soft contact shadows straight under rolls, trays and the web */}
      <directionalLight
        position={[1.5, 16, 3.5]} intensity={2.1} color="#fff3e2" castShadow
        shadow-mapSize-width={4096} shadow-mapSize-height={2048} shadow-bias={-0.00025} shadow-normalBias={0.02} shadow-radius={4}
        shadow-camera-left={-12} shadow-camera-right={18} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-camera-near={4} shadow-camera-far={30}
      />
      {/* cool neutral fill from camera side */}
      <directionalLight position={[3, 4, 14]} intensity={0.55} color="#d9e5f2" />
      {/* cool rim from behind: separates steel edges, water and the web from the background */}
      <directionalLight position={[6, 6, -12]} intensity={1.25} color="#dbe7ff" />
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
const Factory: React.FC<{mats: Mats}> = ({mats}) => {
  const plateA = usePlate('plate_forming.jpg');
  const plateB = usePlate('plate_press.jpg');
  const pillars = useMemo(() => Array.from({length: 9}, (_, i) => -14 + i * 4.5), []);
  return (
    <group>
      {/* L2 hybrid: blurred plates derived from the supplied keyframes, distant environment only */}
      <mesh position={[-6, 4.5, -24]}>
        <planeGeometry args={[52, 12.3]} />
        <meshBasicMaterial map={plateA} fog={false} toneMapped={false} color="#d8dde1" />
      </mesh>
      <mesh position={[19, 5.5, -23.9]}>
        <planeGeometry args={[26, 18]} />
        <meshBasicMaterial map={plateB} fog={false} toneMapped={false} color="#d8dde1" />
      </mesh>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[3, -3, -2]} material={mats.floor}>
        <planeGeometry args={[70, 26]} />
      </mesh>
      {pillars.map((x) => (
        <group key={x}>
          <mesh position={[x, 2, -8.5]} geometry={rbox(0.45, 10, 0.45, 0.04)} material={mats.blue} />
          <mesh position={[x, 3.15, -6.3]} geometry={rbox(0.07, 1.1, 0.07, 0.015)} material={mats.yellow} />
        </group>
      ))}
      <mesh position={[4, 2.6, -6.8]} geometry={rbox(40, 0.15, 1.6, 0.03)} material={mats.steelDark} />
      {[3.7, 3.2].map((y) => (
        <mesh key={y} position={[4, y, -6.3]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.035, 0.035, 40, 10]} />
        </mesh>
      ))}
      <mesh position={[2, 4.6, -5.2]} rotation={[0, 0, Math.PI / 2]} material={mats.steelPlain}>
        <cylinderGeometry args={[0.22, 0.22, 34, 24]} />
      </mesh>
      {/* front walkway railing (selective safety-yellow accent, foreground parallax at the press) */}
      {[...Array(6)].map((_, i) => (
        <mesh key={i} position={[5.5 + i * 1.9, -1.15, 2.95]} geometry={rbox(0.07, 1.2, 0.07, 0.015)} material={mats.yellow} />
      ))}
      {[-0.55, -1.0].map((y) => (
        <mesh key={y} position={[10.3, y, 2.95]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
          <cylinderGeometry args={[0.035, 0.035, 9.6, 12]} />
        </mesh>
      ))}
    </group>
  );
};

/* ---------------------------------------------------------------- forming section */
const NOZZLE = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-7.2, 0.46);
  sh.lineTo(-5.7, 0.46);
  sh.lineTo(-5.54, 0.4);
  sh.lineTo(-5.54, 0.35);
  sh.lineTo(-6.2, 0.26);
  sh.lineTo(-7.2, 0.3);
  sh.closePath();
  return new THREE.ExtrudeGeometry(sh, {depth: 3.44, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2});
})();

const Headbox: React.FC<{mats: Mats}> = ({mats}) => (
  <group>
    <mesh castShadow receiveShadow position={[-6.45, 0.98, 0]} geometry={rbox(1.5, 1.05, 3.55, 0.05)} material={mats.steelPlain} />
    {Array.from({length: 7}, (_, i) => (
      <mesh key={i} castShadow position={[-5.69, 0.98, -1.5 + i * 0.5]} geometry={rbox(0.06, 1.0, 0.06, 0.012)} material={mats.steelDark} />
    ))}
    <mesh castShadow position={[-5.66, 1.32, 0]} geometry={rbox(0.16, 0.26, 3.6, 0.025)} material={mats.steel} />
    {Array.from({length: 12}, (_, i) => (
      <mesh key={i} position={[-5.575, 1.32, -1.65 + i * 0.3]} rotation={[0, 0, Math.PI / 2]} material={mats.bolt}>
        <cylinderGeometry args={[0.04, 0.04, 0.035, 6]} />
      </mesh>
    ))}
    <mesh castShadow position={[0, 0, -1.72]} geometry={NOZZLE} material={mats.steelPlain} />
    <mesh position={[-5.56, 0.375, 0]} geometry={rbox(0.05, 0.05, 3.42, 0.012)} material={mats.steelDark} />
    <mesh castShadow position={[-6.45, 1.56, 0]} geometry={rbox(1.62, 0.1, 3.66, 0.03)} material={mats.steelDark} />
    <mesh castShadow position={[-7.5, 1.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.steelPlain}>
      <cylinderGeometry args={[0.3, 0.22, 3.6, 40]} />
    </mesh>
    {[-1.2, 1.2].map((z) => (
      <mesh key={z} position={[-6.45, 1.7, z]} geometry={rbox(0.35, 0.18, 0.08, 0.02)} material={mats.yellow} />
    ))}
    {[-1.85, 1.85].map((z) =>
      [-7.0, -5.95].map((x) => <mesh key={`${x}${z}`} castShadow position={[x, -0.6, z]} geometry={rbox(0.22, 3.0, 0.22, 0.03)} material={mats.blue} />),
    )}
    {[-1.85, 1.85].map((z) => (
      <mesh key={z} castShadow position={[-6.47, 0.42, z]} geometry={rbox(1.4, 0.24, 0.26, 0.03)} material={mats.blue} />
    ))}
  </group>
);

// Pulp jet from the slice lip onto the wire; lands into the translucent water layer.
const Jet: React.FC<{t: number}> = ({t}) => {
  const {geo, tex, streak} = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 1, 24);
    const p = g.attributes.position as THREE.BufferAttribute;
    const yLand = waterHeight(BREAST_X + 0.05);
    for (let i = 0; i < p.count; i++) {
      const zz = p.getX(i) * 2 * WEB_Z;
      const s = p.getY(i) + 0.5;
      p.setXYZ(i, HEADBOX_X + 0.02 + s * 0.58, 0.37 - (0.37 - yLand) * s * s, zz);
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
        <meshStandardMaterial map={tex} color="#b9c9c4" transparent opacity={0.55} roughness={0.08} side={THREE.DoubleSide} depthWrite={false} envMapIntensity={1.5} />
      </mesh>
      <mesh geometry={geo} renderOrder={5} position={[0.01, 0.008, 0]}>
        <meshStandardMaterial map={streak} transparent opacity={0.75} roughness={0.05} color="#eef6f4" side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
};

const Wire: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const tex = useMemo(() => {
    const w = makeWireTexture();
    w.repeat.set(WIRE_LEN / 0.09, (2 * WIRE_Z) / 0.09);
    return w;
  }, []);
  tex.offset.x = -(V * t) / 0.09;
  const foils = useMemo(() => Array.from({length: 15}, (_, i) => BREAST_X + 0.55 + i * 0.58), []);
  return (
    <group>
      <mesh receiveShadow position={[(BREAST_X + COUCH_X) / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[WIRE_LEN, 2 * WIRE_Z]} />
        <meshStandardMaterial map={tex} alphaTest={0.35} metalness={0.9} roughness={0.3} side={THREE.DoubleSide} envMapIntensity={1.2} />
      </mesh>
      <Roll x={BREAST_X} y={-TABLE_R} r={TABLE_R} len={2 * WIRE_Z + 0.1} t={t} dir={1} mats={mats} />
      <Roll x={COUCH_X} y={-TABLE_R} r={TABLE_R} len={2 * WIRE_Z + 0.1} t={t} dir={1} mats={mats} />
      {foils.map((x) => (
        <Roll key={x} x={x} y={-0.075} r={0.07} len={2 * WIRE_Z - 0.1} t={t} dir={1} mats={mats} caps={false} steelMat={mats.steelDark} />
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh castShadow receiveShadow position={[(BREAST_X + COUCH_X) / 2, -0.3, s * (WIRE_Z + 0.22)]} geometry={rbox(WIRE_LEN + 0.9, 0.3, 0.18, 0.035)} material={mats.blue} />
          {[-4.6, -1.6, 1.4, 3.9].map((x) => (
            <mesh key={x} castShadow position={[x, -1.7, s * (WIRE_Z + 0.22)]} geometry={rbox(0.22, 2.6, 0.22, 0.03)} material={mats.blue} />
          ))}
        </group>
      ))}
    </group>
  );
};

// Save-all trays (cutaway: front wall dropped so collected water is visible).
const Tray: React.FC<{x0: number; x1: number; y: number; z: number; t: number; mats: Mats; dividers?: number}> = ({x0, x1, y, z, t, mats, dividers = 0}) => {
  const cx = (x0 + x1) / 2;
  const len = x1 - x0;
  mats.trayWaterTex.offset.set(mod(t * 0.05, 1), mod(t * 0.11, 1));
  mats.ripple.offset.set(mod(t * 0.04, 1), mod(t * 0.07, 1));
  return (
    <group>
      <mesh receiveShadow position={[cx, y - 0.2, 0]} geometry={rbox(len, 0.05, 2 * z, 0.012)} material={mats.steelPlain} />
      <mesh receiveShadow castShadow position={[cx, y + 0.05, -z]} geometry={rbox(len, 0.55, 0.05, 0.012)} material={mats.steelPlain} />
      <mesh castShadow position={[cx, y - 0.1, z]} geometry={rbox(len, 0.22, 0.05, 0.012)} material={mats.steelPlain} />
      {[x0, x1].map((x) => (
        <mesh key={x} castShadow position={[x, y + 0.05, 0]} geometry={rbox(0.05, 0.55, 2 * z, 0.012)} material={mats.steelPlain} />
      ))}
      {Array.from({length: dividers}, (_, i) => (
        <mesh key={i} position={[x0 + ((i + 1) * len) / (dividers + 1), y - 0.02, 0]} rotation={[0, 0, 0.5]} geometry={rbox(0.04, 0.42, 2 * z, 0.01)} material={mats.steelPlain} />
      ))}
      <mesh receiveShadow position={[cx, y - 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.trayWater} renderOrder={3}>
        <planeGeometry args={[len - 0.06, 2 * z - 0.06]} />
      </mesh>
    </group>
  );
};

// Drainage curtains: thin translucent falling-water sheets under the wire.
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
        out.push({x, z0: zc - w / 2, z1: zc + w / 2, op: 0.18 + 0.5 * strength * (0.6 + r() * 0.4), tex: tx, speed: 1.4 + r() * 0.6});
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
            <meshStandardMaterial map={c.tex} transparent opacity={c.op} depthWrite={false} roughness={0.04} metalness={0} color="#e3efec" side={THREE.DoubleSide} envMapIntensity={1.6} />
          </mesh>
        );
      })}
    </group>
  );
};

/* Felt loop: path in XY extruded across Z, with real thickness, fuzzy darker edges, and a
   wetness tint that darkens after the nip (water taken up from the sheet). */
const FELT_Z = 1.55;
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
    for (let x = xa + 0.05; x < xb; x += 0.05) pts.push([x, -FELT_T / 2]);
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI / 2 - (i / 16) * (Math.PI / 2);
      pts.push([xb + Math.cos(a) * rc, cy + Math.sin(a) * rc]);
    }
    for (let y = cy - 0.1; y > -2.2; y -= 0.1) pts.push([xb + rc, y]);
    const n = pts.length;
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const lengths: number[] = [0];
    for (let i = 1; i < n; i++) lengths.push(lengths[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const wetTint = (x: number, y: number) => {
      // dry (light) before the nip, darker/wetter after; returns brightness factor
      if (y < -0.2) return x > PRESS_X ? 0.72 : 0.9;
      return x < PRESS_X - 0.05 ? 0.95 : 0.7 + 0.1 * Math.min(1, (x - PRESS_X) / 4);
    };
    const normals = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
    // 4 rows per path point: top(-Z), top(+Z), bottom(-Z), bottom(+Z)
    for (let i = 0; i < n; i++) {
      const [nx, ny] = normals[i];
      const f = wetTint(pts[i][0], pts[i][1]);
      for (const off of [FELT_T / 2, -FELT_T / 2]) for (const z of [-FELT_Z, FELT_Z]) {
        pos.push(pts[i][0] + nx * off, pts[i][1] + ny * off, z);
        uv.push(lengths[i] / 1.5, z > 0 ? 1 : 0);
        const e = off < 0 ? 0.8 : 1;
        col.push(f * e, f * e, f * e);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = i * 4;
      const b = (i + 1) * 4;
      idx.push(a, a + 1, b, b, a + 1, b + 1); // top
      idx.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); // bottom
      idx.push(a + 1, a + 3, b + 1, b + 1, a + 3, b + 3); // +Z edge
      idx.push(a, b, a + 2, a + 2, b, b + 2); // -Z edge
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tx = makeFeltTexture(11);
    tx.repeat.set(1, 3);
    return {geo: g, tex: tx};
  }, []);
  tex.offset.x = -(V * t) / 1.5;
  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial map={tex} vertexColors color="#8fa69c" roughness={0.95} metalness={0} side={THREE.DoubleSide} envMapIntensity={0.3} />
    </mesh>
  );
};

// Water collected in the ingoing nip wedge: a thin rippling bead on top of the sheet.
const NipBead: React.FC<{t: number; mats: Mats}> = ({t, mats}) => {
  const geo = useMemo(() => new THREE.CylinderGeometry(1, 1, 2 * WEB_Z - 0.04, 24, 40, false).rotateX(Math.PI / 2), []);
  const r = 0.011 + 0.002 * Math.sin(t * 7.3);
  const x = PRESS_X - Math.sqrt(2 * PRESS_R * 0.012) - 0.03;
  return <mesh geometry={geo} position={[x, webTop(x) + r * 0.6, 0]} scale={[r * 1.8, r, 1]} material={mats.water} renderOrder={8} />;
};

const PressFrame: React.FC<{mats: Mats}> = ({mats}) => (
  <group>
    {[-1, 1].map((s) => (
      <group key={s} position={[PRESS_X, 0, s * 2.42]}>
        <mesh castShadow position={[0, upperPressCenterY, 0]} geometry={rbox(0.52, 0.46, 0.3, 0.04)} material={mats.blue} visible={s < 0} />
        <mesh castShadow position={[0, lowerPressCenterY, 0]} geometry={rbox(0.52, 0.46, 0.3, 0.04)} material={mats.blue} />
        <mesh castShadow position={[0, -2.15, 0]} geometry={rbox(0.4, 1.75, 0.3, 0.035)} material={mats.blue} />
        {s < 0 && (
          <>
            <mesh position={[0.75, -0.2, 0]} geometry={rbox(0.35, 5.4, 0.4, 0.04)} material={mats.blue} />
            <mesh position={[0, 2.35, 0]} geometry={rbox(1.9, 0.35, 0.4, 0.04)} material={mats.blue} />
            <mesh position={[0, 2.95, 0]} material={mats.steelPlain}>
              <cylinderGeometry args={[0.18, 0.18, 0.9, 24]} />
            </mesh>
            <mesh position={[0, 3.45, 0]} geometry={rbox(0.5, 0.12, 0.5, 0.02)} material={mats.yellow} />
          </>
        )}
      </group>
    ))}
  </group>
);

/* ---------------------------------------------------------------- full scene */
export const FormingPressingScene: React.FC = () => {
  const {t} = useSceneTime();
  const mats = useMaterials();

  const em = useMemo(() => {
    const underWire = {
      count: 900,
      seed: 91,
      floorY: -0.67,
      spawn: (r: () => number) => {
        const x = BREAST_X + 0.35 + (WIRE_LEN - 1.0) * Math.pow(r(), 1.7); // heavier drainage near the headbox
        return {x, y: -0.02, z: (r() * 2 - 1) * (WEB_Z - 0.05), vx: V * (0.5 + r() * 0.4), vy: -r() * 0.3, vz: 0, size: 0.005 + r() * 0.007, period: 0.45 + r() * 0.9, off: r() * 5};
      },
    };
    const splash = {
      count: 160,
      seed: 77,
      floorY: (x: number) => waterHeight(x),
      spawn: (r: () => number) => ({
        x: BREAST_X + 0.1 + r() * 0.2, y: waterHeight(BREAST_X + 0.1) + 0.01, z: (r() * 2 - 1) * WEB_Z,
        vx: 0.5 + r() * 1.0, vy: 0.3 + r() * 0.7, vz: (r() - 0.5) * 0.3, size: 0.005 + r() * 0.006, period: 0.3 + r() * 0.35, off: r() * 3,
      }),
    };
    // a few drops pushed back from the nip bead onto the incoming sheet (no spray from metal)
    const nipBack = {
      count: 90,
      seed: 55,
      floorY: (x: number) => webTop(x),
      spawn: (r: () => number) => ({
        x: PRESS_X - 0.2, y: SHEET_IN + 0.03, z: (r() * 2 - 1) * (WEB_Z - 0.08),
        vx: -(0.2 + r() * 0.5), vy: 0.15 + r() * 0.35, vz: (r() - 0.5) * 0.15, size: 0.005 + r() * 0.005, period: 0.25 + r() * 0.35, off: r() * 4,
      }),
    };
    // water carried by the felt drips from its underside into the save-all tray
    const feltDrain = {
      count: 380,
      seed: 33,
      floorY: -2.55,
      spawn: (r: () => number) => {
        const after = r() < 0.8;
        const x = after ? PRESS_X + PRESS_R + 0.2 + r() * 2.6 : PRESS_X - PRESS_R - 0.5 + r() * 0.45;
        return {x, y: -FELT_T - 0.005, z: (r() * 2 - 1) * 1.45, vx: after ? V * 0.6 : 0, vy: -r() * 0.2, vz: 0, size: 0.006 + r() * 0.007, period: 0.8 + r() * 0.9, off: r() * 5};
      },
    };
    return {underWire, splash, nipBack, feltDrain};
  }, []);

  return (
    <>
      <Stage />
      <CameraRig />
      <Factory mats={mats} />
      <Headbox mats={mats} />
      <Jet t={t} />
      <Wire t={t} mats={mats} />
      <Tray x0={BREAST_X + 0.1} x1={COUCH_X - 0.3} y={-0.62} z={1.55} t={t} mats={mats} dividers={3} />
      <Fibres t={t} />
      <PaperWeb t={t} />
      <WaterLayer t={t} mats={mats} />
      <Curtains t={t} />
      <Droplets t={t} em={em.underWire} mat={mats.water} />
      <Droplets t={t} em={em.splash} mat={mats.water} />
      <Felt t={t} />
      <Roll x={4.6} y={-FELT_T - 0.22} r={0.22} len={3.2} t={t} dir={1} mats={mats} />
      <Roll x={13.0} y={-FELT_T - 0.22} r={0.22} len={3.2} t={t} dir={1} mats={mats} />
      <Roll x={PRESS_X} y={upperPressCenterY} r={PRESS_R} len={3.6} t={t} dir={-1} mats={mats} />
      <Roll x={PRESS_X} y={lowerPressCenterY} r={PRESS_R} len={3.6} t={t} dir={1} mats={mats} />
      <PressFrame mats={mats} />
      <Tray x0={6.6} x1={13.6} y={-2.5} z={1.85} t={t} mats={mats} />
      <NipBead t={t} mats={mats} />
      <Droplets t={t} em={em.nipBack} mat={mats.water} />
      <Droplets t={t} em={em.feltDrain} mat={mats.water} />
      <EffectComposer multisampling={4}>
        <N8AO aoRadius={0.14} distanceFalloff={0.25} intensity={1.1} halfRes quality="medium" color="#1c1a17" />
        <Bloom intensity={0.16} luminanceThreshold={0.96} luminanceSmoothing={0.15} mipmapBlur />
        <HueSaturation saturation={0.04} />
        <BrightnessContrast contrast={0.05} />
        <Vignette offset={0.38} darkness={0.4} />
      </EffectComposer>
    </>
  );
};
void LIFT_X0;
