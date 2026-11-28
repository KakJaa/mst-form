# Asset inventory

Status as checked by `npm run assets:scan` (writes `src/assets/manifest.json`). The project folder
contained no artwork or audio when work started (only an unrelated `Index HTML.txt` at repo root).

## Planned artistic assets

| File | Status | What the video uses now |
|---|---|---|
| `public/assets/heart_exterior.png` | **Missing** | `HeartExterior.tsx` — procedural SVG surface (coronary arteries, epicardial fat, auricles, rim light). **Temporary procedural stand-in.** |
| `public/assets/lungs.png` | **Missing** | `PulmonaryCirculation.tsx` — procedural lungs with seeded vascular trees and fissures. **Temporary procedural stand-in.** |
| `public/assets/red_blood_cell.png` | **Missing** | `RBC` glyph in `BloodParticles.tsx` (biconcave disc). **Temporary procedural stand-in.** |
| `public/assets/alveoli.png` | **Missing** | `AlveolarExchange.tsx` — schematic alveolus + capillary. **Temporary procedural stand-in.** |
| `public/assets/body_silhouette.png` | **Missing** | `BodySilhouette` in `SystemicCirculation.tsx`. **Temporary procedural stand-in.** |

The stand-ins are not finished production artwork. They are complete enough to judge timing,
anatomy and flow. The preview page lists the stand-ins in use. The PNG slots are not yet wired
into the scenes. If art arrives, the cleanest route is to layer each PNG under the matching SVG
component, keeping the SVG geometry for animation, masks and particles. Matching the art to the
world coordinates in `src/engine/anatomy.ts` will need a short alignment pass.

## Programmatic SVG components (complete)

Heart chambers (RA, RV incl. outflow tract, LA, LV incl. outflow tract), heart wall, septum,
tricuspid / pulmonary / mitral / aortic valves (`AnimatedValve`), great vessels, conduction system
(`ElectricalConduction`), O₂ / CO₂ glyphs, directional blood particles, anatomical labels.

## Audio

| File | Status | Source |
|---|---|---|
| `public/audio/heart_sounds.wav` | Present | Original, synthesised by `scripts/generate-audio.ts` (S1/S2 timed from the cardiac model) |
| `public/audio/music.wav` | Present | Original ambient pad, synthesised by the same script |
| `public/audio/sfx.wav` | Present | Original electrical cues + whooshes, synthesised |
| `public/audio/vo/s01.wav` … `s07.wav` | **Missing** | Needs a recorded narrator — see `NARRATION_SCRIPT.md` |

## Fonts

Inter and IBM Plex Mono via `@fontsource` (SIL Open Font License), bundled at build time.
