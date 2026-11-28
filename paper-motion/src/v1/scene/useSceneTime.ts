import {useCurrentFrame, useVideoConfig} from 'remotion';
import {SAMPLE_FROM} from '../timeline';

// Local frame -> absolute seconds on the master timeline. Machinery state is a pure
// function of this, so the sample and the full film render identical motion.
export const useSceneTime = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return {frame, t: (frame + SAMPLE_FROM) / fps};
};
