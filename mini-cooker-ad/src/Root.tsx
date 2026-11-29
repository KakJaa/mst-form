import React from 'react';
import {Composition} from 'remotion';
import {Preview, PREVIEW_FRAMES} from './Preview';

export const Root: React.FC = () => (
  <>
    <Composition id="Preview" component={Preview} width={1080} height={1920} fps={30} durationInFrames={PREVIEW_FRAMES} />
  </>
);
