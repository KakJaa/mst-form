// Narration/caption cue sheet for the V2 sample (local frames, 30 fps).
// Captions are generated from the actual synthesized VO (audio_tools/build_audio.py -> vo_timing.json):
// line onsets come from exact VO placement, the mid-sentence split from Whisper word timestamps.
import timing from './vo_timing.json';

export type Cue = {from: number; to: number; caption: string};
export const CAPTIONS: Cue[] = timing.captions;
export const VO_LINES = timing.lines;
export const NARRATION_05 = 'Watery pulp spreads across a moving mesh. As water drains away, the fibres form a wet sheet.';
export const NARRATION_06 = 'Powerful rollers squeeze out more water, making the sheet thinner and more compact.';
