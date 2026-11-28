"""
Full-film audio (60 s, 48 kHz stereo): narration for all 8 scenes, original 60 s score, scene SFX,
ducking and mastering (~-16 LUFS, true peak <= -1 dBTP). Writes stems + mix to out/audio_film/ and
caption cues (scene-local frames) to src/audio/film_timing.json.

Scenes 05-06 reuse the approved V2 sample exactly: same VO line placement (relative to 28 s) and the
same synchronised SFX bed (build_audio.build_sfx()).
Run: HF_HUB_DISABLE_XET=1 audio_tools/.venv/bin/python -I audio_tools/build_film_audio.py
"""
import json
import math
import os
import subprocess
import sys

import mido
import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy.signal import resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_audio as BA  # noqa: E402  (sample pipeline: filters, VO chain, sample SFX)

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'out', 'audio_film')
os.makedirs(OUT, exist_ok=True)
SR = 48000
DUR = 60.0
N = int(SR * DUR)
FPS = 30
t_ax = np.arange(N) / SR

SCENES = {'01': (0, 6), '02': (6, 13), '03': (13, 21), '04': (21, 28), '05': (28, 36), '06': (36, 43), '07': (43, 51), '08': (51, 60)}


def curve(times, values):
    return np.interp(t_ax, times, values)


def db(x):
    return 10 ** (x / 20)


# ----------------------------------------------------------------------------- narration
# (scene, text, start s, captions: list of (caption text, split word or None))
LINES = [
    ('01', 'Have you ever wondered how a tree becomes a sheet of paper?', 0.8),
    ('02', 'First, wood is collected, stripped of its bark and cut into small chips.', 6.45),
    ('03', 'Heat and chemicals release cellulose fibres from the wood, creating a material called pulp.', 13.45),
    ('04', 'The pulp is cleaned and may be bleached to make white paper.', 21.5),
    ('05', 'Watery pulp spreads across a moving mesh.', 28.70),
    ('05', 'As water drains away, the fibres form a wet sheet.', 28 + 3.461),
    ('06', 'Powerful rollers squeeze out more water, making the sheet thinner and more compact.', 36.30),
    ('07', 'Heated cylinders dry the paper, and smoothing rollers give it an even surface.', 43.55),
    ('08', 'Finally, the paper is rolled and cut into sheets.', 51.55),
    ('08', 'From tree to paper!', 56.45),
]
CAPTIONS = {  # scene -> [(caption, starts at line index / word)]
    '01': [('How does a tree become paper?', (0, None))],
    '02': [('Wood is stripped of its bark...', (1, None)), ('...and cut into small chips.', (1, 'cut'))],
    '03': [('Heat and chemicals release fibres.', (2, None)), ('This fibrous material is pulp.', (2, 'creating'))],
    '04': [('The pulp is washed and screened.', (3, None)), ('It may be bleached for white paper.', (3, 'may'))],
    '07': [('Heated cylinders dry the paper.', (7, None)), ('Smoothing rollers even the surface.', (7, 'smoothing'))],
    '08': [('The paper is rolled and cut into sheets.', (8, None)), ('From tree to paper!', (9, None))],
}


