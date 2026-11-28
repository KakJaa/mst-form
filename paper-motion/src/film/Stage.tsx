import React, {useLayoutEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {EffectComposer, Bloom, Vignette, BrightnessContrast, HueSaturation, N8AO} from '@react-three/postprocessing';
import {applyCameraFn, type CameraFn} from './cameraPath';

export type Preset = 'factory' | 'forest' | 'warmRoom' | 'digester' | 'cool';

// Procedural reflection environments (original): same construction as the approved V2 hall.
const buildEnv = (preset: Preset) => {
  const env = new THREE.Scene();
  const wall = {factory: '#a0a6ab', forest: '#8fb0c8', warmRoom: '#b49c84', digester: '#a39a90', cool: '#98aab6'}[preset];
  const floor = {factory: '#5d6266', forest: '#3f5a33', warmRoom: '#5a4434', digester: '#5d5a56', cool: '#56636b'}[preset];
  const hall = new THREE.Mesh(new THREE.BoxGeometry(60, 18, 40), new THREE.MeshBasicMaterial({color: wall, side: THREE.BackSide}));
  hall.position.y = 6;
  env.add(hall);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshBasicMaterial({color: floor}));
  fl.rotation.x = -Math.PI / 2;
  fl.position.y = -2.9;
  env.add(fl);
  const warmCol = preset === 'forest' ? '#ffd9a0' : preset === 'warmRoom' ? '#ffd2a0' : '#ffe9cc';
  const warm = new THREE.MeshBasicMaterial({color: new THREE.Color(warmCol).multiplyScalar(preset === 'forest' ? 6 : 4.2)});
  if (preset === 'forest') {
    const sun = new THREE.Mesh(new THREE.CircleGeometry(4, 32), warm);
    sun.position.set(-20, 8, -19.5);
    env.add(sun);
  } else {
    for (let i = -2; i <= 2; i++) for (const z of [-6, 0, 6]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.9), warm);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(i * 11, 14.8, z);
      env.add(strip);
    }
  }
  const cool = new THREE.MeshBasicMaterial({color: new THREE.Color(preset === 'warmRoom' ? '#fff0dc' : '#cfe2ff').multiplyScalar(2.6)});
  for (const [x, rz] of [[-29.9, Math.PI / 2], [29.9, -Math.PI / 2]] as const) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(36, 5), cool);
    win.rotation.y = rz;
    win.position.set(x, 8, 0);
    env.add(win);
  }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(40, 3), new THREE.MeshBasicMaterial({color: new THREE.Color('#e8eef4').multiplyScalar(1.8)}));
  front.rotation.y = Math.PI;
  front.position.set(0, 1.5, 19.9);
  env.add(front);
  return env;
};

type LightRig = {hemi: [string, string, number]; key: {pos: [number, number, number]; color: string; intensity: number}; fill: [string, number]; rim: [string, number]; bg: string; fog: [string, number, number]; exposure: number; envI: number};
const RIGS: Record<Preset, LightRig> = {
  factory: {hemi: ['#eef3f8', '#6a645b', 0.55], key: {pos: [1.5, 16, 3.5], color: '#fff3e2', intensity: 2.1}, fill: ['#d9e5f2', 0.55], rim: ['#dbe7ff', 1.25], bg: '#c9d2d6', fog: ['#cdd5d8', 13, 44], exposure: 0.98, envI: 0.85},
  forest: {hemi: ['#fff1d6', '#3d5530', 0.75], key: {pos: [-14, 9, -10], color: '#ffd59a', intensity: 2.8}, fill: ['#b9d4ff', 0.45], rim: ['#ffe2b0', 1.0], bg: '#f1d7a6', fog: ['#e9d5ad', 14, 90], exposure: 1.0, envI: 0.7},
  warmRoom: {hemi: ['#fff2e0', '#5a4434', 0.6], key: {pos: [-6, 7, 4], color: '#ffe0b8', intensity: 2.4}, fill: ['#dfe8f5', 0.4], rim: ['#ffd9a8', 0.9], bg: '#d9c4a8', fog: ['#d9c4a8', 12, 40], exposure: 1.0, envI: 0.8},
  digester: {hemi: ['#fff0dc', '#5d5048', 0.55], key: {pos: [2, 15, 5], color: '#ffe7c8', intensity: 2.0}, fill: ['#d9e5f2', 0.5], rim: ['#ffd2a0', 1.1], bg: '#cfd0cc', fog: ['#d2d2cc', 13, 46], exposure: 0.98, envI: 0.85},
  cool: {hemi: ['#e8f3ff', '#566670', 0.6], key: {pos: [1.5, 16, 3.5], color: '#f4f8ff', intensity: 2.0}, fill: ['#d0e6ff', 0.6], rim: ['#cfe8ff', 1.3], bg: '#c6d4dc', fog: ['#c9d6dd', 12, 42], exposure: 0.98, envI: 0.9},
};

