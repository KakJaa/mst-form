import React from 'react';
import {AbsoluteFill, Sequence, Audio, staticFile, interpolate, useVideoConfig} from 'remotion';
import {S2Reveal} from './scenes/S2Reveal';
import {S3Exploded} from './scenes/S3Exploded';
import {S4Functions} from './scenes/S4Functions';
import {Grade} from './scenes/Stage';
import {Captions, Disclosure, Line} from './components/Text';
import tl from './data/preview.json';

type TL = {
  durationInFrames: number;
  scenes: Record<string, [number, number]>;
  cuts: number[];
  lines: (Line & {file: string})[];
  sfx: {file: string; frame: number; vol: number; dur?: number}[];
  music: {startFrom: number; vol: number};
};
const T = tl as unknown as TL;

/** Music ducks under narration. */
export const musicVolume = (f: number, fps: number, lines: Line[], base: number, total: number) => {
  const t = f / fps;
  let duck = 0;
  for (const l of lines) {
    const d = interpolate(t, [l.start - 0.25, l.start, l.start + l.dur, l.start + l.dur + 0.35], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    duck = Math.max(duck, d);
  }
  const fadeIn = interpolate(f, [0, 8], [0, 1], {extrapolateRight: 'clamp'});
  const fadeOut = interpolate(f, [total - 20, total], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return base * (1 - 0.7 * duck) * fadeIn * fadeOut;
};

export const Preview: React.FC = () => {
  const {fps} = useVideoConfig();
  const sc = T.scenes;
  return (
    <AbsoluteFill style={{background: '#F6F0E4'}}>
      <Sequence from={sc.s2[0]} durationInFrames={sc.s2[1] - sc.s2[0]}>
        <S2Reveal dur={sc.s2[1] - sc.s2[0]} />
      </Sequence>
      <Sequence from={sc.s3[0]} durationInFrames={sc.s3[1] - sc.s3[0]}>
        <S3Exploded dur={sc.s3[1] - sc.s3[0]} />
      </Sequence>
      <Sequence from={sc.s4[0]} durationInFrames={sc.s4[1] - sc.s4[0]}>
        <S4Functions dur={sc.s4[1] - sc.s4[0]} cuts={T.cuts} />
      </Sequence>
      <Grade />
      <Disclosure y={150} size={34} />
      <Captions lines={T.lines} fps={fps} y={1480} />
      {/* audio */}
      <Audio src={staticFile('audio/music.wav')} startFrom={T.music.startFrom} volume={(f) => musicVolume(f, fps, T.lines, T.music.vol, T.durationInFrames)} />
      {T.lines.map((l) => (
        <Sequence key={l.key} from={Math.round(l.start * fps)}>
          <Audio src={staticFile(`audio/${l.file}`)} volume={1} />
        </Sequence>
      ))}
      {T.sfx.map((s, i) => (
        <Sequence key={i} from={s.frame} durationInFrames={s.dur ?? 90}>
          <Audio src={staticFile(`audio/${s.file}`)} volume={(f) => s.vol * interpolate(f, [(s.dur ?? 90) - 10, s.dur ?? 90], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
export const PREVIEW_FRAMES = T.durationInFrames;
