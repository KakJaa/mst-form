"""Build narration audio + timeline JSON from chosen TTS takes and Whisper word timings.
usage: python scripts_timeline.py <tts_dir> <scores.json> <choice json: {"L1":"L1_t0.wav",...}> <mode preview|final>"""
import sys, json, os, re, numpy as np, soundfile as sf
from scipy import signal
tts, scores, choice, mode = sys.argv[1], json.load(open(sys.argv[2])), json.loads(sys.argv[3]), sys.argv[4]
lines = json.load(open(os.path.join(tts, 'lines.json')))
ROOT = os.path.dirname(os.path.abspath(__file__)); AUD = os.path.join(ROOT, 'public/audio'); FPS = 30
SR = 44100
def prep(key):
    fn = choice[key]; a, sr = sf.read(os.path.join(tts, 'out', fn))
    if a.ndim > 1: a = a.mean(1)
    a = signal.resample_poly(a, SR, sr) if sr != SR else a
    sc = scores[fn]; s0, s1 = sc['speech']
    lead = max(0, s0 - 0.04); tail = min(len(a)/SR, s1 + 0.12)
    a = a[int(lead*SR):int(tail*SR)]
    # gentle voice polish: highpass 80Hz, presence lift, normalize to ~ -16 LUFS-ish RMS
    b, c = signal.butter(2, 80/(SR/2), 'high'); a = signal.lfilter(b, c, a)
    b, c = signal.butter(2, [2500/(SR/2), 6000/(SR/2)], 'band'); a = a + 0.25*signal.lfilter(b, c, a)
    rms = np.sqrt(np.mean(a**2)); a = a * (0.11/rms); a = np.tanh(a*1.2)/1.2
    fa = int(0.01*SR); a[:fa] *= np.linspace(0,1,fa); a[-fa*3:] *= np.linspace(1,0,fa*3)
    out = f'nar_{key}.wav'; sf.write(os.path.join(AUD, out), a.astype(np.float32), SR)
    dur = len(a)/SR
    # word timings: script words mapped onto whisper words
    disp = lines[key].split()
    ww = [w for w in sc['words'] if w['w'].strip()]
    if len(ww) == len(disp):
        words = [{'w': d, 's': round(w['s']-lead, 3), 'e': round(w['e']-lead, 3)} for d, w in zip(disp, ww)]
    else:
        st = (ww[0]['s'] if ww else s0) - lead; en = (ww[-1]['e'] if ww else s1) - lead
        tot = sum(len(d)+1 for d in disp); acc = 0; words = []
        for d in disp:
            s = st + (en-st)*acc/tot; acc += len(d)+1; e = st + (en-st)*acc/tot
            words.append({'w': d, 's': round(s,3), 'e': round(e-0.03,3)})
    for w in words: w['s'] = max(0, w['s']); w['e'] = min(dur, max(w['e'], w['s']+0.08))
    # optional natural list pauses: insert silence after given words
    for i, w in enumerate(words):
        g = GAPS.get(key, {}).get(w['w'].strip(',.?').lower())
        if not g or i + 1 >= len(words): continue
        cut = (w['e'] + words[i+1]['s']) / 2; ci = int(cut*SR)
        a = np.concatenate([a[:ci], np.zeros(int(g*SR)), a[ci:]])
        for w2 in words[i+1:]: w2['s'] = round(w2['s'] + g, 3); w2['e'] = round(w2['e'] + g, 3)
    if GAPS.get(key):
        sf.write(os.path.join(AUD, out), a.astype(np.float32), SR); dur = len(a)/SR
    return {'key': key, 'text': lines[key], 'file': out, 'dur': round(dur, 3), 'words': words}
def wstart(L, prefix):
    for w in L['words']:
        if w['w'].lower().startswith(prefix): return w['s']
    raise Exception(prefix)
GAPS = {'L3': {'menggoreng': 0.3, 'menumis': 0.36, 'mengukus': 0.5}}
F = lambda s: int(round(s*FPS))
if mode == 'preview':
    L1, L2, L3 = prep('L1'), prep('L2'), prep('L3')
    L1['start'] = 0.3
    s3 = max(L1['start'] + L1['dur'] + 0.3, 3.0)
    L2['start'] = s3 + 0.3
    L3['start'] = L2['start'] + L2['dur'] + 0.25
    s4 = L3['start'] + wstart(L3, 'menggoreng') - 0.12
    cuts = [L3['start'] + wstart(L3, p) - 0.1 - s4 for p in ['menumis', 'mengukus', 'merebus']]
    end = max(15.0, L3['start'] + L3['dur'] + 1.2)
    total = F(end)
    S2, S3, S4 = 0, F(s3), F(s4)
    c = [F(x) for x in cuts]
    sfx = [
        ('whoosh.wav', 0, 0.5), ('thud.wav', 34, 0.6),
        ('lid.wav', S3 + 4, 0.7), ('steam.wav', S3 + 6, 0.35), ('whoosh.wav', S3 + 14, 0.35), ('boil.wav', S3 + 20, 0.18),
        ('pop.wav', S3 + 50, 0.5), ('pop.wav', S3 + 62, 0.5),
        ('whoosh.wav', S4 - 6, 0.4), ('crack.wav', S4, 0.6), ('sizzle.wav', S4 + 8, 0.22),
        ('whoosh.wav', S4 + c[0] - 14, 0.12), ('stirfry.wav', S4 + c[0], 0.22),
        ('whoosh.wav', S4 + c[1] - 14, 0.12), ('steam.wav', S4 + c[1], 0.2),
        ('whoosh.wav', S4 + c[2] - 14, 0.12), ('splash.wav', S4 + c[2] + 7, 0.3), ('boil.wav', S4 + c[2], 0.25),
    ]
    durs = {'sizzle.wav': c[0] - 8 + 4, 'stirfry.wav': c[1] - c[0] + 4, 'steam.wav': 60, 'boil.wav': 90}
    tl = {'durationInFrames': total, 'scenes': {'s2': [S2, S3], 's3': [S3, S4], 's4': [S4, total]}, 'cuts': c,
          'lines': [L1, L2, L3], 'music': {'startFrom': F(4.0), 'vol': 0.5},
          'sfx': [{'file': f, 'frame': fr, 'vol': v, 'dur': durs.get(f, 60)} for f, fr, v in sfx]}
    tl['sfx'][2+3]['dur'] = S4 - (S3 + 20)  # pot boil under exploded view
    json.dump(tl, open(os.path.join(ROOT, 'src/data/preview.json'), 'w'), indent=1)
    print(json.dumps({'total_s': end, 's3': s3, 's4': s4, 'cuts': cuts, 'lines': [(l['key'], l['start'], l['dur']) for l in [L1, L2, L3]]}, indent=1))
