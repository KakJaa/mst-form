import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Kitchen} from '../components/Kitchen';
import {Cooker} from '../components/Cooker';
import {Headline} from '../components/Text';
import {Stage} from './Stage';
import {easeOut, tw, easeIO} from '../lib/anim';

/** Scene 02 — clean premium kitchen, cinematic product entrance. */
export const S2Reveal: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const enter = tw(f, 0, 38, 0, 1, easeOut);
  const yaw = -52 + 38 * tw(f, 0, dur, 0, 1, easeOut);
  const lift = (1 - enter) * 520;
  const camS = 1.12 - 0.08 * tw(f, 0, dur, 0, 1, easeIO);
  const camX = -30 + 30 * tw(f, 0, dur);
  const sheen = tw(f, 22, 62, -0.1, 1.2, easeIO);
  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${1.04 + 0.03 * tw(f, 0, dur)}) translateX(${-12 * tw(f, 0, dur)}px)`}}>
        <Kitchen blur={7} drift={f} />
      </div>
      <Stage cam={{s: camS, x: camX}}>
        <g transform={`translate(540,${1010 + lift}) scale(1.22)`}>
          <Cooker id="s2" yaw={yaw} steamer={false} sheen={sheen} shadow={enter} />
        </g>
      </Stage>
      <Headline text="1 periuk, pelbagai fungsi" accent={['pelbagai', 'fungsi']} start={8} end={dur + 20} y={250} />
    </AbsoluteFill>
  );
};