def build_vo():
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(HERE, 'models/model.onnx'), os.path.join(HERE, 'models/voices.npz'))
    vo = np.zeros(N)
    placed = []
    for i, (sc, text, start) in enumerate(LINES):
        end_limit = SCENES[sc][1] - 0.25 if i + 1 >= len(LINES) or LINES[i + 1][0] != sc else LINES[i + 1][2] - 0.3
        speed = BA.SPEED
        while True:
            a, sr = k.create(text, voice=BA.VOICE, speed=speed, lang='en-us')
            a = resample_poly(a.astype(np.float64), SR // math.gcd(SR, sr), sr // math.gcd(SR, sr))
            nz = np.where(np.abs(a) > db(-45))[0]
            a = a[max(0, nz[0] - int(0.01 * SR)): nz[-1] + int(0.06 * SR)]
            if start + len(a) / SR <= end_limit or speed >= 1.0:
                break
            speed = round(speed + 0.03, 2)  # gentle tempo nudge only if a line overruns its scene
        i0 = int(start * SR)
        vo[i0:i0 + len(a)] += a[: N - i0]
        placed.append({'scene': sc, 'text': text, 'start': round(start, 3), 'end': round(start + len(a) / SR, 3), 'speed': speed, 'fits': start + len(a) / SR <= end_limit})
    vo = BA.hp(vo, 75, 2)
    vo = vo + 0.18 * BA.bp(vo, 2500, 5000, 2)
    e = BA.env_follow(vo, 0.005, 0.12)
    thr = np.percentile(e[e > 1e-4], 70)
    vo = vo * np.where(e > thr, (thr / np.maximum(e, 1e-9)) ** (1 - 1 / 2.5), 1.0)
    return vo, placed


# ----------------------------------------------------------------------------- score (original)
BPM = 90
NAMES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def p(n):
    return 12 * (int(n[-1]) + 1) + NAMES[n[:-1]]


# 23 bars of 4/4 at 90 bpm (2.667 s each): chord voicing, bass, section texture
BARS = [
    (['D3', 'A3', 'F#4'], 'D2', 'forest'), (['B2', 'G3', 'D4'], 'G1', 'forest'), (['A2', 'E3', 'C#4'], 'A1', 'chips'),
    (['B2', 'F#3', 'D4'], 'B1', 'chips'), (['G2', 'D3', 'B3'], 'G1', 'chips'), (['B2', 'F#3', 'D4'], 'B1', 'pulp'),
    (['E3', 'G3', 'B3'], 'E2', 'pulp'), (['A2', 'E3', 'C#4'], 'A1', 'pulp'), (['G2', 'D3', 'B3'], 'G1', 'clean'),
    (['F#2', 'D3', 'A3'], 'F#1', 'clean'), (['D3', 'A3', 'F#4'], 'D2', 'form'), (['B2', 'F#3', 'D4'], 'B1', 'form'),
    (['G2', 'D3', 'F#4', 'B3'], 'G1', 'form'), (['A2', 'E3', 'C#4'], 'A1', 'press'), (['B2', 'F#3', 'D4'], 'B1', 'press'),
    (['G2', 'D3', 'A3', 'B3'], 'G1', 'press'), (['G2', 'D3', 'B3'], 'G1', 'dry'), (['A2', 'E3', 'C#4'], 'A1', 'dry'),
    (['F#2', 'C#3', 'A3'], 'F#1', 'dry'), (['G2', 'D3', 'B3'], 'G1', 'finish'), (['A2', 'E3', 'C#4'], 'A1', 'finish'),
    (['D3', 'A3', 'F#4', 'D4'], 'D2', 'finish'), (['D3', 'A3', 'F#4', 'D4'], 'D2', 'finish'),
]
MOTIF = [(0, 'F#5', 1), (1, 'A5', 1), (2, 'E5', 2)]  # same motif as the approved sample


def compose(path):
    mid = mido.MidiFile(ticks_per_beat=480)
    tpb = 480
    tracks = {}

    def track(name, ch, prog, vol, pan):
        tr = mido.MidiTrack()
        mid.tracks.append(tr)
        if not tracks:
            tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM)))
        for m in [mido.Message('program_change', channel=ch, program=prog), mido.Message('control_change', channel=ch, control=7, value=vol),
                  mido.Message('control_change', channel=ch, control=10, value=pan), mido.Message('control_change', channel=ch, control=91, value=72)]:
            tr.append(m)
        tracks[name] = (tr, ch, [])

    def note(name, beat, length, pitch, vel):
        tracks[name][2].append((beat, length, pitch, vel))

    track('strings', 0, 49, 72, 64)
    track('piano', 1, 0, 88, 56)
    track('pulse', 2, 45, 60, 74)
    track('bass', 3, 32, 70, 64)
    track('flute', 4, 73, 52, 44)  # soft flute colour for the forest + finale
    for b, (ch, root, sec) in enumerate(BARS):
        bb = b * 4
        quiet = sec in ('pulp',)
        for n in ch:
            note('strings', bb, 4.02, p(n), 40 if quiet else (46 if sec != 'finish' else 52))
        if sec != 'forest':
            note('bass', bb, 3.8, p(root) + 12, 44 if quiet else 50)
        arp = [p(n) for n in ch] + [p(ch[1]) + 12]
        step = 0.5 if sec in ('clean', 'form', 'finish', 'dry') else 1.0
        for i in range(int(4 / step)):
            note('piano', bb + i * step, step * 1.2, arp[i % len(arp)], 28 + (6 if i % 4 == 0 else 0))
        if sec in ('chips', 'press'):
            for i in range(4):
                note('pulse', bb + i, 0.4, p(ch[0]) + 12, 38 + (8 if i == 0 else 0))
        if sec == 'dry':
            for i in (0, 2):
                note('pulse', bb + i, 0.5, p(ch[0]) + 12, 30)
        if sec in ('forest', 'finish') and b % 2 == 0 and b < 22:
            for off, n, ln in MOTIF:
                note('flute' if sec == 'forest' else 'piano', bb + off, ln, p(n), 46)
    # final chord sustains under the end hold
    for name, (tr, ch, ev) in tracks.items():
        msgs = []
        for beat, length, pitch, vel in ev:
            msgs.append((int(beat * tpb), mido.Message('note_on', channel=ch, note=pitch, velocity=vel)))
            msgs.append((int((beat + length) * tpb), mido.Message('note_off', channel=ch, note=pitch, velocity=0)))
        msgs.sort(key=lambda m: (m[0], m[1].type == 'note_on'))
        last = 0
        for tick, m in msgs:
            m.time = tick - last
            last = tick
            tr.append(m)
    mid.save(path)


