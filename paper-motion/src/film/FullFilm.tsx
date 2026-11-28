import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {PlateContext} from '../scene/Machinery';
import {FormingPressingScene} from '../scene/FormingPressingScene';
import {FormingPressingOverlay} from '../overlay/Overlay';
import {HEIGHT, WIDTH} from '../timeline';
import {FilmOverlay, type SceneText} from './FilmOverlay';
import type {CameraFn} from './cameraPath';
import {SCENES_3D} from './scenes';

const PLATES = ['plate_forming.jpg', 'plate_press.jpg', 'forest_sky.png', 'forest_mid.png', 'plate_chips.jpg', 'plate_pulp.jpg', 'plate_clean.jpg'];

const usePlates = () => {
  const [plates, setPlates] = useState<Record<string, THREE.Texture> | null>(null);
  const [handle] = useState(() => delayRender('film plates'));
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    Promise.all(PLATES.map((f) => loader.loadAsync(staticFile(f)).then((tx) => {
      tx.colorSpace = THREE.SRGBColorSpace;
      return [f, tx] as const;
    })))
      .then((e) => setPlates(Object.fromEntries(e)))
      .catch((e) => { console.error(e); setPlates({}); });
  }, []);
  useEffect(() => {
    if (plates) continueRender(handle);
  }, [plates, handle]);
  return plates;
};

const Canvas: React.FC<{plates: Record<string, THREE.Texture>; children: React.ReactNode}> = ({plates, children}) => (
  <ThreeCanvas width={WIDTH} height={HEIGHT} linear={false} shadows gl={{antialias: true, preserveDrawingBuffer: true}} camera={{fov: 40, near: 0.03, far: 260, position: [0, 2, 8]}}>
    <PlateContext.Provider value={plates}>{children}</PlateContext.Provider>
  </ThreeCanvas>
);

export type FilmScene = {id: string; from: number; frames: number; Scene: React.FC; cam: CameraFn; text: SceneText; last?: boolean};

export const FullFilm: React.FC<{mixSrc?: string}> = ({mixSrc}) => {
  const plates = usePlates();
  return (
    <AbsoluteFill style={{backgroundColor: '#1d2226'}}>
      {plates &&
        SCENES_3D.map((s) => (
          <Sequence key={s.id} from={s.from} durationInFrames={s.frames} name={`Scene ${s.id}`}>
            <Canvas plates={plates}>
              <s.Scene />
            </Canvas>
            <FilmOverlay text={s.text} cam={s.cam} lastScene={s.last} />
          </Sequence>
        ))}
      {plates && (
        <Sequence from={840} durationInFrames={450} name="Scenes 05-06 (approved V2)">
          <Canvas plates={plates}>
            <FormingPressingScene />
          </Canvas>
          <FormingPressingOverlay showPreviewTag={false} />
        </Sequence>
      )}
      {mixSrc && <Audio src={staticFile(mixSrc)} />}
    </AbsoluteFill>
  );
};
