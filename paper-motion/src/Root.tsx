import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Composition, continueRender, delayRender, staticFile, interpolate} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {FormingPressingScene} from './scene/FormingPressingScene';
import {PlateContext} from './scene/Machinery';
import {FormingPressingOverlay} from './overlay/Overlay';
import {FPS, HEIGHT, SAMPLE_FRAMES, WIDTH} from './timeline';
import {SampleFormingPressing as SampleV1} from './v1/SampleV1';
import {FullFilm} from './film/FullFilm';
import {TOTAL_FRAMES} from './timeline';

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

type V2Props = {showPreviewTag?: boolean; voSrc?: string; musicSrc?: string; sfxSrc?: string};

// Audio is prepared but optional: nothing plays unless files are explicitly supplied.
// Music ducks to 25% under VO (VO assumed to span the caption cues).
const AudioBed: React.FC<Omit<V2Props, 'showPreviewTag'>> = ({voSrc, musicSrc, sfxSrc}) => (
  <>
    {voSrc && <Audio src={staticFile(voSrc)} />}
    {musicSrc && <Audio src={staticFile(musicSrc)} volume={(f) => (voSrc ? interpolate(f, [0, 8], [0.6, 0.25], {extrapolateRight: 'clamp'}) : 0.6)} />}
    {sfxSrc && <Audio src={staticFile(sfxSrc)} volume={0.5} />}
  </>
);

export const SampleFormingPressingV2: React.FC<V2Props> = ({showPreviewTag = true, ...audio}) => {
  const plates = usePlates();
  return (
    <AbsoluteFill style={{backgroundColor: '#c9d2d6'}}>
      {plates && (
        <ThreeCanvas width={WIDTH} height={HEIGHT} linear={false} shadows gl={{antialias: true, preserveDrawingBuffer: true}} camera={{fov: 34, near: 0.05, far: 220, position: [0, 2, 8]}}>
          <PlateContext.Provider value={plates}>
            <FormingPressingScene />
          </PlateContext.Provider>
        </ThreeCanvas>
      )}
      <FormingPressingOverlay showPreviewTag={showPreviewTag} />
      <AudioBed {...audio} />
    </AbsoluteFill>
  );
};

export const Root: React.FC = () => (
  <>
    {/* V1 (frozen, unchanged IDs) */}
    <Composition id="SampleFormingPressing" component={SampleV1} durationInFrames={SAMPLE_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{showPreviewTag: true}} />
    <Composition id="SampleFormingPressingClean" component={SampleV1} durationInFrames={SAMPLE_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{showPreviewTag: false}} />
    {/* V2 */}
    <Composition id="SampleFormingPressingV2" component={SampleFormingPressingV2} durationInFrames={SAMPLE_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{showPreviewTag: true}} />
    {/* Full film: 8 scenes, 60 s */}
    <Composition id="FullFilm" component={FullFilm} durationInFrames={TOTAL_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{}} />
    <Composition id="SampleFormingPressingV2Clean" component={SampleFormingPressingV2} durationInFrames={SAMPLE_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{showPreviewTag: false}} />
  </>
);
