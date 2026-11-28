import React from 'react';
import {Composition} from 'remotion';
import {TOTAL_FRAMES} from './timeline';
import {HeartbeatJourney} from './Video';
import {VIDEO} from './theme';
import './v2/fontsV2';
import {HeartbeatJourneyV2} from './v2/V2Film';

export const RemotionRoot: React.FC = () => (
  <>
    {/* V2 — premium editorial redesign (current) */}
    <Composition
      id="HeartbeatJourneyV2"
      component={HeartbeatJourneyV2}
      durationInFrames={TOTAL_FRAMES}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{showCaptions: true}}
    />
    {/* V1 — original dark technical film, kept unchanged for comparison / rollback */}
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
