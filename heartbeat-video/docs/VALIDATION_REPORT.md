# Validation report

Everything below was actually run in this environment on 2026-11-28 (Linux, Node 22, Remotion 4.0.547,
Chromium headless shell 1243, ffmpeg 6.1).

## 1. Automated QC — `npm test` (scripts/validate.ts) — 38/38 PASS

```
PASS  Total frames = 1800 (60 s @ 30 fps) — 1800
PASS  Scene frame ranges match brief and are contiguous — s01:0-179 s02:180-419 s03:420-719 s04:720-959 s05:960-1259 s06:1260-1619 s07:1620-1799
PASS  AV and semilunar valves of a side are never open together — 0 violating frames
PASS  S06 isovolumetric contraction: all four valves closed (49–49.5 s) — 16 frames
PASS  S06 isovolumetric relaxation: all four valves closed (51.5–52 s) — 16 frames
PASS  S03 17–20 s: tricuspid open, pulmonary closed (filling)
PASS  S03 22–24 s: tricuspid closed, pulmonary opens (ejection)
PASS  S05 35–37 s: mitral open, aortic closed
PASS  S05 37–38 s: mitral closed (isovolumetric), 38–42 s aortic open
PASS  Ventricles contract together (shared activation for RV and LV)
PASS  S1 cues at AV-valve closure, S2 at semilunar closure — 36 heart-sound events
PASS  Conduction order SA → atria → AV delay → His → branches → Purkinje — 20 < 60 < 120 < 150 < 166 < 186 < 210
PASS  Atrial contraction follows atrial depolarisation — depol 1320, contraction 1368
PASS  Ventricular contraction follows Purkinje activation — Purkinje done 1470, contraction 1471
PASS  Right-heart routes pass tricuspid then pulmonary
PASS  Left-heart routes pass mitral then aortic
PASS  Pulmonary arteries oxygen-poor, pulmonary veins oxygen-rich (route indicators)
PASS  [right] particles never move backward — 0 backward steps
PASS  [right] valve planes crossed only while that valve is open — 171 crossings, 0 through closed valves
PASS  [right] particle centres inside their chamber/vessel mask — 21566 samples; 29 within 6 px of a wall (glyph clipped by mask), 0 further out
PASS  [right] no particles inside the interventricular septum — 0
PASS  [lung] particles never move backward — 0 backward steps
PASS  [lung] valve planes crossed only while that valve is open — 18 crossings, 0 through closed valves
PASS  [lung] particle centres inside their chamber/vessel mask — 6949 samples; 12 within 6 px of a wall (glyph clipped by mask), 0 further out
PASS  [lung] no particles inside the interventricular septum — 0
PASS  [left] particles never move backward — 0 backward steps
PASS  [left] valve planes crossed only while that valve is open — 126 crossings, 0 through closed valves
PASS  [left] particle centres inside their chamber/vessel mask — 22171 samples; 48 within 6 px of a wall (glyph clipped by mask), 0 further out
PASS  [left] no particles inside the interventricular septum — 0
PASS  [all] particles never move backward — 0 backward steps
PASS  [all] valve planes crossed only while that valve is open — 279 crossings, 0 through closed valves
PASS  [all] particle centres inside their chamber/vessel mask — 31198 samples; 67 within 6 px of a wall (glyph clipped by mask), 0 further out
PASS  [all] no particles inside the interventricular septum — 0
PASS  O₂ molecules travel alveolus → capillary
PASS  CO₂ molecules travel capillary → alveolus
PASS  No overlapping / clipped anatomical labels — checked every 2nd frame 180–1619
PASS  Particle simulation deterministic (hash stable) — 1df411421dd6613e
PASS  No Math.random / Date.now / setTimeout / setInterval in render code
```

The particle checks cover every simulated frame (direction, valve crossings) and every third frame
for position (point-in-polygon against the same deformed chamber/vessel shapes used as SVG clip
masks). "Within 6 px of a wall" means the glyph centre sits on the edge. The clip mask trims the
glyph, so nothing is drawn outside the lumen. Label checks run on every second frame from 180 to
1619 against each other, the safe area and the HUD zones (chip, badges, phase strip, ECG,
legend, captions).

## 2. TypeScript — `npx tsc --noEmit` — no errors

## 3. MP4 render — `npm run render` — succeeded

```
ffprobe out/heartbeat-journey.mp4
video: h264 1920x1080 30/1 fps, 1800 frames counted (nb_read_frames=1800)
audio: aac 48 kHz stereo
container duration 60.011 s     file size 29.1 MB     render wall time 2 m 45 s (4 cores)
audio loudness (volumedetect): mean −33.2 dB, peak −9.6 dB
```

## 4. Render determinism

