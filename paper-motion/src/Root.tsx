import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Composition, continueRender, delayRender, staticFile} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {FormingPressingScene} from './scene/FormingPressingScene';
import {PlateContext} from './scene/Machinery';
import {FormingPressingOverlay} from './overlay/Overlay';
import {FPS, HEIGHT, SAMPLE_FRAMES, WIDTH} from './timeline';

const PLATES = ['plate_forming.jpg', 'plate_press.jpg'];

// Load backdrop plates before the WebGL canvas mounts so frame 0 is never rendered without them.
const usePlates = () => {
  const [plates, setPlates] = useState<Record<string, THREE.Texture> | null>(null);
  const [handle] = useState(() => delayRender('backdrop plates'));
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    Promise.all(PLATES.map((f) => loader.loadAsync(staticFile(f)).then((tx) => {
      tx.colorSpace = THREE.SRGBColorSpace;
      return [f, tx] as const;
    })))
      .then((entries) => setPlates(Object.fromEntries(entries)))
      .catch((e) => { console.error(e); setPlates({}); });
  }, []);
  useEffect(() => {
    if (plates) continueRender(handle);
  }, [plates, handle]);
  return plates;
};

export const SampleFormingPressing: React.FC<{showPreviewTag?: boolean}> = ({showPreviewTag = true}) => {
  const plates = usePlates();
  return (
    <AbsoluteFill style={{backgroundColor: '#c5d0d6'}}>
      {plates && (
        <ThreeCanvas width={WIDTH} height={HEIGHT} linear={false} shadows gl={{antialias: true, preserveDrawingBuffer: true}} camera={{fov: 34, near: 0.05, far: 220, position: [0, 2, 8]}}>
          <PlateContext.Provider value={plates}>
            <FormingPressingScene />
          </PlateContext.Provider>
        </ThreeCanvas>
      )}
      <FormingPressingOverlay showPreviewTag={showPreviewTag} />
    </AbsoluteFill>
  );
};

export const Root: React.FC = () => (
  <>
    <Composition id="SampleFormingPressing" component={SampleFormingPressing} durationInFrames={SAMPLE_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{showPreviewTag: true}} />
    <Composition id="SampleFormingPressingClean" component={SampleFormingPressing} durationInFrames={SAMPLE_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{showPreviewTag: false}} />
  </>
);
