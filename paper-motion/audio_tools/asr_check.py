"""Intelligibility + timing check: transcribe a WAV with Whisper small.en and print words with timestamps."""
import sys, json, numpy as np, soundfile as sf
from scipy.signal import resample_poly
from faster_whisper import WhisperModel
a, sr = sf.read(sys.argv[1], dtype='float32')
if a.ndim > 1: a = a.mean(1)
from math import gcd
g = gcd(sr, 16000); a16 = resample_poly(a, 16000 // g, sr // g).astype(np.float32)
m = WhisperModel('small.en', device='cpu', compute_type='int8', download_root='models/whisper')
segs, _ = m.transcribe(a16, word_timestamps=True, beam_size=5)
words = [{'w': w.word.strip(), 's': round(w.start, 3), 'e': round(w.end, 3), 'p': round(w.probability, 3)} for s in segs for w in s.words]
print(json.dumps({'text': ' '.join(x['w'] for x in words), 'words': words}))
