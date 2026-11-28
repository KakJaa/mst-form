"""
Build the complete audio for the V2 sample (scenes 05-06, local 0-15 s, 48 kHz stereo).

  VO     : Kokoro-82M (Apache-2.0, local ONNX) voice af_heart, aligned to scene boundaries.
  Music  : original score (this file composes it), rendered with FluidSynth + FluidR3_GM (MIT).
  SFX    : procedurally synthesised; drip/splash timing reproduces the seeded droplet emitters
           used by the visuals; level and panning follow the real camera path (sound perspective).
  Mix    : music/SFX ducked under speech, mastered to ~-16 LUFS integrated, true peak <= -1 dBTP.

Outputs (out/audio/): vo.wav, music.wav, sfx.wav, mix.wav (48 kHz, 24-bit stereo),
src/audio/vo_timing.json (word timings + caption cues), out/audio/audio_report.json.
Run:  HF_HUB_DISABLE_XET=1 audio_tools/.venv/bin/python -I audio_tools/build_audio.py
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
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'out', 'audio')
os.makedirs(OUT, exist_ok=True)
SR = 48000
DUR = 15.0
N = int(SR * DUR)
FPS = 30
SAMPLE_FROM = 840  # global frame of local frame 0
T0 = SAMPLE_FROM / FPS  # 28 s: absolute scene time used by the visual emitters


# ----------------------------------------------------------------------------- helpers
def mulberry32(seed):
    a = seed & 0xFFFFFFFF

    def r():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return r


def bp(x, lo, hi, order=4):
    return sosfilt(butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)


def lp(x, hi, order=4):
    return sosfilt(butter(order, hi, btype='low', fs=SR, output='sos'), x)


def hp(x, lo, order=4):
    return sosfilt(butter(order, lo, btype='high', fs=SR, output='sos'), x)


def env_follow(x, attack, release):
    """Smoothed amplitude envelope (one-pole attack/release)."""
    a = math.exp(-1 / (attack * SR))
    r = math.exp(-1 / (release * SR))
    e = np.empty_like(x)
    v = 0.0
    ax = np.abs(x)
    for i in range(len(x)):
        c = ax[i]
        coef = a if c > v else r
        v = coef * v + (1 - coef) * c
        e[i] = v
    return e


def smooth_curve(times, values, n=N):
    """Piecewise-linear automation curve sampled per audio sample."""
    t = np.arange(n) / SR
    return np.interp(t, times, values)


def pan_stereo(mono, pan):
    """Equal-power pan; pan in [-1, 1], scalar or per-sample array."""
    p = (np.clip(pan, -1, 1) + 1) * math.pi / 4
    return np.stack([mono * np.cos(p), mono * np.sin(p)], 1)


def db(x):
    return 10 ** (x / 20)


def true_peak_dbtp(st):
    up = resample_poly(st, 4, 1, axis=0)
    return 20 * math.log10(np.max(np.abs(up)) + 1e-12)


def write24(path, st):
    sf.write(path, st.astype(np.float32), SR, subtype='PCM_24')


# ----------------------------------------------------------------------------- camera perspective
CAM = json.load(open(os.path.join(HERE, 'camera_path.json')))
cam_pos = np.array([c['pos'] for c in CAM])
cam_look = np.array([c['look'] for c in CAM])


def perspective(src, ref_dist, floor=0.15):
    """Per-sample gain and pan for a world-space source, from the real camera path."""
    d = np.linalg.norm(cam_pos - np.array(src), axis=1)
    g = np.clip(ref_dist / np.maximum(d, 0.3), floor, 1.6)
    fwd = cam_look - cam_pos
    fwd[:, 1] = 0
    fwd /= np.linalg.norm(fwd, axis=1, keepdims=True)
    right = np.stack([-fwd[:, 2], np.zeros(len(fwd)), fwd[:, 0]], 1)
    to = np.array(src) - cam_pos
    to[:, 1] = 0
    to /= np.linalg.norm(to, axis=1, keepdims=True) + 1e-9
    pan = np.clip((to * right).sum(1) * 0.8, -0.85, 0.85)
    tf = (np.arange(len(CAM)) + 0.5) / FPS
    return smooth_curve(tf, g), smooth_curve(tf, pan)


# ----------------------------------------------------------------------------- 1. voice-over
VOICE, SPEED = 'af_heart', 0.88
VO_LINES = [
    {'id': 'A1', 'text': 'Watery pulp spreads across a moving mesh.', 'at': 0.70},
    {'id': 'A2', 'text': 'As water drains away, the fibres form a wet sheet.', 'gap': 0.42},
    {'id': 'B1', 'text': 'Powerful rollers squeeze out more water, making the sheet thinner and more compact.', 'at': 8.30},
]
SCENE_SPLIT = 8.0


def build_vo():
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(HERE, 'models/model.onnx'), os.path.join(HERE, 'models/voices.npz'))
    vo = np.zeros(N)
    placed = []
    cursor = 0.0
    for ln in VO_LINES:
        a, sr = k.create(ln['text'], voice=VOICE, speed=SPEED, lang='en-us')
        a = resample_poly(a.astype(np.float64), SR // math.gcd(SR, sr), sr // math.gcd(SR, sr))
        # trim leading/trailing silence precisely (-45 dBFS gate)
        nz = np.where(np.abs(a) > db(-45))[0]
        a = a[max(0, nz[0] - int(0.01 * SR)): nz[-1] + int(0.06 * SR)]
        start = ln['at'] if 'at' in ln else cursor + ln['gap']
        i = int(start * SR)
        vo[i:i + len(a)] += a[: max(0, N - i)]
        end = start + len(a) / SR
        placed.append({'id': ln['id'], 'text': ln['text'], 'start': round(start, 3), 'end': round(end, 3)})
        cursor = end
    # broadcast-style voice chain: HPF, gentle presence, light compression
    vo = hp(vo, 75, 2)
    pres = bp(vo, 2500, 5000, 2)
    vo = vo + 0.18 * pres
    e = env_follow(vo, 0.005, 0.12)
    thr = np.percentile(e[e > 1e-4], 70)
    gr = np.where(e > thr, (thr / np.maximum(e, 1e-9)) ** (1 - 1 / 2.5), 1.0)
    vo = vo * gr
    return vo, placed


# ----------------------------------------------------------------------------- 2. original music
TEMPO_BPM = 90  # 3 bars of 4/4 = 8.0 s = exactly the scene 05/06 boundary
BEAT = 60 / TEMPO_BPM


def compose_midi(path):
    mid = mido.MidiFile(ticks_per_beat=480)
    tpb = 480
    tracks = {}

    def track(name, ch, program, vol, pan):
        t = mido.MidiTrack()
        mid.tracks.append(t)
        t.append(mido.MetaMessage('track_name', name=name))
        if not tracks:
            t.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(TEMPO_BPM)))
        t.append(mido.Message('program_change', channel=ch, program=program))
        t.append(mido.Message('control_change', channel=ch, control=7, value=vol))
        t.append(mido.Message('control_change', channel=ch, control=10, value=pan))
        t.append(mido.Message('control_change', channel=ch, control=91, value=70))  # reverb send
        tracks[name] = (t, ch, [])
        return name

    def note(name, beat, length, pitch, vel):
        tracks[name][2].append((beat, length, pitch, vel))

    pad = track('strings', 0, 49, 70, 64)  # String Ensemble 2
    pno = track('piano', 1, 0, 88, 58)  # Acoustic Grand
    pulse = track('pulse', 2, 45, 62, 72)  # Pizzicato strings (machinery rhythm in pressing)
    bass = track('bass', 3, 32, 70, 64)  # Acoustic bass
    # progression: D | Bm | Gmaj7 || A | Bm | G(add9) -> D (bars of 4 beats)
    chords = [
        (['D3', 'A3', 'F#4'], 'D2'), (['B2', 'F#3', 'D4'], 'B1'), (['G2', 'D3', 'F#4', 'B3'], 'G1'),
        (['A2', 'E3', 'C#4'], 'A1'), (['B2', 'F#3', 'D4'], 'B1'), (['G2', 'D3', 'A3', 'B3'], 'G1'),
    ]
    names = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}

    def p(n):
        return 12 * (int(n[-1]) + 1) + names[n[:-1]]

    motif = [  # gentle piano motif (beat offset in bar, pitch, len) — rises, then answers
        [(0, 'F#5', 1), (1, 'A5', 1), (2, 'E5', 2)],
        [(0, 'D5', 1), (1, 'F#5', 1), (2, 'C#5', 2)],
        [(0, 'B4', 1.5), (1.5, 'D5', 0.5), (2, 'A4', 2)],
        [(0, 'C#5', 1), (1, 'E5', 1), (2, 'A5', 2)],
        [(0, 'B4', 1), (1, 'D5', 1), (2, 'F#5', 2)],
        [(0, 'D5', 1), (1, 'B4', 1), (2, 'A4', 2.5)],
    ]
    for b, (ch, root) in enumerate(chords):
        bb = b * 4
        for n in ch:
            note(pad, bb, 4.02, p(n), 44 if b < 3 else 50)
        note(bass, bb, 3.8, p(root) + 12, 46 if b < 3 else 54)
        # soft arpeggio on piano (left hand), eighths
        arp = [p(n) for n in ch] + [p(ch[1]) + 12]
        for i in range(8):
            note(pno, bb + i * 0.5, 0.6, arp[i % len(arp)], 30 + (6 if i % 4 == 0 else 0))
        for off, n, ln in motif[b]:
            note(pno, bb + off, ln, p(n), 48)
        if b >= 3:  # pressing: steady pizzicato pulse (machinery rhythm), quarter-note
            for i in range(4):
                note(pulse, bb + i, 0.4, p(ch[0]) + 12, 40 + (8 if i == 0 else 0))
    # final resolve chord at 22.5 beats (= 15 s) rings into fade
    for name, (t, ch, ev) in tracks.items():
        msgs = []
        for beat, length, pitch, vel in ev:
            msgs.append((int(beat * tpb), mido.Message('note_on', channel=ch, note=pitch, velocity=vel)))
            msgs.append((int((beat + length) * tpb), mido.Message('note_off', channel=ch, note=pitch, velocity=0)))
        msgs.sort(key=lambda m: (m[0], m[1].type == 'note_on'))
        last = 0
        for tick, m in msgs:
            m.time = tick - last
            last = tick
            t.append(m)
    mid.save(path)


def build_music():
    midp = os.path.join(OUT, 'music_score.mid')
    raw = os.path.join(OUT, 'music_raw.wav')
    compose_midi(midp)
    subprocess.run(['fluidsynth', '-ni', '-q', '-r', str(SR), '-g', '0.7', '-F', raw,
                    '/usr/share/sounds/sf2/FluidR3_GM.sf2', midp], check=True)
    m, sr = sf.read(raw, dtype='float64')
    assert sr == SR
    m = m[:N] if len(m) >= N else np.vstack([m, np.zeros((N - len(m), 2))])
    fade = smooth_curve([0, 1.4, DUR - 1.8, DUR], [0, 1, 1, 0])
    return m * fade[:, None]


# ----------------------------------------------------------------------------- 3. sound effects
def drop_grain(size, rng):
    """Small drop hitting water: Minnaert bubble (rising sine) + soft click."""
    f0 = np.clip(14.0 / size, 900, 3600) * (0.85 + 0.3 * rng.random())
    L = int(SR * (0.018 + 0.03 * rng.random()))
    t = np.arange(L) / SR
    f = f0 * (1 + 0.6 * t / t[-1])
    ph = 2 * np.pi * np.cumsum(f) / SR
    g = np.sin(ph) * np.exp(-t / (0.006 + 0.01 * rng.random()))
    click = np.convolve(rng.standard_normal(min(L, 60)), np.ones(6) / 6, 'same') * np.exp(-np.arange(min(L, 60)) / 12) * 0.35
    g[: len(click)] += click
    return g


def emitter_impacts(seed, count, spawn, floor_y, t_from, t_to, g=9.8):
    """Reproduce the visual Droplets emitter (same PRNG order) and list impact times in scene time."""
    r = mulberry32(seed)
    drops = [spawn(r) for _ in range(count)]
    hits = []
    for d in drops:
        fy = floor_y(d) if callable(floor_y) else floor_y
        disc = d['vy'] ** 2 + 2 * g * (d['y'] - fy)
        if disc < 0:
            continue
        th = (d['vy'] + math.sqrt(disc)) / g
        if th >= d['period']:
            continue
        k0 = math.floor((t_from + d['off'] - th) / d['period']) - 1
        k = k0
        while True:
            t = k * d['period'] - d['off'] + th
            if t > t_to:
                break
            if t >= t_from:
                hits.append((t, d['x'] + d['vx'] * th, d['z'], d['size']))
            k += 1
    return hits


V_WEB = 1.15
BREAST_X, WIRE_LEN, WEB_Z, PRESS_X, PRESS_R, FELT_T = -5.0, 9.0, 1.35, 9.0, 1.0, 0.06


def spawn_underwire(r):
    x = BREAST_X + 0.35 + (WIRE_LEN - 1.0) * r() ** 1.7
    return {'x': x, 'y': -0.02, 'z': (r() * 2 - 1) * (WEB_Z - 0.05), 'vx': V_WEB * (0.5 + r() * 0.4), 'vy': -r() * 0.3,
            'vz': 0, 'size': 0.005 + r() * 0.007, 'period': 0.45 + r() * 0.9, 'off': r() * 5}


def spawn_feltdrain(r):
    after = r() < 0.8
    x = PRESS_X + PRESS_R + 0.2 + r() * 2.6 if after else PRESS_X - PRESS_R - 0.5 + r() * 0.45
    return {'x': x, 'y': -FELT_T - 0.005, 'z': (r() * 2 - 1) * 1.45, 'vx': V_WEB * 0.6 if after else 0, 'vy': -r() * 0.2,
            'vz': 0, 'size': 0.006 + r() * 0.007, 'period': 0.8 + r() * 0.9, 'off': r() * 5}


def place_grains(hits, gain_fn, rng, level):
    out = np.zeros((N, 2))
    for t, x, z, size in hits:
        i = int((t - T0) * SR)
        if i < 0 or i >= N:
            continue
        gr = drop_grain(size, rng) * level * (0.5 + rng.random())
        gfrac, pan = gain_fn(i, x, z)
        st = pan_stereo(gr * gfrac, pan)
        j = min(N, i + len(gr))
        out[i:j] += st[: j - i]
    return out


def pink(n, rng):
    w = rng.standard_normal(n)
    f = np.fft.rfft(w)
    f /= np.sqrt(np.maximum(np.arange(len(f)), 1))
    x = np.fft.irfft(f, n)
    return x / np.std(x)


def build_sfx():
    rng = np.random.default_rng(20261128)
    t = np.arange(N) / SR
    sfx = np.zeros((N, 2))
    # (a) industrial room tone, whole sample: low rumble + faint mains hum + air, decorrelated L/R
    for c in range(2):
        rumble = lp(pink(N, rng), 180) * 0.05
        air = hp(pink(N, rng), 3500) * 0.006
        hum = 0.006 * np.sin(2 * np.pi * 50 * t + c) + 0.004 * np.sin(2 * np.pi * 100 * t + 0.3 * c)
        hum *= 1 + 0.15 * np.sin(2 * np.pi * 0.21 * t + c)
        sfx[:, c] += rumble + air + hum
    # scene envelopes (crossfade around the cut to pressing at 8.0 s)
    form_env = smooth_curve([0, 0.4, 7.6, 9.0, DUR], [0.0, 1, 1, 0.12, 0.08])
    press_env = smooth_curve([0, 7.2, 8.6, DUR - 0.6, DUR], [0.0, 0.0, 1, 1, 0.85])
    # (b) headbox pour: broadband water with turbulent AM + low bubbles, from the slice lip
    g_jet, p_jet = perspective([-5.4, 0.25, 0.0], 4.5, floor=0.12)
    for c in range(2):
        w = lp(bp(pink(N, rng), 220, 5200), 3800, 2)
        am = 1 + 0.35 * lp(rng.standard_normal(N), 14) * 30
        sfx[:, c] += w * np.clip(am, 0.3, 2.0) * 0.11 * g_jet * form_env * (1 - 0.5 * p_jet * (1 if c == 1 else -1))
    # low bubbling/gurgle at the jet landing (dense Minnaert bubbles, 250-900 Hz)
    gurgle = np.zeros(N)
    for _ in range(int(DUR * 260)):
        i = int(rng.random() * N)
        L = int(SR * (0.02 + 0.04 * rng.random()))
        tt = np.arange(L) / SR
        f0 = 250 + 650 * rng.random()
        g = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.5 * tt / tt[-1])) / SR) * np.exp(-tt / (0.012 + 0.01 * rng.random()))
        j = min(N, i + L)
        gurgle[i:j] += g[: j - i] * (0.3 + 0.7 * rng.random())
    for c in range(2):
        sfx[:, c] += gurgle * 0.03 * g_jet * form_env * (1 - 0.5 * p_jet * (1 if c == 1 else -1))
    # (c) drainage through the mesh: drizzle (from the visual emitter) + curtains of falling water
    hits = emitter_impacts(91, 900, spawn_underwire, -0.67, T0, T0 + 9.5)

    def g_tray(i, x, z):
        f = min(len(CAM) - 1, int(i / SR * FPS))
        d = np.linalg.norm(cam_pos[f] - np.array([x, -0.67, z]))
        pan = float(np.clip((x - cam_look[f][0]) / 6, -0.8, 0.8))
        return min(1.4, 3.0 / max(d, 0.5)) * form_env[i], pan

    sfx += place_grains(hits, g_tray, rng, 0.035)
    g_dr, p_dr = perspective([-1.5, -0.35, 0.8], 3.5, floor=0.15)
    for c in range(2):
        cur = lp(bp(rng.standard_normal(N), 700, 7000), 4500, 2) * (1 + 0.5 * lp(rng.standard_normal(N), 6) * 20)
        sfx[:, c] += cur * 0.018 * g_dr * form_env
    # (d) press: roller/felt hum (motor + roll rotation modulation), felt swish, restrained squeeze
    g_pr, p_pr = perspective([PRESS_X, 0.0, 0.8], 3.6, floor=0.2)
    omega = V_WEB / PRESS_R  # rad/s, same as the visual rolls
    rot = 1 + 0.12 * np.sin(omega * (t + T0))  # one swell per roll revolution
    motor = sum(a * np.sin(2 * np.pi * f * t + ph) for f, a, ph in [(47, 1.0, 0), (94, 0.55, 1.1), (141, 0.3, 2.0), (188, 0.18, 0.4), (376, 0.06, 1.7)])
    motor = lp(motor + 0.25 * lp(rng.standard_normal(N), 120) * 8, 900)
    for c in range(2):
        swish = bp(rng.standard_normal(N), 250, 1800) * (1 + 0.25 * np.sin(2 * np.pi * (V_WEB / 1.5 * 3) * t + c))
        squeeze = bp(rng.standard_normal(N), 120, 900) * np.clip(1 + 0.6 * lp(rng.standard_normal(N), 4) * 15, 0.2, 2)
        sig = motor * 0.05 * rot + swish * 0.012 + squeeze * 0.022
        sfx[:, c] += sig * g_pr * press_env * (1 + 0.35 * p_pr * (1 if c == 1 else -1))
    # felt drips into the save-all tray (from the visual emitter)
    hits_f = emitter_impacts(33, 380, spawn_feltdrain, -2.55, T0 + 7.0, T0 + DUR)

    def g_felt(i, x, z):
        f = min(len(CAM) - 1, int(i / SR * FPS))
        d = np.linalg.norm(cam_pos[f] - np.array([x, -2.55, z]))
        pan = float(np.clip((x - cam_look[f][0]) / 6, -0.8, 0.8))
        return min(1.2, 2.6 / max(d, 0.5)) * press_env[i], pan

    sfx += place_grains(hits_f, g_felt, rng, 0.03)
    return sfx, {'forming_drop_impacts': len(hits), 'felt_drop_impacts': len(hits_f)}


# ----------------------------------------------------------------------------- 4. mix + master
def asr_words(vo_st):
    tmp = os.path.join(OUT, '_vo_for_asr.wav')
    sf.write(tmp, vo_st.mean(1).astype(np.float32), SR)
    env = {**os.environ, 'HF_HUB_DISABLE_XET': '1'}
    res = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'asr_check.py'), tmp], capture_output=True, text=True, env=env, cwd=HERE)
    os.remove(tmp)
    return json.loads(res.stdout.strip().splitlines()[-1])


def main():
    meter = pyln.Meter(SR)
    vo_m, placed = build_vo()
    music = build_music()
    sfx, sfx_info = build_sfx()
    vo = np.stack([vo_m, vo_m], 1)
    # stem levels (pre-master): speech forward, music bed, SFX present but supportive
    vo *= db(-18 - meter.integrated_loudness(vo))
    music *= db(-27 - meter.integrated_loudness(music))
    sfx *= db(-25 - meter.integrated_loudness(sfx))
    # ducking from the VO envelope: music -11 dB, SFX -6 dB while speech is active
    e = env_follow(vo_m / (np.max(np.abs(vo_m)) + 1e-9), 0.02, 0.35)
    active = np.clip((e - 0.02) / 0.06, 0, 1)
    duck_m = db(-11 * active)
    duck_s = db(-6 * active)
    mix = vo + music * duck_m[:, None] + sfx * duck_s[:, None]
    # natural audible start/end for a standalone excerpt (the full film crossfades instead)
    mix *= smooth_curve([0, 0.25, DUR - 0.6, DUR], [0, 1, 1, 0])[:, None]
    # master: loudness to -16 LUFS, then true-peak safe limiting at -1.2 dBTP ceiling
    mix *= db(-16 - meter.integrated_loudness(mix))
    tp = true_peak_dbtp(mix)
    if tp > -1.2:
        up = resample_poly(mix, 4, 1, axis=0)
        peak = np.max(np.abs(up), 1)
        ceil = db(-1.3)
        gr = np.minimum(1, ceil / np.maximum(peak, 1e-9))
        # lookahead-ish smoothing of gain reduction (min-filter then release)
        from scipy.ndimage import minimum_filter1d
        gr = minimum_filter1d(gr, size=4 * int(0.003 * SR))
        a = math.exp(-1 / (0.08 * 4 * SR))
        for i in range(1, len(gr)):
            gr[i] = min(gr[i], a * gr[i - 1] + (1 - a))
        mix = resample_poly(up * gr[:, None], 1, 4, axis=0)[:N]
        mix *= db(-16 - meter.integrated_loudness(mix))
        while true_peak_dbtp(mix) > -1.0:
            mix *= db(-0.1)
    # stems scaled into the master's gain structure (so stems sum ~ to the mix)
    write24(os.path.join(OUT, 'vo.wav'), vo)
    write24(os.path.join(OUT, 'music.wav'), music * duck_m[:, None])
    write24(os.path.join(OUT, 'sfx.wav'), sfx * duck_s[:, None])
    write24(os.path.join(OUT, 'mix.wav'), mix)
    # alignment: ASR on the placed VO -> word timings -> caption cues (frames)
    asr = asr_words(vo)
    words = asr['words']

    def first(word, after=0.0):
        for w in words:
            if w['w'].lower().strip('.,') == word and w['s'] >= after:
                return w
        raise RuntimeError(f'word {word} not found in ASR: {asr["text"]}')

    # line onsets are exact (we placed them); Whisper is used only for the mid-sentence split
    a1, a2, b1 = placed
    w_making = first('making', b1['start'])
    assert b1['start'] < w_making['s'] < b1['end'], 'ASR split word outside its line'
    last = words[-1]
    to_f = lambda s: int(round(s * FPS))
    captions = [
        {'from': to_f(a1['start'] - 0.12), 'to': to_f(a2['start'] - 0.1), 'caption': 'Pulp spreads across a moving mesh.'},
        {'from': to_f(a2['start'] - 0.1), 'to': to_f(SCENE_SPLIT), 'caption': 'Water drains. Fibres form a wet sheet.'},
        {'from': to_f(SCENE_SPLIT), 'to': to_f(w_making['s'] - 0.1), 'caption': 'Rollers squeeze out more water.'},
        {'from': to_f(w_making['s'] - 0.1), 'to': to_f(DUR), 'caption': 'The sheet becomes more compact.'},
    ]
    json.dump({'voice': VOICE, 'speed': SPEED, 'lines': placed, 'asr_text': asr['text'], 'words': words, 'captions': captions},
              open(os.path.join(ROOT, 'src', 'audio', 'vo_timing.json'), 'w'), indent=1)
    report = {
        'integrated_lufs': round(meter.integrated_loudness(mix), 2),
        'true_peak_dbtp': round(true_peak_dbtp(mix), 2),
        'sample_peak_dbfs': round(20 * math.log10(np.max(np.abs(mix))), 2),
        'vo_lines': placed, 'vo_last_word_end_s': last['e'], 'asr_text': asr['text'],
        'first_audible_s': round(float(np.argmax(np.abs(mix).max(1) > db(-50)) / SR), 3),
        'scene_split_s': SCENE_SPLIT, 'sfx': sfx_info,
        'stems_lufs': {k: round(meter.integrated_loudness(v), 2) for k, v in [('vo', vo), ('music_ducked', music * duck_m[:, None]), ('sfx_ducked', sfx * duck_s[:, None])]},
    }
    json.dump(report, open(os.path.join(OUT, 'audio_report.json'), 'w'), indent=1)
    print(json.dumps(report, indent=1))


if __name__ == '__main__':
    main()