def build_music():
    midp = os.path.join(OUT, 'film_score.mid')
    raw = os.path.join(OUT, 'music_raw.wav')
    compose(midp)
    subprocess.run(['fluidsynth', '-ni', '-q', '-r', str(SR), '-g', '0.7', '-F', raw, '/usr/share/sounds/sf2/FluidR3_GM.sf2', midp], check=True)
    m, _ = sf.read(raw, dtype='float64')
    m = m[:N] if len(m) >= N else np.vstack([m, np.zeros((N - len(m), 2))])
    return m * curve([0, 1.6, DUR - 2.5, DUR], [0, 1, 1, 0])[:, None]


# ----------------------------------------------------------------------------- SFX
def grains(times, gen, rng, level, pan=0.0):
    out = np.zeros((N, 2))
    for tt in times:
        i = int(tt * SR)
        if i < 0 or i >= N:
            continue
        g = gen(rng) * level
        st = BA.pan_stereo(g, pan + (rng.random() - 0.5) * 0.6)
        j = min(N, i + len(g))
        out[i:j] += st[: j - i]
    return out


def burst(L, lo, hi, decay, rng):
    n = int(SR * L)
    x = BA.bp(rng.standard_normal(n), lo, hi, 2) * np.exp(-np.arange(n) / (decay * SR))
    return x


def chirp(rng):
    n = int(SR * (0.06 + 0.08 * rng.random()))
    tt = np.arange(n) / SR
    f0 = 2600 + 2400 * rng.random()
    f = f0 * (1 + 0.35 * np.sin(2 * np.pi * (8 + 10 * rng.random()) * tt)) * (1 + 0.3 * tt / tt[-1] * (1 if rng.random() > 0.5 else -1))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / tt[-1]) ** 2


def bubble(rng, lo=180, hi=700):
    n = int(SR * (0.03 + 0.05 * rng.random()))
    tt = np.arange(n) / SR
    f0 = lo + (hi - lo) * rng.random()
    return np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.6 * tt / tt[-1])) / SR) * np.exp(-tt / (0.015 + 0.015 * rng.random()))


def seg_env(a, b, fade=0.25):
    return curve([0, max(0, a - fade), a, b, b + fade, DUR], [0, 0, 1, 1, 0, 0])


