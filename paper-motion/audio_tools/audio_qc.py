"""Objective audio QC (no listening available to the agent): ASR on the full mix, speech/bed ratio,
per-second stem levels, clipping, spectrogram image."""
import json, os, subprocess, sys, numpy as np, soundfile as sf
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.path.dirname(HERE), 'out', 'audio')
mix, sr = sf.read(os.path.join(OUT, 'mix.wav')); vo, _ = sf.read(os.path.join(OUT, 'vo.wav'))
mu, _ = sf.read(os.path.join(OUT, 'music.wav')); fx, _ = sf.read(os.path.join(OUT, 'sfx.wav'))
res = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'asr_check.py'), os.path.join(OUT, 'mix.wav')], capture_output=True, text=True, env={**os.environ, 'HF_HUB_DISABLE_XET': '1'}, cwd=HERE)
asr = json.loads(res.stdout.strip().splitlines()[-1])
rms = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
sec = lambda x: [round(rms(x[i * sr:(i + 1) * sr]), 1) for i in range(15)]
speech = np.abs(vo).max(1) > 10 ** (-40 / 20)
from scipy.ndimage import binary_dilation
speech = binary_dilation(speech, iterations=sr // 20)
bed = (mu + fx)
ratio = rms(vo[speech]) - rms(bed[speech])
rep = {'mix_asr_text': asr['text'], 'mix_asr_mean_word_prob': round(float(np.mean([w['p'] for w in asr['words']])), 3),
       'speech_to_bed_db_during_speech': round(ratio, 1), 'clipped_samples': int((np.abs(mix) >= 0.999).sum()),
       'per_second_db': {'mix': sec(mix), 'vo': sec(vo), 'music': sec(mu), 'sfx': sec(fx)},
       'tail_last_100ms_db': round(rms(mix[-sr // 10:]), 1), 'head_first_100ms_db': round(rms(mix[:sr // 10]), 1)}
print(json.dumps(rep, indent=1))
json.dump(rep, open(os.path.join(OUT, 'audio_qc.json'), 'w'), indent=1)
fig, ax = plt.subplots(4, 1, figsize=(14, 9), sharex=True)
for a, (n, x) in zip(ax, [('mix', mix), ('voice', vo), ('music', mu), ('sfx', fx)]):
    a.specgram(x.mean(1), NFFT=2048, Fs=sr, noverlap=1536, cmap='magma', vmin=-130, vmax=-30); a.set_ylim(0, 12000); a.set_ylabel(n)
    a.axvline(8.0, color='c', lw=1)
ax[-1].set_xlabel('seconds (cyan = scene 05/06 cut)'); plt.tight_layout(); plt.savefig(os.path.join(OUT, 'spectrogram.png'), dpi=80)
