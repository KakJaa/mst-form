// Inspect public/ for the planned artwork + audio and write src/assets/manifest.json.
// The video uses supplied files when present and clearly-labelled procedural stand-ins otherwise.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const pub = path.join(root, 'public');
const planned = {
  art: ['heart_exterior.png', 'lungs.png', 'red_blood_cell.png', 'alveoli.png', 'body_silhouette.png'],
  vo: ['s01', 's02', 's03', 's04', 's05', 's06', 's07'].map((s) => `audio/vo/${s}.wav`),
  audio: ['audio/music.wav', 'audio/heart_sounds.wav', 'audio/sfx.wav'],
};
const exists = (rel) => fs.existsSync(path.join(pub, rel));
const manifest = {
  generatedAt: 'static',
  art: Object.fromEntries(planned.art.map((f) => [f, exists(`assets/${f}`)])),
  vo: Object.fromEntries(planned.vo.map((f) => [f, exists(f)])),
  audio: Object.fromEntries(planned.audio.map((f) => [f, exists(f)])),
};
fs.mkdirSync(path.join(root, 'src/assets'), {recursive: true});
fs.writeFileSync(path.join(root, 'src/assets/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify(manifest, null, 2));
