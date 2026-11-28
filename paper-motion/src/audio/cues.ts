// Narration/caption cue sheet for the V2 sample (local frames, 30 fps). Draft timing only:
// re-time against the actual recorded or authorised synthesized VO before the final mix.
export type Cue = {from: number; to: number; caption: string};
export const NARRATION_05 = 'Watery pulp spreads over a moving mesh. Water drains, leaving a wet sheet.';
export const NARRATION_06 = 'Powerful rollers squeeze out more water and compact the sheet.';
export const CAPTIONS: Cue[] = [
  {from: 0, to: 118, caption: 'Pulp spreads across a moving mesh.'},
  {from: 118, to: 240, caption: 'Water drains. Fibres form a wet sheet.'},
  {from: 240, to: 345, caption: 'Rollers squeeze out more water.'},
  {from: 345, to: 450, caption: 'The sheet becomes more compact.'},
];
// Planned SFX beds (no files supplied yet): forming water bed 0–240, roller hum + drip 240–450.
export const SFX_PLAN = [
  {from: 0, to: 250, id: 'forming_water_bed'},
  {from: 230, to: 450, id: 'press_rollers_hum'},
  {from: 300, to: 450, id: 'press_drips'},
];
