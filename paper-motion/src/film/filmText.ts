// Scene text: titles + captions (captions/timings are regenerated from the actual film VO by
// audio_tools/build_film_audio.py into src/audio/film_timing.json) + anchored callouts.
import timing from '../audio/film_timing.json';
import type {LabelSpec, SceneText} from './FilmOverlay';

type Timing = Record<string, {captions: {from: number; to: number; caption: string}[]}>;
const T = timing as unknown as Timing;

export const sceneText = (id: string, num: string, title: readonly [string, string], frames: number, labels: LabelSpec[], extra: Partial<SceneText> = {}): SceneText => ({
  num, title, frames, labels, captions: T[id]?.captions ?? [], ...extra,
});
