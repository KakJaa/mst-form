/**
 * Procedurally synthesises ORIGINAL audio stems (no third-party samples):
 *   public/audio/heart_sounds.wav  S1 ("lub") at AV-valve closure, S2 ("dub") at semilunar closure,
 *                                  timed from the same CardiacCycleController used by the visuals.
 *   public/audio/music.wav         slow ambient pad.
 *   public/audio/sfx.wav           subtle electrical pulse cues + motion whooshes.
 * Deterministic (seeded noise). Voice-over is NOT synthesised — see docs/NARRATION_SCRIPT.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import {valveEvents} from '../src/engine/CardiacCycleController';
import {CONDUCTION_TIMES} from '../src/components/ElectricalConduction';
import {prng} from '../src/engine/geometry';
import {SCENES} from '../src/timeline';

const SR = 48000;
const DUR = 60;
const FPS = 30;
const N = SR * DUR;
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public/audio');
fs.mkdirSync(out, {recursive: true});

const writeWav = (file: string, ch: Float32Array[]) => {
  const n = ch[0].length;
  const nc = ch.length;
  const buf = Buffer.alloc(44 + n * nc * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * nc * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(nc, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * nc * 2, 28);
  buf.writeUInt16LE(nc * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * nc * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nc; c++) {
      const v = Math.max(-1, Math.min(1, ch[c][i]));
      buf.writeInt16LE(Math.round(v * 32767), o);
      o += 2;
    }
  }
  fs.writeFileSync(path.join(out, file), buf);
  console.log('wrote', file, (buf.length / 1e6).toFixed(1), 'MB');
};

const sceneGain = (t: number, table: Record<string, number>) => {
  const fr = t * FPS;
  const s = SCENES.find((x) => fr >= x.from && fr <= x.to) ?? SCENES[SCENES.length - 1];
  return table[s.id] ?? 1;
};

// ── heart sounds ─────────────────────────────────────────────────────────────
{
  const L = new Float32Array(N);
  const rnd = prng(42);
  const noise = Float32Array.from({length: SR}, () => rnd() * 2 - 1);
  const gains: Record<string, number> = {s01: 0.9, s02: 0.55, s03: 0.6, s04: 0.3, s05: 0.6, s06: 0.85, s07: 0.5};
  const events = valveEvents(0, 1799);
  for (const e of events) {
    const t0 = e.frame / FPS;
    const isS1 = e.type === 'S1';
    const dur = isS1 ? 0.16 : 0.11;
    const g = sceneGain(t0, gains) * (isS1 ? 0.8 : 0.62);
    const start = Math.round(t0 * SR);
    let lp = 0;
    for (let i = 0; i < dur * SR; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.008) * Math.exp(-t / (isS1 ? 0.045 : 0.03));
      const f1 = isS1 ? 48 : 62;
      const tone =
        Math.sin(2 * Math.PI * f1 * t) * 0.7 +
        Math.sin(2 * Math.PI * f1 * 2.1 * t) * 0.35 +
        Math.sin(2 * Math.PI * (isS1 ? 130 : 170) * t) * 0.18;
      lp += 0.08 * (noise[i % SR] - lp);
      const idx = start + i;
      if (idx >= 0 && idx < N) L[idx] += g * env * (tone + lp * 0.6);
    }
  }
  // fade final second
  for (let i = 0; i < SR; i++) L[N - 1 - i] *= i / SR;
  writeWav('heart_sounds.wav', [L]);
}

// ── ambient music pad ────────────────────────────────────────────────────────
{
  const Lc = new Float32Array(N);
  const Rc = new Float32Array(N);
  const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
  // D minor 9 → B♭maj7 → F maj7 → C add9 → Dm9 (each 12 s)
  const chords = [
    [50, 57, 60, 64, 65],
    [46, 53, 57, 62, 65],
    [41, 53, 57, 60, 64],
    [48, 55, 60, 62, 64],
    [50, 57, 62, 64, 69],
  ];
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const ci = Math.min(chords.length - 1, Math.floor(t / 12));
    const local = t - ci * 12;
    const xf = Math.min(1, local / 3);
    const cur = chords[ci];
    const prev = chords[Math.max(0, ci - 1)];
    let l = 0;
    let r = 0;
    const voice = (notes: number[], amp: number) => {
      notes.forEach((m, k) => {
        const f = hz(m) * (1 + 0.0015 * Math.sin(2 * Math.PI * 0.11 * t + k));
        const s = Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t) + 0.08 * Math.sin(6 * Math.PI * f * t);
        const pan = 0.5 + 0.35 * Math.sin(k * 1.7 + t * 0.05);
        const a = amp * (k === 0 ? 0.9 : 0.42) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 0.07 * t + k * 2));
        l += s * a * (1 - pan);
        r += s * a * pan;
      });
    };
    voice(cur, xf);
    if (ci > 0) voice(prev, 1 - xf);
    const master = 0.05 * Math.min(1, t / 3) * Math.min(1, (DUR - t) / 3);
    Lc[i] = l * master;
    Rc[i] = r * master;
  }
  writeWav('music.wav', [Lc, Rc]);
}

// ── sfx: electrical pulses + motion whooshes ────────────────────────────────
{
  const L = new Float32Array(N);
  const rnd = prng(7);
  const s6 = SCENES.find((s) => s.id === 's06')!.from;
  const T = CONDUCTION_TIMES;
  const pulses = [T.saFire - 10, T.atrialStart, T.avStart, T.hisStart, T.branchEnd].map((f) => (s6 + f) / FPS);
  pulses.forEach((t0, k) => {
    const start = Math.round(t0 * SR);
    for (let i = 0; i < 0.35 * SR; i++) {
      const t = i / SR;
      const f = 900 - 500 * Math.min(1, t / 0.25) + k * 60;
      const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.07);
      const v = Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.2;
      if (start + i < N) L[start + i] += 0.16 * env * v;
    }
  });
  const whooshFrames = [150, 185, 722, 800, 818, 935, 1625, 1690];
  for (const wf of whooshFrames) {
    const start = Math.round((wf / FPS) * SR);
    const len = Math.round(1.3 * SR);
    let lp = 0;
    let lp2 = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(Math.PI * t) ** 2;
      const cut = 0.01 + 0.06 * Math.sin(Math.PI * t);
      lp += cut * (rnd() * 2 - 1 - lp);
      lp2 += cut * (lp - lp2);
      if (start + i < N) L[start + i] += 0.5 * env * lp2;
    }
  }
  writeWav('sfx.wav', [L]);
}
