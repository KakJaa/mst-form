import React from 'react';
import {Audio, Sequence, staticFile} from 'remotion';
import manifest from '../assets/manifest.json';
import {ramp} from '../engine/geometry';
import {SCENES, type SceneDef} from '../timeline';
import {C, FONT} from '../theme';

/**
 * NarrationTrack — timestamped voice-over slots + draft captions.
 * If `public/audio/vo/<scene>.wav` exists (see `npm run assets:scan`), it is played in the
 * scene's slot; otherwise the slot stays silent and captions carry the narration.
 */
export type CaptionCue = {sceneId: string; from: number; to: number; text: string};

const splitCaption = (s: SceneDef): CaptionCue[] => {
  // sentence-level cues, timed proportionally to character count inside the VO slot
  const parts = s.narration.match(/[^.]+\.?/g)!.map((x) => x.trim()).filter(Boolean);
  const merged: string[] = [];
  for (const p of parts) {
    if (merged.length && (merged[merged.length - 1].length + p.length < 70)) merged[merged.length - 1] += ' ' + p;
    else merged.push(p);
  }
  const total = merged.reduce((a, b) => a + b.length, 0);
  const start = s.from + s.voStart;
  const span = s.voEnd - s.voStart;
  let acc = 0;
  return merged.map((text) => {
    const from = start + Math.round((acc / total) * span);
    acc += text.length;
    const to = start + Math.round((acc / total) * span);
    return {sceneId: s.id, from, to, text};
  });
};

export const CAPTIONS: CaptionCue[] = SCENES.flatMap(splitCaption);

export const Captions: React.FC<{frame: number}> = ({frame}) => {
  const cue = CAPTIONS.find((c) => frame >= c.from - 6 && frame <= c.to + 6);
  if (!cue) return null;
  const a = ramp(frame, cue.from - 6, cue.from + 4) * (1 - ramp(frame, cue.to - 2, cue.to + 6));
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 40,
        display: 'flex',
        justifyContent: 'center',
        opacity: a,
      }}
    >
      <div
        style={{
          maxWidth: 1100,
          padding: '10px 26px 12px',
          borderRadius: 10,
          background: 'rgba(8,21,37,0.62)',
          color: C.label,
          fontFamily: FONT.sans,
          fontWeight: 400,
          fontSize: 30,
          lineHeight: 1.35,
          textAlign: 'center',
          letterSpacing: 0.2,
        }}
      >
        {cue.text}
      </div>
    </div>
  );
};

const vo = manifest.vo as Record<string, boolean>;
const au = manifest.audio as Record<string, boolean>;

export const NarrationTrack: React.FC<{muteMusic?: boolean; offset?: number}> = ({muteMusic, offset = 0}) => (
  <>
    {SCENES.map((s) =>
      vo[`audio/vo/${s.id}.wav`] ? (
        <Sequence key={s.id} from={s.from + s.voStart - offset} durationInFrames={s.to - s.from - s.voStart + 1} layout="none">
          <Audio src={staticFile(`audio/vo/${s.id}.wav`)} volume={1} />
        </Sequence>
      ) : null,
    )}
    {au['audio/music.wav'] && !muteMusic && <Audio src={staticFile('audio/music.wav')} startFrom={offset} volume={0.8} />}
    {au['audio/heart_sounds.wav'] && <Audio src={staticFile('audio/heart_sounds.wav')} startFrom={offset} volume={0.9} />}
    {au['audio/sfx.wav'] && <Audio src={staticFile('audio/sfx.wav')} startFrom={offset} volume={0.7} />}
  </>
);
