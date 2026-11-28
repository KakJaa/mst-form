# From Tree to Paper: representative scene (05 Forming → 06 Pressing)

MotionDirector OS · L2 Artistic Hybrid + L3 Cinematic 3D · **prototype for approval, not the final film**

Global frames 840–1290 (00:28–00:43) of the 1800-frame master timeline. 1920×1080, 30 fps, 450 frames.

## Stack
- Remotion 4 (frame-deterministic timeline, overlay text) + @remotion/three / Three.js 0.169 (real mesh geometry)
- @react-three/postprocessing (bloom, vignette, grade), Manrope via @fontsource (OFL)
- FFmpeg for the final yuv420p / BT.709 encode. No paid APIs.

## What is built (genuine geometry, all state = f(frame))
- Headbox with converging nozzle, slice lip, and a pulp jet with flow textures scrolling at jet speed
- Woven forming wire (alpha-tested mesh texture) moving at web speed V. Breast, couch and table rolls rotate at ω = V/r
- 4,200 seeded instanced fibres: suspended and tumbling in the slurry, then settling and aligning (machine-direction bias) into a mat
- Continuous paper web mesh from headbox to past the press. Thickness drains along the wire and compresses at the nip, with colour shifting from watery to wet mat to pressed sheet. It never disappears.
- Seeded drainage droplets with velocity-stretched streaks and splash rings, translucent drainage curtains, and save-all trays (cutaway)
- Press: two counter-rotating steel rolls (bolted end caps make rotation visible) with surface speed matched to V, a press felt loop over guide rolls, nip spray, felt drainage into a cutaway tray
- L2 hybrid: blurred plates cropped from supplied keyframes 05/06 used only as the distant factory backdrop
- Screen-space overlay: title (86 px), captions (70 px), labels (64 px) with leaders projected from the same camera function

## Commands
```
npm install
npm run studio                 # interactive preview
./stills.sh 0 160 380          # inspection stills -> out/stills
npm run render:sample          # -> out/sample_forming_pressing_SILENT.mp4 (~9 min, software GL)
npm run finalize:sample        # -> out/sample_05-06_forming_pressing_SILENT_PREVIEW.mp4 (yuv420p)
npm run verify:sample
```
`SampleFormingPressingClean` renders the same scene without the SILENT PREVIEW tag.

## Outstanding / not done
- **No audio**: no VO, music or SFX were supplied. The sample is explicitly a silent preview, and narration timing is the draft.
- Scenes 07–08 have storyboard panels only. Standalone art and models are still pending (per README).
- Scenes 01–04 are not yet built. Approval of this sample is needed first.
- Water and fibre motion is an illustrative approximation, not a fluid simulation. The machinery is illustrative, not an engineering drawing.
- Caption text measures ~13.6 CSS px at a 390 px embed width, slightly under the 14–16 px target. Labels and titles meet it.
- Blender was not available in this environment; all geometry is procedural Three.js.

---

# V2 (REVISION_01): materials, lighting, water, cinematic look, mobile readability

V1 is preserved: git tag `sample-v1`, a frozen copy of its source in `src/v1/`, the V1 composition IDs (`SampleFormingPressing`, `SampleFormingPressingClean`) left as they were, and the V1 render kept as `out/V1_sample_05-06_…mp4`.
V2 compositions are `SampleFormingPressingV2` (review tag) and `SampleFormingPressingV2Clean` (no tag).

## Changes
- **Look:** a procedural industrial-hall reflection environment (warm overhead strips, cool windows, bright front reflector), a warm overhead key with soft shadows (4k map), cool fill, cool rim, small-radius N8AO contact shading, lighter bloom and vignette.
- **Materials:** brushed steel with a directional roughness map, chamfered rims, layered end caps and bolts; bevelled (RoundedBox) muted-blue frames with paint mottling; yellow used only for accents; tray water tinted naturally, with a ripple normal map.
- **Forming:**
  - The web is now a fibre-mat layer under a separate translucent water layer, which carries rippling flow and fades out at the dry line.
  - The mat uses a seeded texture of curled fibres with a relief normal map, plus a per-vertex wet-sheen shader that runs from glossy slurry to matte paper.
  - About 5,400 instanced curled fibres (6 tube variants) are partly submerged and settle into the mat.
- **Pressing:**
  - The sheet is thin and flexible (24 mm → 13 mm in scene units). After the nip it lifts off the felt and flutters slightly.
  - The felt has real thickness, darker edges and a wetness tint after the nip, so it reads as a different material from the paper.
  - Water: a small bead sits in the ingoing nip, a few drops fall back onto the sheet, and drips fall from the felt into the tray. Nothing sprays out of solid metal.
- **Camera:** a wide establishing shot, then a medium forming view, a close fibre view, a track to the press, a medium press view, a close-up of the nip, and finally the sheet exiting. It is one continuous spline with no cuts, shakes or arbitrary zooms.
- **Text:**
  - The backing panels are lighter (64 % with a blur), and the safe margins are 5 %.
  - Sizes: title 80 px, captions 74 px (one line each, using the four short phrases from REVISION_01), labels 70 px.
  - The callouts are anchored to world points, and each one's lifetime is set from its projected track (`npm run anchors`).
- **Audio:** prepared but not supplied. `src/audio/cues.ts` holds the cue sheet, and the composition takes optional `voSrc`/`musicSrc`/`sfxSrc` props with music ducking. The sample is silent.

## V2 commands
```
npm run render:v2      # Remotion -> out/v2_raw.mp4 (~15 min, software GL, 4 tabs; --timeout=300000 needed for texture gen)
npm run finalize:v2    # ffmpeg -> out/V2_REVIEW_SILENT_sample_05-06_forming_pressing.mp4 (yuv420p, BT.709, tv range)
npm run verify:v2      # tools/verify.sh: spec checks, blank/flat-frame scan, 0/3/7/8/10/14 s samples, 375/390 px crops, V1|V2 comparisons, contact sheet
```
