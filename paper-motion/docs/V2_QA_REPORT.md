# V2 audiovisual sample: QA report (scenes 05–06, global 00:28–00:43)

## Deliverables (`paper-motion/out/`)
- **Master:** `V2_REVIEW_AV_sample_05-06_forming_pressing_1080p_MASTER.mp4`, 31.7 MB
- **Mobile review copy:** `V2_REVIEW_AV_sample_05-06_forming_pressing_720p_MOBILE.mp4`, 6.1 MB. Derived from the master; the master is not replaced.
- **Stems:** `audio/vo.wav`, `audio/music.wav`, `audio/sfx.wav`, `audio/mix.wav`, all 48 kHz / 24-bit stereo. Score: `audio/music_score.mid`.
- **QC evidence (`qc_v2/`):** contact sheet, V1|V2 comparisons at 0/3/7/8/10/14 s, 375/390 px phone frames, caption-sync strip. Also `audio/spectrogram.png` and `audio/audio_qc.json`.
- **V1 is preserved:** `V1_sample_…mp4`, git tag `sample-v1`, and `src/v1/`.

## Checks (actual output of `tools/verify.sh … --audio` and `audio_tools/audio_qc.py`)
| Check | Result |
|---|---|
| Video | H.264, 1920×1080, yuv420p, 30/1 fps, **450 decoded frames, 15.000 s** |
| Blank/flat frames (signalstats) | 0 of 450. Luma means range 111.5–187.1 |
| Audio stream | AAC, 48 kHz, 2 ch, 15.000 s |
| Loudness (decoded AAC, ebur128) | **-16.0 LUFS** integrated, LRA 2.5 LU, true peak **-1.2 dBTP** |
| Clipping | 0 clipped samples in the mix |
| Speech intelligibility | Whisper small.en on the **full mix** reproduces the script word for word. Mean word confidence 0.989 |
| Speech vs bed | +10.8 dB during speech (music ducked 11 dB, SFX ducked 6 dB) |
| Caption sync | Onsets come from the VO placement: 0.57 s, 3.36 s, 8.00 s (scene cut), and 10.83 s (Whisper timestamp of "making"). Verified on rendered frames |
| Narration timing | A1 0.70–3.04 s · A2 3.46–6.75 s · B1 8.30–13.18 s. Each line stays inside its scene. Natural pace of about 2.6 words/s |
| SFX sync | Drip impacts reproduce the visual emitters (same PRNG, bit-identical): 10,669 forming impacts and 2,535 felt impacts. Level and pan follow the camera path |
| Mobile copy | 1280×720, 450 frames, AAC 48 kHz, 15.000 s |

## Renderer decision
I benchmarked Blender headless: 104 s per frame for a simplified frame, with no denoiser in the available build (`tools/blender_bench/RESULT.md`). That is not practical here, so the improved Three.js renderer is kept.

## Limits and open items
- **Listening:** the agent cannot listen to audio. Quality was judged objectively with speech recognition, spectrograms, level measurements and loudness metering, not by ear. A human listening pass is the remaining audio check.
- **Physics:** water and fibre motion are illustrative approximations, not fluid simulation.
- **Voice choice:** the voice is the open Kokoro `af_heart` (US English). A different voice or accent is a one-line change plus a rebuild.
- **Full film:** scenes 01–04, 07 and 08 are not built yet. 07/08 will be original 3D reconstructions based on the storyboard, as authorised.