Frame 1500 rendered twice as separate processes: identical MD5 `d9f218e4785cf86ea9a7a5e05c3d922e`.
The particle-simulation hash is stable across runs (check in §1).

## 5. Preview interface

`preview/dist` was served with `vite preview` and driven with headless Chromium/Playwright:
scene navigation (jumped to Scene 05, frame 960), Play → Pause (moved on to frame ~1040), Mute
toggle. **No console errors.** With `python -m http.server`, audio seeking fails because that
server doesn't support HTTP Range requests. Use `vite preview` or any server that supports
ranges.

## 6. Visual review

Contact sheets of more than 30 frames across all seven scenes were reviewed by eye during
development. That review led to fixes to the label leaders, the vessel reveal end-caps, the
AV-plane clip for the conduction tint and the final-title wrapping.

## Remaining limitations (not resolved)

* **No recorded narration.** The seven VO slots are empty. Captions are burned in by default
  (`showCaptions:false` turns them off). Re-time against real recordings once they exist.
* **Artwork is procedural stand-ins.** None of the five planned PNGs was supplied, and the PNG
  slots are not wired into the scenes yet (see ASSET_INVENTORY.md).
* **Schematic, not quantitative.** Flow, contraction and valve curves are schematic shapes in the
  correct order and phase. They are not a pressure or CFD simulation. Right and left valves are
  shown moving at exactly the same moment; in reality the pulmonary/tricuspid timing differs
  slightly from the aortic/mitral timing.
* **Simplified frontal cutaway.** The RV outflow tract is drawn in front of the LV outflow tract
  and ghosted during Scene 05 so the aortic valve can be seen. The right pulmonary veins and the
  descending aorta pass behind the heart and are only partly visible. The interatrial septum is
  not drawn as a separate layer.
* **Educational tempo.** Scenes 01, 02 and 07 beat at about 37, 36 and 50 beats per minute, a calm
  pace rather than the real resting rate of about 75 bpm (about 0.8 s per beat). Scenes 03, 05 and 06
  are slowed much further and labelled on screen.
* **Music** is a simple synthesised pad. It is original, but a commissioned or licensed score
  would sound more premium.
* The label-overlap check uses estimated text widths (0.56 × font size per character), not
  measured glyph boxes.


---

# V2 validation (run 2026-11-28)

* `npm test` runs the V1 suite (38/38 PASS, engine unchanged) and the V2 suite below.
* `npx remotion render src/index.ts HeartbeatJourneyV2`: ffprobe reports h264 1920×1080, 30 fps,
  **1800 frames counted**, AAC audio, 60.011 s, 37.5 MB, rendered in 3 m 30 s.
* V1 still renders pixel-identically: frame 1500 MD5 `d9f218e4785cf86ea9a7a5e05c3d922e`.
* Phone export `heartbeat-journey-v2-phone.mp4`: 1280×720, 1800 frames, 8.2 MB.

```
PASS  Labels: no overlap, clipping, HUD-zone collision or off-screen anchor (all 1800 frames) — ok
PASS  Progressive reveal: at most 2 labels animate in together — max 2
PASS  Subtitles fit one line in the panel (est.) — widest ≈ 1441 px
PASS  Subtitle cues are contiguous within each VO slot
INFO  whip-pan under the 31 s cross-dissolve: max 79.4 px/frame (frames 930–959)
PASS  Camera continuity: no cuts (max pan per frame < 60 px, zoom change < 8 %/frame) — pan 47.4 px @167, zoom 7.8 %
PASS  contrast: ink on ivory (S01/S02 darkest bg) — 12.37:1
PASS  contrast: ink on cool bg (S03) — 12.47:1
PASS  contrast: ink on blush (S04) — 12.45:1
PASS  contrast: ink on warm neutral (S05) — 11.51:1
PASS  contrast: light ink on navy (S06 lightest bg) — 14.61:1
PASS  contrast: secondary ink on S05 bg — 5.93:1
PASS  contrast: secondary light ink on S06 bg — 9.31:1
PASS  contrast: red label on S05 bg — 4.81:1
PASS  contrast: blue label on S04 bg — 4.93:1
PASS  contrast: O₂ label on microscope bg — 5.47:1
PASS  contrast: CO₂ label on microscope bg — 5.54:1
PASS  contrast: open pill (light scenes) — 5.27:1
PASS  contrast: open pill (S06) — 9.91:1
PASS  contrast: ECG trace on panel — 9.91:1

ALL V2 CHECKS PASSED
```

The label checks use estimated text widths (Manrope at 0.565–0.6 × font size per character), not
measured glyph boxes. The 930–959 whip-pan comes from V1's camera path. It happens under the
cross-dissolve out of the microscope view, and it is the only place the per-frame pan exceeds 60 px.
