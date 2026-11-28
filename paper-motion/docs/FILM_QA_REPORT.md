# From Tree to Paper: full 60 s film QA report

## Deliverables (`paper-motion/out/`)
- **Master:** `FROM_TREE_TO_PAPER_full_60s_1080p_MASTER.mp4`
- **Mobile review copy:** `FROM_TREE_TO_PAPER_full_60s_720p_MOBILE.mp4`. Derived from the master; the master is not replaced.
- **Stems:** `audio_film/{vo,music,sfx,mix}.wav`, 48 kHz / 24-bit. Score: `film_score.mid`.
- **QC (`qc_film/`):** contact sheet (1 frame every 2 s), scene-cut frames, 375/390 px phone frames, signalstats.
- **Earlier versions kept:** V1, the silent V2 and the V2 AV sample.

## Checks (actual output of `tools/verify_film.sh`, `tools/check-film-labels.ts`, audio QC)
| Check | Result |
|---|---|
| Video | H.264, 1920×1080, yuv420p, 30 fps, **1800 decoded frames, 60.000 s** |
| Blank/flat frames | 0 of 1800. Luma means range 94.4–187.1 |
| First frame of each of the 8 scenes | All fully rendered (no missing textures) |
| Audio stream | AAC, 48 kHz stereo, 60.000 s |
| Loudness (decoded AAC) | Master: -16.0 LUFS, true peak -1.8 dBTP. Mobile copy: -16.0 LUFS, -1.4 dBTP |
| Speech intelligibility | Whisper on the full mix reproduces the full script word for word. Mean word confidence 0.98 |
| Speech vs bed | +11.2 dB during speech. No clipped samples |
| Narration fit | 10/10 lines inside their scenes at the natural speed (0.88) |
| Callouts | 10/10 anchors stay on-screen and clear of the caption and title areas for their whole lifetime |
| Captions | Generated from actual VO timing (line onsets plus Whisper split words). One line each, 74 px |

## Scenes
1. **Forest:** a 3D oak with bark relief, about 7,000 swaying leaves, fir cards, falling leaves, mist and sun shafts, with keyframe-01 parallax layers in the distance.
2. **Logs to chips:** roller infeed, a rotating debarking drum (bark clipped off inside it, bark strips falling), a disc chipper with knives, ballistic chips onto a moving belt.
3. **Digester cutaway:** chips fall in, swirl down and cook into fibres by depth, with amber liquor, a rotating agitator, heat bubbles, a chemical inlet and the outlet flow.
4. **Cleaning:** drum screen with rejects, a draining inclined screen into cool water, then an underwater macro of individual fibres.
5–6. **Forming and pressing:** the approved V2 scenes, unchanged.
7. **Drying and smoothing:** serpentine web on exact tangent arcs around 7 synchronised dryer cylinders, moisture wisps, a 4-roll counter-rotating calender.
8. **Finishing:** an unwinding parent roll, a rotary cutter synchronised to the sheet length, separation and stacking, then a match-cut to the table with a view of the forest and a 1.5 s hero hold.

## Limits
- **Listening:** the agent cannot listen. Audio quality was judged by speech recognition, metering and spectral checks. A human listening pass is recommended.
- **Physics and machinery:** process, water and fibre motion are illustrative approximations. The machinery is illustrative, not engineering drawings.
- **Scenes 07–08:** original 3D reconstructions from the storyboard concept panels; no full-resolution art was supplied.
