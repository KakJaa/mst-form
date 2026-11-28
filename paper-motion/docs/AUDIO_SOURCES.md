# Audio sources and licences (V2 sample, scenes 05–06)

| Element | Source | Licence | Path |
|---|---|---|---|
| Narration | Synthesised locally with **Kokoro-82M** v1.0 (ONNX export `onnx-community/Kokoro-82M-v1.0-ONNX`, voice `af_heart`, speed 0.88) via `kokoro-onnx` 0.6.1 | Apache-2.0 (model weights and voices) | `out/audio/vo.wav` |
| Music | **Original score** composed in `audio_tools/build_audio.py` (D major, 90 bpm; strings, piano, bass, pizzicato pulse in the pressing section), rendered with FluidSynth + **FluidR3_GM.sf2** (Ubuntu `fluid-soundfont-gm`) | Composition: original to this project. Soundfont: MIT | `out/audio/music.wav`, `out/audio/music_score.mid` |
| Sound effects | **Procedurally synthesised** in `audio_tools/build_audio.py` (room tone, headbox pour and bubbling, mesh drainage, roller/felt hum, nip squeeze, drips). Drip timing reproduces the seeded visual droplet emitters; level and pan follow the real camera path | Original to this project | `out/audio/sfx.wav` |
| Speech check (QC only, not in the mix) | Whisper `small.en` via `faster-whisper` (CTranslate2 export `Systran/faster-whisper-small.en`) | MIT | — |

No paid APIs, purchases or credentials were used, and there are no third-party recordings. Stems and mix are 48 kHz, 24-bit stereo WAV. The MP4 audio is AAC-LC, 48 kHz stereo.
Rebuild with `HF_HUB_DISABLE_XET=1 audio_tools/.venv/bin/python -I audio_tools/build_audio.py`. QC: `audio_tools/audio_qc.py`.
