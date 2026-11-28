/** V2 Scene 03 QC: label layout (overlap / clipping / reserved zones), contrast, camera continuity, mobile sizes. */
import {cardiacState} from '../src/engine/CardiacCycleController';
import {cameraV2, captionCues, LANDSCAPE, PORTRAIT, projectV, type Viewport} from '../src/v2/layout';
import {s03LabelsV2, S03_RANGE} from '../src/v2/RightHeartV2';
import {labelV2Box, labelV2Progress, T2, textWidth} from '../src/v2/typeV2';

let fails = 0;
const check = (n: string, ok: boolean, d = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`);
  if (!ok) fails++;
};
type R = {x: number; y: number; w: number; h: number};
const inter = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const zones = (vp: Viewport): Record<string, R> =>
  vp.kind === 'landscape'
    ? {heading: {x: 96, y: 84, w: 640, h: 330}, captions: {x: 140, y: 940, w: 1640, h: 110}}
    : {heading: {x: 72, y: 96, w: 940, h: 230}, captions: {x: 60, y: 1660, w: 960, h: 150}};

for (const vp of [LANDSCAPE, PORTRAIT]) {
  const issues = new Set<string>();
  let maxVisible = 0;
  for (let f = S03_RANGE.from; f <= S03_RANGE.to; f++) {
    const st = cardiacState(f);
    const vis = s03LabelsV2(vp, st).filter((l) => labelV2Progress(l, f) > 0.05);
    maxVisible = Math.max(maxVisible, vis.length);
    const cam = cameraV2(f, vp);
    for (let i = 0; i < vis.length; i++) {
      const b = labelV2Box(vis[i]);
      if (b.x < 40 || b.y < 40 || b.x + b.w > vp.w - 40 || b.y + b.h > vp.h - 40) issues.add(`${vis[i].id} clipped`);
      for (const [n, z] of Object.entries(zones(vp))) if (inter(b, z)) issues.add(`${vis[i].id}×${n}`);
      for (let j = i + 1; j < vis.length; j++) if (inter(b, labelV2Box(vis[j]))) issues.add(`${vis[i].id}×${vis[j].id} @${f}`);
      for (const a of vis[i].anchors) {
        const A = projectV(a, cam, vp);
        if (A.x < 0 || A.y < 0 || A.x > vp.w || A.y > vp.h) issues.add(`${vis[i].id} anchor off-screen @${f}`);
      }
    }
  }
  check(`[${vp.kind}] labels: no overlap, clipping, zone collision or off-screen anchor`, issues.size === 0, [...issues].slice(0, 6).join('; ') || 'every frame 420–719');
  check(`[${vp.kind}] progressive labels — at most 2 on screen`, maxVisible <= 2, `max ${maxVisible}`);
  // captions must fit their box in ≤ 2 lines
  const maxW = vp.kind === 'landscape' ? 1640 - 68 : 960 - 68;
  const cues = captionCues(vp.kind === 'landscape' ? 52 : 30).filter((c) => c.to >= S03_RANGE.from && c.from <= S03_RANGE.to);
  const worst = Math.max(...cues.map((c) => textWidth(c.text, T2.caption)));
  check(`[${vp.kind}] subtitles fit on one line (est.)`, worst <= maxW, `widest ≈ ${Math.round(worst)} px of ${maxW}`);
  // camera continuity
  let jump = 0;
  for (let f = S03_RANGE.from + 1; f <= S03_RANGE.to; f++) {
    const a = cameraV2(f - 1, vp);
    const b = cameraV2(f, vp);
    jump = Math.max(jump, Math.hypot((b.x - a.x) * b.zoom, (b.y - a.y) * b.zoom));
  }
  check(`[${vp.kind}] camera moves smoothly (max per-frame pan)`, jump < 25, `${jump.toFixed(1)} px/frame`);
}

// WCAG contrast
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const pairs: [string, string, string][] = [
  ['label ink on background (darkest bg)', T2.ink, '#D9E4EF'],
  ['secondary ink on background', T2.inkSoft, '#D9E4EF'],
  ['oxygen-poor label on background', '#1C5FAE', '#D9E4EF'],
  ['caption ink on caption panel', T2.ink, '#FFFFFF'],
  ['"Open" pill text', '#FFFFFF', T2.open],
  ['"Closed" pill text', T2.ink, '#FFFFFF'],
  ['blue particle fill on right-heart cavity', '#2F7FD6', '#D6E4F2'],
  ['blue particle outline on right-heart cavity', '#123C73', '#D6E4F2'],
];
for (const [n, f, b] of pairs) {
  const r = ratio(f, b);
  check(`contrast: ${n}`, r >= (n.includes('particle') ? 3 : 4.5), `${r.toFixed(2)}:1`);
}

// effective on-screen sizes on phones (CSS px) when the video fills the width
for (const w of [375, 390]) {
  const land = w / 1920;
  const port = w / 1080;
  console.log(
    `INFO  ${w}px wide phone — landscape in portrait-held phone: label ${(T2.label * land).toFixed(1)}px, subtitle ${(T2.caption * land).toFixed(1)}px; ` +
      `landscape fullscreen (≈${Math.round((w * 16) / 9)}px wide): label ${(T2.label * ((w * 16) / 9 / 1920)).toFixed(1)}px; ` +
      `portrait cut: label ${(T2.label * port).toFixed(1)}px, subtitle ${(T2.caption * port).toFixed(1)}px, secondary ${(T2.minor * port).toFixed(1)}px`,
  );
}
console.log(fails ? `\n${fails} V2 CHECK(S) FAILED` : '\nALL V2 CHECKS PASSED');
process.exit(fails ? 1 : 0);