def build_sfx():
    rng = np.random.default_rng(60060)
    sfx = np.zeros((N, 2))
    pinkN = lambda: BA.pink(N, rng)
    # factory room tone everywhere except forest (0-6) and the table (56-60)
    factory = seg_env(6.0, 56.0, 0.3)
    for c in range(2):
        rumble = BA.lp(pinkN(), 180) * 0.05 + BA.hp(pinkN(), 3500) * 0.005 + 0.005 * np.sin(2 * np.pi * 50 * t_ax + c)
        sfx[:, c] += rumble * factory
    # 01 forest: leaf wind with gusts, birds
    env = seg_env(0.0, 6.0, 0.35)
    gust = 0.6 + 0.4 * BA.lp(rng.standard_normal(N), 0.6) * 40
    for c in range(2):
        sfx[:, c] += BA.bp(pinkN(), 300, 6000) * 0.05 * np.clip(gust, 0.2, 1.6) * env
    bird_t = sorted(0.3 + rng.random() * 5.4 for _ in range(16))
    sfx += grains(bird_t, chirp, rng, 0.05, pan=-0.3)
    # 02 chips: debarker drum (lifter-rib thumps at 10 ribs x 0.9 rad/s), log knocks, chipper (4 knives x 7.5 rad/s), chips patter
    e2 = seg_env(6.0, 13.0, 0.2)
    drum_g = curve([6, 6.5, 9.5, 11.5, 13], [0, 1, 1, 0.45, 0.35]) * e2
    chip_g = curve([6, 8.5, 10, 13], [0.25, 0.45, 1, 1]) * e2
    rib_rate = 10 * 0.9 / (2 * np.pi)
    thumps = [6.0 + k / rib_rate for k in range(int(7 * rib_rate) + 1)]
    sfx += grains(thumps, lambda r: burst(0.12, 60, 400, 0.04, r), rng, 0.25, pan=-0.2) * drum_g[:, None]
    for c in range(2):
        sfx[:, c] += BA.lp(pinkN(), 260) * 0.12 * drum_g
    knocks = sorted(6.2 + rng.random() * 6.5 for _ in range(22))
    sfx += grains(knocks, lambda r: burst(0.09, 150, 1200, 0.025, r), rng, 0.18, pan=-0.1) * drum_g[:, None]
    cut_rate = 4 * 7.5 / (2 * np.pi)
    cuts = [6.0 + k / cut_rate for k in range(int(7 * cut_rate) + 1)]
    sfx += grains(cuts, lambda r: burst(0.05, 900, 6000, 0.012, r), rng, 0.22, pan=0.25) * chip_g[:, None]
    motor = sum(a * np.sin(2 * np.pi * f * t_ax) for f, a in [(57, 1), (114, 0.5), (171, 0.25), (342, 0.08)])
    for c in range(2):
        sfx[:, c] += motor * 0.03 * chip_g
    patter = sorted(9.0 + rng.random() * 4.0 for _ in range(500))
    sfx += grains(patter, lambda r: burst(0.02, 1500, 7000, 0.004, r), rng, 0.05, pan=0.3) * e2[:, None]
    # 03 pulp: chips splashing in (start), bubbling liquor, agitator slosh, low hum, outlet pour (end)
    e3 = seg_env(13.0, 21.0, 0.2)
    splash = sorted(13.0 + rng.random() * 2.5 for _ in range(90))
    sfx += grains(splash, lambda r: bubble(r, 400, 1400), rng, 0.08) * e3[:, None]
    bub = sorted(13.0 + rng.random() * 8.0 for _ in range(700))
    sfx += grains(bub, lambda r: bubble(r, 150, 650), rng, 0.06) * e3[:, None]
    slosh = 1 + 0.4 * np.sin(2 * 0.9 * t_ax)
    for c in range(2):
        sfx[:, c] += BA.lp(pinkN(), 500) * 0.06 * slosh * e3 + 0.02 * np.sin(2 * np.pi * 48 * t_ax) * e3
        sfx[:, c] += BA.lp(BA.bp(pinkN(), 120, 1500), 900) * 0.08 * curve([13, 18.5, 19.5, 21], [0, 0, 1, 1]) * e3
    # 04 cleaning: flowing water over the screen, drum screen rumble, underwater muffle at the end
    e4 = seg_env(21.0, 28.0, 0.2)
    under = curve([21, 25.7, 26.3, 28], [0, 0, 1, 1])
    for c in range(2):
        flow = BA.bp(pinkN(), 250, 6000) * np.clip(1 + 0.4 * BA.lp(rng.standard_normal(N), 5) * 18, 0.3, 1.8)
        sfx[:, c] += flow * 0.08 * (1 - under) * e4
        sfx[:, c] += BA.lp(pinkN(), 300) * 0.09 * (1 - 0.6 * under) * e4 * (1 + 0.3 * np.sin(0.6 * 6 * t_ax))
        sfx[:, c] += BA.lp(pinkN(), 500) * 0.06 * under * e4
    pops = sorted(25.8 + rng.random() * 2.2 for _ in range(60))
    sfx += grains(pops, lambda r: bubble(r, 300, 900), rng, 0.05) * e4[:, None]
    # 05-06: the approved sample's synchronised SFX bed, placed at 28 s (room tone in it replaces ours there)
    s56, _ = BA.build_sfx()
    i0 = int(28 * SR)
    meter = pyln.Meter(SR)
    s56 = s56 * db(-25 - meter.integrated_loudness(s56))
    sfx_level_ref = sfx.copy()
    sfx[i0:i0 + len(s56)] = sfx[i0:i0 + len(s56)] * (1 - curve([0, 27.7, 28.0, 43.0, 43.3, DUR], [0, 0, 1, 1, 0, 0])[i0:i0 + len(s56), None]) + s56
    del sfx_level_ref
    # 07 drying: dryer drone, ventilation air, faint steam, calender hum later
    e7 = seg_env(43.0, 51.0, 0.2)
    for c in range(2):
        sfx[:, c] += BA.lp(pinkN(), 220) * 0.08 * e7 + 0.015 * np.sin(2 * np.pi * 41 * t_ax + c) * e7
        sfx[:, c] += BA.bp(pinkN(), 300, 3000) * 0.04 * e7
        sfx[:, c] += BA.hp(pinkN(), 2500) * 0.012 * curve([43, 46, 48, 51], [1, 1, 0.3, 0.2]) * e7
        sfx[:, c] += 0.012 * np.sin(2 * np.pi * 96 * t_ax) * curve([43, 47.5, 49, 51], [0, 0, 1, 1]) * e7
    # 08 finishing: reel hum, cutter snips (one per sheet), sheets landing on the stack; table room + birds
    e8a = seg_env(51.0, 56.0, 0.15)
    period = 1.05 / 1.15
    t_from = 51.0
    snips = [k * period for k in range(int(t_from / period), int(56 / period) + 1) if t_from <= k * period <= 56]
    sfx += grains(snips, lambda r: burst(0.06, 1500, 9000, 0.01, r), rng, 0.25, pan=0.1) * e8a[:, None]
    land_delay = (9.6 + 0.65 - (4.6 + 1.05 / 2 + 0.05)) / (1.15 * 1.45)
    flaps = [s + land_delay for s in snips if s + land_delay <= 56]
    sfx += grains(flaps, lambda r: burst(0.09, 200, 2500, 0.03, r), rng, 0.2, pan=0.35) * e8a[:, None]
    for c in range(2):
        sfx[:, c] += (0.02 * np.sin(2 * np.pi * 52 * t_ax) + BA.lp(pinkN(), 300) * 0.05) * e8a
    e8b = seg_env(56.0, 60.0, 0.15)
    for c in range(2):
        sfx[:, c] += BA.lp(pinkN(), 1200) * 0.012 * e8b
    sfx += grains(sorted(56.4 + rng.random() * 3.0 for _ in range(6)), chirp, rng, 0.02, pan=-0.4) * e8b[:, None]
    sfx += grains([57.2, 58.4], lambda r: burst(0.25, 400, 5000, 0.08, r), rng, 0.05, pan=0.0) * e8b[:, None]
    # consistent SFX level across scenes: normalise each scene segment (smooth 0.25 s gain ramps)
    meter = pyln.Meter(SR)
    targets = {'01': -29, '02': -26.5, '03': -27, '04': -27, '05': -27, '06': -27, '07': -28, '08': -28}
    times, gains = [], []
    for sc, (a, b) in SCENES.items():
        seg = sfx[int(a * SR):int(b * SR)]
        L = meter.integrated_loudness(seg)
        g = targets[sc] - L if L > -70 else 0
        times += [a + 0.12, b - 0.12]
        gains += [g, g]
    sfx *= db(np.interp(t_ax, times, gains))[:, None]
    return sfx


