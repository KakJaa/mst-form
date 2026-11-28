/**
 * Automated QC for "The Journey of a Heartbeat". Run: npm test
 * Each check prints PASS/FAIL with numbers; exit code 1 on any FAIL.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import {CO2, MEMBRANE_Y, O2} from '../src/components/AlveolarExchange';
import {labelBox} from '../src/components/AnatomicalLabel';
import {layerMask} from '../src/components/BloodParticles';
import {cameraAt} from '../src/components/CameraRig';
import {CONDUCTION_TIMES} from '../src/components/ElectricalConduction';
import {LA_CAVITY, LV_CAVITY, RA_CAVITY, RV_CAVITY, SEPTUM, VESSELS} from '../src/engine/anatomy';
import {AORTA_ARCH, AORTA_DESC} from '../src/components/HeartAnatomy';
import {LUNG_BRANCHES} from '../src/components/PulmonaryCirculation';
import {cardiacState, phiAt, PHASE, valveEvents} from '../src/engine/CardiacCycleController';
import {activationFrom, warp, warpAll} from '../src/engine/ChamberContraction';
import {getRoute, ROUTE_DEFS, type Layer} from '../src/engine/flowRoutes';
import {distToPolygon, pointInPolygon, sampleSpline, tubePolygon, type P} from '../src/engine/geometry';
import {simulate} from '../src/engine/particles';
import {CAPTIONS} from '../src/components/NarrationTrack';
import {director, SIMS, type SimKey} from '../src/scenes/director';
import {ALL_LABELS, labelProgress} from '../src/scenes/labels';
import {SCENES, TOTAL_FRAMES} from '../src/timeline';

let failures = 0;
const report: string[] = [];
const check = (name: string, ok: boolean, detail = '') => {
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`;
  console.log(line);
  report.push(line);
  if (!ok) failures++;
};

// 1 ── duration & scene table ────────────────────────────────────────────────
const expected = [
  [0, 179],
  [180, 419],
  [420, 719],
  [720, 959],
  [960, 1259],
  [1260, 1619],
  [1620, 1799],
];
check('Total frames = 1800 (60 s @ 30 fps)', TOTAL_FRAMES === 1800, `${TOTAL_FRAMES}`);
check(
  'Scene frame ranges match brief and are contiguous',
  SCENES.every((s, i) => s.from === expected[i][0] && s.to === expected[i][1]),
  SCENES.map((s) => `${s.id}:${s.from}-${s.to}`).join(' '),
);

// 2 ── valve sequencing ───────────────────────────────────────────────────────
let bothOpen = 0;
const allClosed: number[] = [];
for (let f = 0; f < 1800; f++) {
  const v = cardiacState(f).valves;
  if ((v.tricuspid > 0.05 && v.pulmonary > 0.05) || (v.mitral > 0.05 && v.aortic > 0.05)) bothOpen++;
  if (v.tricuspid < 0.02 && v.mitral < 0.02 && v.pulmonary < 0.02 && v.aortic < 0.02) allClosed.push(f);
}
check('AV and semilunar valves of a side are never open together', bothOpen === 0, `${bothOpen} violating frames`);
const inWin = (a: number, b: number) => allClosed.filter((f) => f >= a && f <= b).length;
check('S06 isovolumetric contraction: all four valves closed (49–49.5 s)', inWin(1471, 1484) >= 8, `${inWin(1470, 1485)} frames`);
check('S06 isovolumetric relaxation: all four valves closed (51.5–52 s)', inWin(1546, 1559) >= 8, `${inWin(1545, 1560)} frames`);
const vs = (f: number) => cardiacState(f).valves;
check('S03 17–20 s: tricuspid open, pulmonary closed (filling)', [520, 560, 595].every((f) => vs(f).tricuspid > 0.9 && vs(f).pulmonary < 0.05));
check('S03 22–24 s: tricuspid closed, pulmonary opens (ejection)', vs(700).tricuspid < 0.05 && vs(700).pulmonary > 0.9 && vs(665).pulmonary < 0.05);
check('S05 35–37 s: mitral open, aortic closed', [1060, 1090].every((f) => vs(f).mitral > 0.9 && vs(f).aortic < 0.05));
check('S05 37–38 s: mitral closed (isovolumetric), 38–42 s aortic open', vs(1125).mitral < 0.05 && vs(1125).aortic < 0.05 && vs(1180).aortic > 0.9);
check('Ventricles contract together (shared activation for RV and LV)', (() => {
  for (let f = 0; f < 1800; f += 7) {
    const a = activationFrom(cardiacState(f));
    if (a.rv !== a.lv || a.ra !== a.la) return false;
  }
  return true;
})());
const ev = valveEvents(0, 1799);
const s1ok = ev.filter((e) => e.type === 'S1').every((e) => Math.abs((e.phi % 1) - PHASE.atrialEnd) < 1e-9);
const s2ok = ev.filter((e) => e.type === 'S2').every((e) => Math.abs((e.phi % 1) - PHASE.ejectEnd) < 1e-9);
check('S1 cues at AV-valve closure, S2 at semilunar closure', s1ok && s2ok, `${ev.length} heart-sound events`);

// 3 ── electrical conduction order and electro-mechanical lag ───────────────────
const T = CONDUCTION_TIMES;
const order = [T.saFire, T.atrialStart, T.atrialEnd, T.avEnd, T.hisEnd, T.branchEnd, T.purkinjeEnd];
check('Conduction order SA → atria → AV delay → His → branches → Purkinje', order.every((v, i) => i === 0 || v >= order[i - 1]), order.join(' < '));
const firstFrameWhere = (from: number, pred: (f: number) => boolean) => {
  for (let f = from; f < 1800; f++) if (pred(f)) return f;
  return -1;
};
const atrialContractOnset = firstFrameWhere(1260, (f) => cardiacState(f).atrial > 0.02);
const ventContractOnset = firstFrameWhere(1400, (f) => (phiAt(f) % 1) >= PHASE.atrialEnd);
check('Atrial contraction follows atrial depolarisation', atrialContractOnset > 1260 + T.atrialStart, `depol ${1260 + T.atrialStart}, contraction ${atrialContractOnset}`);
check('Ventricular contraction follows Purkinje activation', ventContractOnset >= 1260 + T.purkinjeEnd, `Purkinje done ${1260 + T.purkinjeEnd}, contraction ${ventContractOnset}`);

// 4 ── circulation pathway order in route definitions ───────────────────────────
const gateOrder = (id: string) => getRoute(id).gates.map((g) => g.valve).join('>');
check('Right-heart routes pass tricuspid then pulmonary', ['svc-lpa', 'svc-rpa', 'ivc-lpa', 'ivc-rpa'].every((r) => gateOrder(r) === 'tricuspid>pulmonary'));
check('Left-heart routes pass mitral then aortic', ['lpvs-desc', 'lpvi-desc', 'lpvs-brachio', 'lpvi-lcca', 'rpv-desc'].every((r) => gateOrder(r) === 'mitral>aortic'));
check(
  'Pulmonary arteries oxygen-poor, pulmonary veins oxygen-rich (route indicators)',
  ROUTE_DEFS.filter((r) => r.id.startsWith('pa-')).every((r) => r.oxy === 'poor') && ROUTE_DEFS.filter((r) => r.id.includes('pv')).every((r) => r.oxy === 'rich'),
);

// 5 ── particles: direction, valves, confinement, septum ───────────────────────
const polyCache = new Map<string, P[][]>();
const layerPolys = (layer: Layer, f: number): P[][] => {
  const st = cardiacState(f);
  const act = activationFrom(st, director(f).gain);
  const key = `${layer}:${f}`;
  if (polyCache.has(key)) return polyCache.get(key)!;
  // rebuild the same shapes as layerMask (polygons rather than path strings)
  void layerMask;
  const cav = (c: P[]) => sampleSpline(warpAll(c, act), true, 10);
  const lum = (v: {c: P[]; hw: number}) => tubePolygon(v.c, v.hw - 1);
  const polys: Record<Layer, () => P[][]> = {
    chambers: () => [cav(RA_CAVITY), cav(LA_CAVITY), cav(LV_CAVITY), ...(['svc', 'ivc', 'lpvSup', 'lpvInf', 'brachio', 'lcca', 'lsub'] as const).map((k) => lum(VESSELS[k])), lum(AORTA_ARCH)],
    rv: () => [cav(RV_CAVITY), lum(VESSELS.pulmonaryTrunk)],
    front: () => [lum(VESSELS.lpa)],
    lung: () => LUNG_BRANCHES.map(lum),
    behind: () => [lum(VESSELS.rpa), lum(VESSELS.rpvSup), lum(VESSELS.rpvInf), lum(AORTA_DESC)],
  };
  const r = polys[layer]();
  polyCache.set(key, r);
  return r;
};

for (const key of Object.keys(SIMS) as SimKey[]) {
  const spec = SIMS[key];
  const frames = simulate(spec);
  const routes = spec.routes.map(getRoute);
  let backward = 0;
  let closedCross = 0;
  let crossings = 0;
  let outside = 0;
  let outsideHard = 0;
  let septum = 0;
  let samples = 0;
  for (let i = 1; i < frames.length; i++) {
    const f = spec.from + i;
    const st = cardiacState(f);
    const stPrev = cardiacState(f - 1);
    for (let j = 0; j < frames[i].length; j++) {
      const a = frames[i - 1][j];
      const b = frames[i][j];
      const r = routes[b.route];
      const wrapped = b.s < a.s - r.line.length * 0.5;
      if (!wrapped && b.s < a.s - 1e-6) backward++;
      if (!wrapped)
        for (const g of r.gates) {
          if (a.s < g.s && b.s >= g.s) {
            crossings++;
            if (Math.max(st.valves[g.valve], stPrev.valves[g.valve]) < 0.05) closedCross++;
          }
        }
    }
    if (i % 3 === 0) {
      const act = activationFrom(st, director(f).gain);
      const sep = sampleSpline(warpAll(SEPTUM, act), true, 8);
      for (const p of frames[i]) {
        if (p.alpha < 0.05) continue;
        const w = p.warp ? warp({x: p.x, y: p.y}, act) : {x: p.x, y: p.y};
        samples++;
        const polys = layerPolys(p.layer, f);
        if (!polys.some((poly) => pointInPolygon(w, poly))) {
          outside++;
          const d = Math.min(...polys.map((poly) => distToPolygon(w, poly)));
          if (d > 6) {
            outsideHard++;
            if (process.env.QC_DEBUG) console.log('OUT', key, routes[p.route].id, p.layer, Math.round(w.x), Math.round(w.y), Math.round(d), f);
          }
        }
        if (pointInPolygon(w, sep)) septum++;
      }
    }
  }
  check(`[${key}] particles never move backward`, backward === 0, `${backward} backward steps`);
  check(`[${key}] valve planes crossed only while that valve is open`, closedCross === 0, `${crossings} crossings, ${closedCross} through closed valves`);
  check(`[${key}] particle centres inside their chamber/vessel mask`, outsideHard === 0, `${samples} samples; ${outside} within 6 px of a wall (glyph clipped by mask), ${outsideHard} further out`);
  check(`[${key}] no particles inside the interventricular septum`, septum === 0, `${septum}`);
}

// 6 ── gas exchange direction ───────────────────────────────────────────────
check('O₂ molecules travel alveolus → capillary', O2.every((m) => m.y0 < MEMBRANE_Y && m.y1 > MEMBRANE_Y));
check('CO₂ molecules travel capillary → alveolus', CO2.every((m) => m.y0 > MEMBRANE_Y && m.y1 < MEMBRANE_Y));

// 7 ── labels: overlap, safe area, HUD zones ────────────────────────────────
const HUD = [
  {n: 'chip', x: 50, y: 40, w: 560, h: 40},
  {n: 'badge', x: 50, y: 92, w: 620, h: 40},
  {n: 'phase strip', x: 1290, y: 40, w: 590, h: 120},
  {n: 'captions', x: 380, y: 950, w: 1160, h: 100},
  {n: 'legend', x: 50, y: 985, w: 330, h: 60},
];
const ECG = {n: 'ECG', x: 50, y: 800, w: 540, h: 170};
const inter = (a: {x: number; y: number; w: number; h: number}, b: {x: number; y: number; w: number; h: number}) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const labelIssues = new Set<string>();
for (let f = 180; f < 1620; f += 2) {
  const cam = cameraAt(f);
  const vis = ALL_LABELS.filter((l) => labelProgress(l, f) > 0.3).map((l) => ({l, b: labelBox(l, cam)}));
  for (let i = 0; i < vis.length; i++) {
    const {l, b} = vis[i];
    if (b.x < 30 || b.x + b.w > 1890 || b.y < 30 || b.y + b.h > 1050) labelIssues.add(`${l.id} off-safe-area @${f}`);
    const hud = f >= 1260 ? [...HUD, ECG] : HUD;
    for (const h of hud) if (inter(b, h) && !(h.n === 'captions' && !CAPTIONS.some((c) => f >= c.from && f <= c.to))) labelIssues.add(`${l.id}×${h.n} @${f}`);
    for (let j = i + 1; j < vis.length; j++) if (inter(b, vis[j].b)) labelIssues.add(`${l.id}×${vis[j].l.id} @${f}`);
  }
}
const firstByPair = new Map<string, string>();
for (const s of labelIssues) {
  const k = s.split(' @')[0];
  if (!firstByPair.has(k)) firstByPair.set(k, s);
}
check('No overlapping / clipped anatomical labels', labelIssues.size === 0, labelIssues.size ? [...firstByPair.values()].join('; ') : 'checked every 2nd frame 180–1619');

// 8 ── determinism ─────────────────────────────────────────────────────────
const hash = (o: unknown) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);
const h1 = hash(simulate({...SIMS.right}));
const h2 = hash(simulate({...SIMS.right, perRoute: SIMS.right.perRoute + 0}));
const fresh = hash(JSON.parse(JSON.stringify(simulate(SIMS.right))));
check('Particle simulation deterministic (hash stable)', h1 === h2 && h1 === fresh, h1);
const src = ['src', 'src/engine', 'src/components', 'src/scenes']
  .flatMap((d) => fs.readdirSync(d).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`))
  .map((p) => fs.readFileSync(p, 'utf8'))
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '');
check('No Math.random / Date.now / setTimeout / setInterval in render code', !/Math\.random|Date\.now|setTimeout|setInterval|performance\.now/.test(src));

fs.mkdirSync('out', {recursive: true});
fs.writeFileSync('out/validation.txt', report.join('\n') + '\n');
console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}`);
process.exit(failures ? 1 : 0);
