# The Journey of a Heartbeat

A 60-second educational animation (1920×1080, 30 fps, 1,800 frames) showing how the human heart
pumps blood. Built with React, Remotion and SVG. Every frame is computed from the frame number:
no timers and no unseeded randomness.

## Quick start

```bash
cd heartbeat-video
npm install
npm run audio          # synthesise original heart-sound / music / FX stems + refresh asset manifest
npm test               # automated QC (valves, particles, labels, determinism…) → out/validation.txt
npm run preview        # interactive preview at http://localhost:5173
npm run render         # V1 → out/heartbeat-journey.mp4
npx remotion render src/index.ts HeartbeatJourneyV2 out/heartbeat-journey-v2.mp4   # V2 (current)
```

Other commands:

| Command | Purpose |
|---|---|
| `npm run studio` | Remotion Studio (frame-by-frame inspection) |
| `npm run preview:build` | Static preview build in `preview/dist` (serve with `npx vite preview --config preview/vite.config.ts`; it needs a server that supports HTTP Range requests for audio seeking) |
| `npm run assets:scan` | Check `public/` for supplied artwork / voice-over and update `src/assets/manifest.json` |
| `npx remotion still src/index.ts HeartbeatJourney out/f.png --frame=1500` | Render one frame |
| `npx remotion render src/index.ts HeartbeatJourney out/no-captions.mp4 --props='{"showCaptions":false}'` | Render without burned-in captions |
| `npx tsx scripts/export-cues.ts` | Regenerate `docs/captions.srt` and `docs/audio_cues.csv` |
| `scripts/contact-sheet.sh out/sheet.png 0 300 600` | Half-res contact sheet of chosen frames |

`remotion.config.ts` points Remotion at `/opt/pw-browsers/chromium_headless_shell` (the browser
pre-installed in this environment). Elsewhere, set `REMOTION_BROWSER=/path/to/chrome-headless-shell`
or delete that line and Remotion will download its own browser.

## Architecture

The film is **one continuous world** (heart, lungs and body share anatomically scaled
coordinates) seen through a virtual camera. That lets scene changes be real camera moves.

```
src/
  timeline.ts                      scene table (frames, narration, VO slots)
  Video.tsx                        master composition: world + fixed label layer + HUD + audio
  engine/
    CardiacCycleController.ts      ONE physiological model: phase, contraction, valve openness, flows,
                                   S1/S2 events; educational time-map kept separate from physiology
    ChamberContraction.ts          smooth local deformation field (walls, valves, particles share it)
    anatomy.ts                     frontal cutaway geometry (chambers, septum, valves, vessels, conduction)
    flowRoutes.ts                  BloodFlowPath definitions in circulation order with valve gates
    particles.ts                   deterministic valve-gated particle simulation (memoised)
    geometry.ts                    splines, arc-length polylines, seeded PRNG
  components/
    HeartAnatomy, HeartExterior, AnimatedValve, BloodParticles, PulmonaryCirculation,
    AlveolarExchange, ElectricalConduction, SystemicCirculation, CameraRig, AnatomicalLabel,
    SceneTransition, NarrationTrack, Hud
  scenes/Scene01–07.tsx            per-scene labels / overlays;  director.ts per-frame world settings
preview/                           @remotion/player preview UI (play, pause, replay, scrubber,
                                   scene navigation, fullscreen, mute, captions) — not in the MP4
scripts/                           validate.ts, generate-audio.ts, scan-assets.mjs, export-cues.ts
docs/                              asset inventory, narration script, captions.srt, audio cue sheet,
                                   validation report
```

### How the physiology is driven

`PHI_KEYS` maps video frames to a cumulative cycle coordinate φ. Each scene runs at its own
teaching speed (Scenes 03, 05 and 06 are heavily slowed and say so on screen), but every scene
reads the same canonical cycle:

| Fraction of cycle | Phase | AV valves | Semilunar valves |
|---|---|---|---|
| 0.00–0.48 | Ventricular filling | open | closed |
| 0.48–0.62 | Atrial contraction | open | closed |
| 0.62–0.68 | Isovolumetric contraction | **closed (S1)** | closed |
| 0.68–0.92 | Ventricular ejection | closed | open |
| 0.92–1.00 | Isovolumetric relaxation | closed | **closed (S2)** |

Valves only show the state the model gives them. Particles move forward along their routes and
slow to a stop at their own seeded positions in front of a closed valve, so a chamber fills up
visibly. They can cross a valve plane only while it is open, and each layer is clipped to its
chamber or vessel lumen. The curves are schematic shapes, not a pressure or fluid-dynamics
simulation.
