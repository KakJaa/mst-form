import {useCurrentFrame, useVideoConfig} from 'remotion';

// Inside a <Sequence from={globalFrom}>: local frame + absolute master-timeline seconds.
// Machinery state is a pure function of the absolute time, so every frame renders identically.
export const useClock = (globalFrom: number) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return {frame, t: (frame + globalFrom) / fps, local: frame / fps};
};
