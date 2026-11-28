// Machine layout in scene units (~1 unit = 1 m, illustrative not engineering-accurate).
// The paper web travels along +X at constant surface speed V. All rotating parts are
// driven from the same V so surface velocities match (omega = V / r).
// V2: thin flexible web, separate translucent water layer over a forming fibre mat,
// sheet lifts off the felt after the press (shows it is a separate, thin material).
import {smoothstep, lerp} from '../rng';

export const V = 1.15; // web speed, units per second

export const WEB_Z = 1.35; // half-width of pulp / sheet
export const WIRE_Z = 1.62; // half-width of forming mesh

export const HEADBOX_X = -5.55; // slice lip
export const BREAST_X = -5.0;
export const COUCH_X = 4.0;
export const TABLE_R = 0.3; // breast & couch roll radius
export const WIRE_LEN = COUCH_X - BREAST_X;

export const PRESS_X = 9.0; // nip position
export const PRESS_R = 1.0;
export const FELT_T = 0.06; // felt thickness (under the sheet in the press)
export const MAT_T = 0.03; // wet fibre mat thickness at the couch
export const SHEET_IN = 0.024; // wet sheet thickness entering the nip
export const SHEET_OUT = 0.013; // compacted thickness after the nip
export const WEB_END_X = 18;
export const DRY_LINE_X = 0.9; // where free water disappears from the surface
export const LIFT_X0 = 10.6; // sheet leaves the felt here, rising toward the dryers
export const LIFT_X1 = 17.0;
export const LIFT_H = 0.5;

/** Thickness of the fibre mat / sheet (not including free water). */
export const sheetThickness = (x: number) => {
  if (x < COUCH_X + 0.3) return lerp(0.004, MAT_T, smoothstep(BREAST_X, DRY_LINE_X + 0.6, x));
  if (x < PRESS_X) return lerp(MAT_T, SHEET_IN, smoothstep(COUCH_X + 0.3, PRESS_X - 1.0, x));
  return SHEET_OUT;
};

/** Height of the free-water surface above the wire (slurry), meaningful for x < DRY_LINE_X. */
export const waterHeight = (x: number) => {
  const k = 1 - smoothstep(BREAST_X, DRY_LINE_X, x);
  return sheetThickness(x) + 0.12 * Math.pow(k, 1.25);
};
// Back-compat name used by the jet / fibres: top of the slurry.
export const slurryHeight = waterHeight;

/** Bottom of the web: wire/felt top (y=0) then lifting away after the press. */
export const webBase = (x: number) => LIFT_H * smoothstep(LIFT_X0, LIFT_X1, x);

export const upperPressCenterY = SHEET_OUT + PRESS_R;
export const lowerPressCenterY = -FELT_T - PRESS_R;

/** Sheet top including compression by the upper press roll. */
export const webTop = (x: number) => {
  let h = webBase(x) + sheetThickness(x);
  const dx = x - PRESS_X;
  if (x < PRESS_X && dx > -PRESS_R) {
    const rollBottom = upperPressCenterY - Math.sqrt(PRESS_R * PRESS_R - dx * dx);
    h = Math.min(h, rollBottom);
  }
  return h;
};

/** Wetness 1 = slurry, 0 = pressed sheet. Drives colour, sheen and opacity. */
export const wetness = (x: number) => {
  if (x < PRESS_X - 0.25) return 1 - 0.62 * smoothstep(BREAST_X, PRESS_X - 1.5, x);
  return 0.38 - 0.3 * smoothstep(PRESS_X - 0.25, PRESS_X + 0.35, x);
};
