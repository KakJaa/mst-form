# Narration script — The Journey of a Heartbeat

Voice: calm, professional educational narrator (English). **No narration has been recorded yet.**
Each scene has a timestamped voice-over slot; captions in the video carry the draft text until
recordings are supplied. Record one WAV per scene and drop it in `public/audio/vo/<scene>.wav`,
then run `npm run assets:scan` — the `NarrationTrack` component will place it at the slot start.
After recording, compare each file's length to its slot and adjust `voStart`/`voEnd` in
`src/timeline.ts` (captions re-time automatically; re-run `npx tsx scripts/export-cues.ts`).

| Scene | File | Slot (s) | Words | Text |
|---|---|---|---|---|
| 01 The Incredible Human Pump | `s01.wav` | 0.50 – 5.67 | 13 | Inside your chest, a remarkable muscular pump keeps blood moving throughout your body. |
| 02 Inside the Heart | `s02.wav` | 6.50 – 13.50 | 17 | The heart contains four chambers. Two upper atria receive blood, while two lower ventricles pump it out. |
| 03 Right-Heart Circulation | `s03.wav` | 14.50 – 23.50 | 20 | Oxygen-poor blood returns from the body, enters the right atrium and flows through the tricuspid valve into the right ventricle. |
| 04 Gas Exchange in the Lungs | `s04.wav` | 24.50 – 31.50 | 16 | The right ventricle pumps blood to the lungs, where it releases carbon dioxide and receives oxygen. |
| 05 Left-Heart Circulation | `s05.wav` | 32.50 – 41.50 | 21 | Oxygen-rich blood returns to the left atrium, passes into the left ventricle, and is pumped through the aorta to the body. |
| 06 Electrical Conduction and Heartbeat | `s06.wav` | 42.50 – 53.50 | 22 | Electrical signals coordinate each heartbeat. The atria contract first, followed by the ventricles. Four valves keep blood flowing in the correct direction. |
| 07 Continuous Circulation | `s07.wav` | 54.33 – 59.50 | 12 | This coordinated cycle repeats continuously, delivering oxygen and nutrients throughout your body. |

At ~150 words per minute every line fits its slot (longest: S06, 22 words ≈ 8.8 s in an 11 s slot).
Scene 01 is the tightest: 13 words ≈ 5.2 s in a 5.17 s slot — ask for an unhurried but not slow read,
or start the slot at 0.3 s.

Draft captions: `docs/captions.srt` (generated from `src/timeline.ts`).
