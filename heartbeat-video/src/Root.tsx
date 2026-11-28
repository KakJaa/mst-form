import React from 'react';
import {Composition} from 'remotion';
import {TOTAL_FRAMES} from './timeline';
import {HeartbeatJourney} from './Video';
import {VIDEO} from './theme';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="HeartbeatJourney"
      component={HeartbeatJourney}
      durationInFrames={TOTAL_FRAMES}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{showCaptions: true}}
    />
  </>
);
