// Writes docs/captions.srt and docs/audio_cues.csv from the same timeline data the video uses.
import fs from 'node:fs';
import {CONDUCTION_TIMES} from '../src/components/ElectricalConduction';
import {CAPTIONS} from '../src/components/NarrationTrack';
import {valveEvents} from '../src/engine/CardiacCycleController';
import {SCENES} from '../src/timeline';

const FPS = 30;
const ts = (f: number) => {
  const ms = Math.round((f / FPS) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
const srt = CAPTIONS.map((c, i) => `${i + 1}\n${ts(c.from)} --> ${ts(c.to)}\n${c.text}\n`).join('\n');
fs.writeFileSync('docs/captions.srt', srt);

const rows: string[] = ['time_s,frame,track,cue,notes'];
for (const s of SCENES) rows.push(`${(s.from + s.voStart) / FPS},${s.from + s.voStart},voice-over,${s.id} VO slot start,"slot ends ${((s.from + s.voEnd) / FPS).toFixed(2)} s — ${s.narration.replace(/"/g, "'")}"`);
for (const e of valveEvents(0, 1799))
  rows.push(`${(e.frame / FPS).toFixed(3)},${e.frame.toFixed(1)},heart sounds,${e.type},${e.type === 'S1' ? 'AV (tricuspid+mitral) closure' : 'semilunar (pulmonary+aortic) closure'}`);
const T = CONDUCTION_TIMES;
([['SA node fires', T.saFire - 10], ['atrial wave', T.atrialStart], ['AV node', T.avStart], ['bundle of His', T.hisStart], ['Purkinje', T.branchEnd]] as const).forEach(([n, f]) =>
  rows.push(`${((1260 + f) / FPS).toFixed(3)},${1260 + f},sfx,electrical pulse,${n}`),
);
[150, 185, 722, 800, 818, 935, 1625, 1690].forEach((f) => rows.push(`${(f / FPS).toFixed(3)},${f},sfx,whoosh,camera move / transition`));
rows.push('0,0,music,ambient pad,Dm9 → B♭maj7 → Fmaj7 → Cadd9 → Dm9 (12 s each); 3 s fade in/out');
rows.sort((a, b) => (a.startsWith('time') ? -1 : b.startsWith('time') ? 1 : parseFloat(a) - parseFloat(b)));
fs.writeFileSync('docs/audio_cues.csv', rows.join('\n') + '\n');
console.log(`captions: ${CAPTIONS.length}, cue rows: ${rows.length - 1}`);
