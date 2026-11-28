// Master timeline: 7 scenes, exactly 1800 frames @ 30 fps.
export type SceneDef = {
  id: string;
  title: string;
  from: number; // first frame (inclusive)
  to: number; // last frame (inclusive)
  narration: string;
  /** narration slot inside the scene, in frames relative to the scene start */
  voStart: number;
  voEnd: number;
};

export const SCENES: SceneDef[] = [
  {
    id: 's01',
    title: 'The Incredible Human Pump',
    from: 0,
    to: 179,
    narration:
      'Inside your chest, a remarkable muscular pump keeps blood moving throughout your body.',
    voStart: 15,
    voEnd: 170,
  },
  {
    id: 's02',
    title: 'Inside the Heart',
    from: 180,
    to: 419,
    narration:
      'The heart contains four chambers. Two upper atria receive blood, while two lower ventricles pump it out.',
    voStart: 15,
    voEnd: 225,
  },
  {
    id: 's03',
    title: 'Right-Heart Circulation',
    from: 420,
    to: 719,
    narration:
      'Oxygen-poor blood returns from the body, enters the right atrium and flows through the tricuspid valve into the right ventricle.',
    voStart: 15,
    voEnd: 285,
  },
  {
    id: 's04',
    title: 'Gas Exchange in the Lungs',
    from: 720,
    to: 959,
    narration:
      'The right ventricle pumps blood to the lungs, where it releases carbon dioxide and receives oxygen.',
    voStart: 15,
    voEnd: 225,
  },
  {
    id: 's05',
    title: 'Left-Heart Circulation',
    from: 960,
    to: 1259,
    narration:
      'Oxygen-rich blood returns to the left atrium, passes into the left ventricle, and is pumped through the aorta to the body.',
    voStart: 15,
    voEnd: 285,
  },
  {
    id: 's06',
    title: 'Electrical Conduction and Heartbeat',
    from: 1260,
    to: 1619,
    narration:
      'Electrical signals coordinate each heartbeat. The atria contract first, followed by the ventricles. Four valves keep blood flowing in the correct direction.',
    voStart: 15,
    voEnd: 345,
  },
  {
    id: 's07',
    title: 'Continuous Circulation',
    from: 1620,
    to: 1799,
    narration:
      'This coordinated cycle repeats continuously, delivering oxygen and nutrients throughout your body.',
    voStart: 10,
    voEnd: 165,
  },
];

export const sceneDuration = (s: SceneDef) => s.to - s.from + 1;
export const TOTAL_FRAMES = SCENES[SCENES.length - 1].to + 1;
export const sceneAt = (frame: number) =>
  SCENES.find((s) => frame >= s.from && frame <= s.to) ?? SCENES[SCENES.length - 1];