# ----------------------------------------------------------------------------- mix + captions
def asr(path):
    res = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'asr_check.py'), path], capture_output=True, text=True, env={**os.environ, 'HF_HUB_DISABLE_XET': '1'}, cwd=HERE)
    return json.loads(res.stdout.strip().splitlines()[-1])


def main():
    meter = pyln.Meter(SR)
    vo_m, placed = build_vo()
    music = build_music()
    sfx = build_sfx()
    vo = np.stack([vo_m, vo_m], 1)
    vo *= db(-18 - meter.integrated_loudness(vo))
    music *= db(-28.5 - meter.integrated_loudness(music))
    sfx *= db(-27.5 - meter.integrated_loudness(sfx))
    e = BA.env_follow(vo_m / (np.max(np.abs(vo_m)) + 1e-9), 0.02, 0.35)
    active = np.clip((e - 0.02) / 0.06, 0, 1)
    dm, ds = db(-11 * active), db(-6 * active)
    mix = vo + music * dm[:, None] + sfx * ds[:, None]
    mix *= curve([0, 0.3, DUR - 0.8, DUR], [0, 1, 1, 0])[:, None]
    mix *= db(-16 - meter.integrated_loudness(mix))
    if BA.true_peak_dbtp(mix) > -2.0:
        from scipy.ndimage import minimum_filter1d
        up = resample_poly(mix, 4, 1, axis=0)
        gr = np.minimum(1, db(-2.1) / np.maximum(np.max(np.abs(up), 1), 1e-9))
        gr = minimum_filter1d(gr, size=4 * int(0.003 * SR))
        a = math.exp(-1 / (0.08 * 4 * SR))
        for i in range(1, len(gr)):
            gr[i] = min(gr[i], a * gr[i - 1] + (1 - a))
        mix = resample_poly(up * gr[:, None], 1, 4, axis=0)[:N]
        mix *= db(-16 - meter.integrated_loudness(mix))
    # AAC encoding can overshoot by ~0.5 dB: keep the WAV master's true peak at or below -1.8 dBTP
    while BA.true_peak_dbtp(mix) > -1.8:
        mix *= db(-0.1)
    for name, x in [('vo', vo), ('music', music * dm[:, None]), ('sfx', sfx * ds[:, None]), ('mix', mix)]:
        sf.write(os.path.join(OUT, f'{name}.wav'), x.astype(np.float32), SR, subtype='PCM_24')
    # captions from actual VO: per-line ASR for split words
    timing = {}
    words_all = {}
    for i, ln in enumerate(placed):
        a0, a1 = int(ln['start'] * SR), int(ln['end'] * SR)
        tmp = os.path.join(OUT, f'_line{i}.wav')
        sf.write(tmp, vo_m[a0:a1].astype(np.float32), SR)
        r = asr(tmp)
        os.remove(tmp)
        words_all[i] = [{**w, 's': round(w['s'] + ln['start'], 3), 'e': round(w['e'] + ln['start'], 3)} for w in r['words']]
        ln['asr'] = r['text']
    for sc, caps in CAPTIONS.items():
        s0, s1 = SCENES[sc]
        cues = []
        for ci, (text, (li, word)) in enumerate(caps):
            if word is None:
                st = placed[li]['start'] - 0.12
            else:
                w = next(w for w in words_all[li] if w['w'].lower().strip('.,!') == word)
                st = w['s'] - 0.1
            cues.append([text, st])
        out = []
        for ci, (text, st) in enumerate(cues):
            en = cues[ci + 1][1] if ci + 1 < len(cues) else s1
            out.append({'from': max(0, int(round((st - s0) * FPS))), 'to': int(round((en - s0) * FPS)), 'caption': text})
        timing[sc] = {'captions': out}
    json.dump(timing, open(os.path.join(ROOT, 'src', 'audio', 'film_timing.json'), 'w'), indent=1)
    rep = {'integrated_lufs': round(meter.integrated_loudness(mix), 2), 'true_peak_dbtp': round(BA.true_peak_dbtp(mix), 2),
           'lines': [{k: ln[k] for k in ('scene', 'start', 'end', 'speed', 'fits', 'text', 'asr')} for ln in placed]}
    json.dump(rep, open(os.path.join(OUT, 'film_audio_report.json'), 'w'), indent=1)
    print(json.dumps(rep, indent=1))


if __name__ == '__main__':
    main()