export const FilmStage: React.FC<{preset: Preset; shadowBox?: [number, number, number, number]; keyTarget?: [number, number, number]}> = ({preset, shadowBox = [-12, 18, 6, -6], keyTarget}) => {
  const {gl, scene} = useThree();
  const rig = RIGS[preset];
  useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    scene.environment = pmrem.fromScene(buildEnv(preset), 0.035).texture;
    scene.environmentIntensity = rig.envI;
    scene.background = new THREE.Color(rig.bg);
    scene.fog = new THREE.Fog(...rig.fog);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = rig.exposure;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }, [gl, scene, preset, rig]);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...(keyTarget ?? [0, 0, 0]));
    return o;
  }, [keyTarget]);
  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={rig.hemi} />
      <directionalLight
        position={keyTarget ? [rig.key.pos[0] + keyTarget[0], rig.key.pos[1] + keyTarget[1], rig.key.pos[2] + keyTarget[2]] : rig.key.pos}
        target={target} intensity={rig.key.intensity} color={rig.key.color} castShadow
        shadow-mapSize-width={4096} shadow-mapSize-height={2048} shadow-bias={-0.00025} shadow-normalBias={0.02} shadow-radius={4}
        shadow-camera-left={shadowBox[0]} shadow-camera-right={shadowBox[1]} shadow-camera-top={shadowBox[2]} shadow-camera-bottom={shadowBox[3]} shadow-camera-near={1} shadow-camera-far={60}
      />
      <directionalLight position={[3, 4, 14]} intensity={rig.fill[1]} color={rig.fill[0]} />
      <directionalLight position={[6, 6, -12]} intensity={rig.rim[1]} color={rig.rim[0]} />
    </>
  );
};

export const CameraRig: React.FC<{fn: CameraFn; frame: number}> = ({fn, frame}) => {
  const {camera, size} = useThree();
  useLayoutEffect(() => {
    applyCameraFn(camera as THREE.PerspectiveCamera, fn, frame, size.width / size.height);
  }, [camera, fn, frame, size]);
  applyCameraFn(camera as THREE.PerspectiveCamera, fn, frame, size.width / size.height);
  return null;
};

// Same post chain as approved V2 (small-radius AO, restrained bloom, gentle grade).
export const FilmPost: React.FC<{bloom?: number; warm?: number}> = ({bloom = 0.16, warm = 0}) => (
  <EffectComposer multisampling={4}>
    <N8AO aoRadius={0.14} distanceFalloff={0.25} intensity={1.1} halfRes quality="medium" color="#1c1a17" />
    <Bloom intensity={bloom} luminanceThreshold={0.94} luminanceSmoothing={0.15} mipmapBlur />
    <HueSaturation saturation={0.04 + warm * 0.04} />
    <BrightnessContrast contrast={0.05} />
    <Vignette offset={0.38} darkness={0.4} />
  </EffectComposer>
);
