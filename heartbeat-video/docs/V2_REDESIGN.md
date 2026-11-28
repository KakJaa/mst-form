# V2 visual redesign

V2 is a new skin, new framing and new type over the **same animation engine** as V1. It reuses the
cardiac model, deformation field, valve-gated particle simulation, camera path, timings, narration
slots and audio unchanged. V1 is still in the project as the `HeartbeatJourney` composition. Rendering
it gives pixel-identical output to before the redesign: the MD5 of frame 1500 is unchanged, and
frame 600 matches the V1 MP4 up to H.264 compression (PSNR 39.8 dB).

Render: `npx remotion render src/index.ts HeartbeatJourneyV2 out/heartbeat-journey-v2.mp4`

## Scene environments

| Scene | Environment | Look |
|---|---|---|
| 01 Pump | warm ivory | vivid coral exterior, key light upper left, soft shadow |
| 02 Inside | warm ivory | coral myocardium, pale cut surfaces, dark red endocardial edge |
| 03 Right heart | soft cool blue-grey | spotlight on the right heart, left heart recedes |
| 04 Lungs | pale blue → blush, translucent pink lungs | bright microscope view for gas exchange |
| 05 Left heart | warm neutral, crimson accents | spotlight on the left heart, RV outflow ghosted |
| 06 Electrical | dark navy | deeper tissue look so the gold signals stay luminous |
| 07 Final | bright white editorial | pale body, vivid vessel network |

Environments and looks blend over about 1 s at scene boundaries, so there are no hard cuts. Red
and blue are still labelled as teaching colours in Scenes 03 and 05.

## Camera effects that follow the process (`src/v2/layout.ts`)

- **Per-scene composition.** The V1 camera target is re-aimed. The heart is centred in Scenes 02,
  04 and 06, with labels on both sides. It sits right of centre in Scenes 03 and 05, with a text
  column on the left.
- **Push-ins on events.** The camera zooms around the structure doing the work, keeping that point
  fixed on screen:
  - atria, then ventricles (S02)
  - tricuspid opening, atrial contraction, pulmonary valve opening (S03)
  - mitral valve, aortic valve (S05)
  - SA node firing, AV node delay, ventricular contraction (S06)
- **Drift.** A gentle, deterministic sway of about 4 px for a documentary feel.
- **Focus.** A spotlight and a reading scrim push inactive structures back.

## Typography (Manrope, SIL OFL)

| Element | Size |
|---|---|
| Title | 100 px |
| Scene heading | 76 px |
| Labels | 54 px |
| Phase name and subtitles | 50 px |
| Status pills and secondary text | 40 px minimum |

V1's microtext, mono badges and legend are removed. Labels reveal progressively, with at most two
animating in at once. Valve labels carry a live Open/Closed pill driven by the cardiac model.
Leader lines are 3.5 px with a halo.

## Mobile

On a phone, landscape playback is readable in fullscreen. Labels are about 19 px on a
375–390 px-wide phone held sideways. `out/heartbeat-journey-v2-phone.mp4` is a 720p export
(8.2 MB). As agreed, no portrait cut was produced for the full film; a Scene 03 portrait
prototype exists in git history (commit `abe11ac`).
