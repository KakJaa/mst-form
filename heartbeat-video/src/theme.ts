// Art-direction tokens. Red/blue are SCHEMATIC oxygenation indicators only —
// human blood is always red; "blue" marks oxygen-poor blood for teaching.
export const C = {
  navy: '#081525',
  blueGrey: '#19354A',
  oxyRich: '#C43C4E',
  oxyPoor: '#378BD8',
  signal: '#E9B85D',
  label: '#E8F3FA',
  // derived, restrained tones
  muscle: '#5A2A33',
  muscleDeep: '#3A1A22',
  muscleLight: '#8A4450',
  rim: '#9FC4DD',
  fat: '#C9A46A',
  valve: '#E6D6C8',
  dim: 'rgba(232,243,250,0.55)',
  hairline: 'rgba(232,243,250,0.28)',
} as const;

export const FONT = {
  sans: '"Inter", "Helvetica Neue", Arial, sans-serif',
  display: '"Inter", "Helvetica Neue", Arial, sans-serif',
  mono: '"IBM Plex Mono", "DejaVu Sans Mono", monospace',
};

export const VIDEO = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 1800,
} as const;

/** Mix two hex colours. t=0 → a, t=1 → b. */
export const mixHex = (a: string, b: string, t: number): string => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const k = Math.max(0, Math.min(1, t));
  const ch = (s: number) => {
    const x = (pa >> s) & 255;
    const y = (pb >> s) & 255;
    return Math.round(x + (y - x) * k);
  };
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};
