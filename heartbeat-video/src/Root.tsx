import React from 'react';
import {Composition} from 'remotion';
import {TOTAL_FRAMES} from './timeline';
import {HeartbeatJourney} from './Video';
import {VIDEO} from './theme';
import './v2/fontsV2';
import {RightHeartV2, RightHeartV2Portrait, S03_RANGE} from './v2/RightHeartV2';

const S03_LEN = S03_RANGE.to - S03_RANGE.from + 1;

export const RemotionRoot: React.FC = () => (
  <>
    {/* V1 — original film (unchanged) */}
    <Composition
      id="HeartbeatJourney"
      component={HeartbeatJourney}
      durationInFrames={TOTAL_FRAMES}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={{showCaptions: true}}
    />
    {/* V2 — redesign review cut: Scene 03 only (frames 420–719 of the film) */}
    <Composition id="V2-Scene03" component={RightHeartV2} durationInFrames={S03_LEN} fps={30} width={1920} height={1080} defaultProps={{showCaptions: true}} />
    <Composition id="V2-Scene03-Portrait" component={RightHeartV2Portrait} durationInFrames={S03_LEN} fps={30} width={1080} height={1920} defaultProps={{showCaptions: true}} />
  </>
);
