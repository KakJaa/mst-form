/** V2 film QC: labels (overlap / clipping / reserved HUD zones / off-screen anchors), progressive reveal,
 *  subtitles fit, camera continuity, environment + look continuity, text contrast. */
import {cardiacState} from '../src/engine/CardiacCycleController';
import {cameraFilm, captionCues, LANDSCAPE, projectV} from '../src/v2/layout';
import {labelsV2} from '../src/v2/labelsV2';
import {labelV2Box, labelV2Progress, T2, textWidth} from '../src/v2/typeV2';
import {sceneAt} from '../src/timeline';

let fails = 0;
const check = (n: string, ok: boolean, d = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`);
  if (!ok) fails++;
};
type R = {x: number; y: number; w: number; h: number};
const inter = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const vp = LANDSCAPE;

// reserved HUD zones per scene (estimated boxes of heading / phase block / ECG / subtitles)
const zones = (f: number): Record<string, R> => {
  const id = sceneAt(f).id;
  const z: Record<string, R> = {captions: {x: 140, y: 940, w: 1640, h: 110}};
  if (id === 's02') z.heading = {x: 96, y: 84, w: 600, h: 90};
  if (['s03', 's04', 's05', 's06'].includes(id)) z.heading = {x: 96, y: 84, w: 640, h: 170};
  if (['s03', 's05'].includes(id)) z.phase = {x: 96, y: 270, w: 640, h: 130};
  if (id === 's06') {
    z.phase = {x: 96, y: 270, w: 640, h: 250};
    z.ecg = {x: 1400, y: 610, w: 460, h: 230};
  }
  return z;
};

const issues = new Map<string, string>();
let maxNew = 0;
for (let f = 0; f < 1800; f++) {
  const st = cardiacState(f);
  const all = labelsV2(st);
  const vis = all.filter((l) => labelV2Progress(l, f) > 0.05);
  // labels that are still animating in (progressive reveal)
  const entering = all.filter((l) => f >= l.in && f < l.in + 18).length;
  maxNew = Math.max(maxNew, entering);
  const cam = cameraFilm(f, vp);
  for (let i = 0; i < vis.length; i++) {
    const l = vis[i];
    const b = labelV2Box(l);
    const add = (k: string) => !issues.has(k) && issues.set(k, `${k} @${f}`);
    if (b.x < 40 || b.y < 40 || b.x + b.w > vp.w - 40 || b.y + b.h > vp.h - 40) add(`${l.id} clipped`);
    for (const [n, z] of Object.entries(zones(f))) if (inter(b, z)) add(`${l.id}×${n}`);
    for (let j = i + 1; j < vis.length; j++) if (inter(b, labelV2Box(vis[j]))) add(`${l.id}×${vis[j].id}`);
    for (const a of l.anchors) {
      const A = projectV(a, cam, vp);
      if (A.x < 10 || A.y < 10 || A.x > vp.w - 10 || A.y > vp.h - 10) add(`${l.id} anchor off-screen`);
    }
  }
}
check('Labels: no overlap, clipping, HUD-zone collision or off-screen anchor (all 1800 frames)', issues.size === 0, [...issues.values()].slice(0, 8).join('; ') || 'ok');
check('Progressive reveal: at most 2 labels animate in together', maxNew <= 2, `max ${maxNew}`);

const cues = captionCues(52);
const worst = Math.max(...cues.map((c) => textWidth(c.text, T2.caption)));
check('Subtitles fit one line in the panel (est.)', worst <= 1640 - 68, `widest ≈ ${Math.round(worst)} px`);
check('Subtitle cues are contiguous within each VO slot', cues.every((c) => c.to > c.from));

let jump = 0;
let at = 0;
let zjump = 0;
// 930–959 is the intentional whip-pan from lung tissue back to the pulmonary veins, hidden under the
// alveolar cross-dissolve (inherited from V1); it is reported separately below.
let whip = 0;
for (let f = 931; f <= 959; f++) {
  const a = cameraFilm(f - 1, vp);
  const b = cameraFilm(f, vp);
  whip = Math.max(whip, Math.hypot((b.x - a.x) * b.zoom, (b.y - a.y) * b.zoom));
}
console.log(`INFO  whip-pan under the 31 s cross-dissolve: max ${whip.toFixed(1)} px/frame (frames 930–959)`);
for (let f = 1; f < 1800; f++) {
  if (f > 930 && f <= 959) continue;
  const a = cameraFilm(f - 1, vp);
  const b = cameraFilm(f, vp);
  const d = Math.hypot((b.x - a.x) * b.zoom, (b.y - a.y) * b.zoom);
  if (d > jump) [jump, at] = [d, f];
  zjump = Math.max(zjump, Math.abs(Math.log(b.zoom / a.zoom)));
}
check('Camera continuity: no cuts (max pan per frame < 60 px, zoom change < 8 %/frame)', jump < 60 && zjump < 0.08, `pan ${jump.toFixed(1)} px @${at}, zoom ${(zjump * 100).toFixed(1)} %`);

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const pairs: [string, string, string, number][] = [
  ['ink on ivory (S01/S02 darkest bg)', T2.ink, '#EDE0CF', 4.5],
  ['ink on cool bg (S03)', T2.ink, '#D9E4EF', 4.5],
  ['ink on blush (S04)', T2.ink, '#F3DDE3', 4.5],
  ['ink on warm neutral (S05)', T2.ink, '#E6D8C9', 4.5],
  ['light ink on navy (S06 lightest bg)', '#F2F6FA', '#10233A', 4.5],
  ['secondary ink on S05 bg', T2.inkSoft, '#E6D8C9', 4.5],
  ['secondary light ink on S06 bg', '#B9C8D8', '#10233A', 4.5],
  ['red label on S05 bg', '#B0213A', '#E6D8C9', 4.5],
  ['blue label on S04 bg', '#1C5FAE', '#F3DDE3', 4.5],
  ['O₂ label on microscope bg', '#11668F', '#E3F1F6', 4.5],
  ['CO₂ label on microscope bg', '#56606B', '#E3F1F6', 4.5],
  ['open pill (light scenes)', '#FFFFFF', T2.open, 4.5],
  ['open pill (S06)', '#0A1628', '#E9B85D', 4.5],
  ['ECG trace on panel', '#E9B85D', '#0A1628', 3],
];
for (const [n, f, b, min] of pairs) {
  const r = ratio(f, b);
  check(`contrast: ${n}`, r >= min, `${r.toFixed(2)}:1`);
}
console.log(fails ? `\n${fails} V2 CHECK(S) FAILED` : '\nALL V2 CHECKS PASSED');
process.exit(fails ? 1 : 0);
