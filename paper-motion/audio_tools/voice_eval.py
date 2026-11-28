import os, sys, json, subprocess, re, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
LINES = ["Watery pulp spreads across a moving mesh.", "As water drains away, the fibres form a wet sheet.",
         "Powerful rollers squeeze out more water, making the sheet thinner and more compact."]
k = Kokoro('models/model.onnx', 'models/voices.npz')
norm = lambda s: re.sub(r"[^a-z ]", "", s.lower().replace('fibers', 'fibres')).split()
for voice, lang in [('af_heart', 'en-us'), ('bf_emma', 'en-gb'), ('bm_george', 'en-gb'), ('am_michael', 'en-us')]:
    parts = []
    for ln in LINES:
        a, sr = k.create(ln, voice=voice, speed=0.95, lang=lang)
        parts += [a, np.zeros(int(0.35 * sr), np.float32)]
    a = np.concatenate(parts); f = f'eval_{voice}.wav'; sf.write(f, a, sr)
    r = json.loads(subprocess.run([sys.executable, '-I', 'asr_check.py', f], capture_output=True, text=True, env={**os.environ, 'HF_HUB_DISABLE_XET': '1'}).stdout.strip().splitlines()[-1])
    ref = norm(' '.join(LINES)); hyp = norm(r['text'])
    # word error rate (Levenshtein)
    d = np.arange(len(hyp) + 1)
    for i, rw in enumerate(ref, 1):
        prev, d[0] = d.copy(), i
        for j, hw in enumerate(hyp, 1): d[j] = min(prev[j] + 1, d[j - 1] + 1, prev[j - 1] + (rw != hw))
    wer = d[-1] / len(ref); probs = [w['p'] for w in r['words']]
    print(f"{voice:11s} dur={len(a)/sr:5.2f}s WER={wer:.3f} meanP={np.mean(probs):.3f} minP={min(probs):.2f} wps={len(ref)/(len(a)/sr - 0.35*3):.2f} | {r['text']}")
