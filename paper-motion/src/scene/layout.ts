// Machine layout in scene units (~1 unit = 1 m, illustrative not engineering-accurate).
// The paper web travels along +X at constant surface speed V. All rotating parts are
// driven from the same V so surface velocities match (omega = V / r).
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
export const FELT_T = 0.045; // felt thickness (under the sheet in the press)
export const SHEET_IN = 0.05; // wet sheet thickness entering press
export const SHEET_OUT = 0.024; // compacted thickness after nip
export const WEB_END_X = 17;

// Slurry/sheet top height above the wire / felt as a function of x (before press geometry).
export const slurryHeight = (x: number) => {
  // thick, watery near the headbox, draining toward the dry line, then a wet mat
  const t = Math.min(1, Math.max(0, (x - BREAST_X) / 6.0));
  const drain = 0.15 * Math.pow(1 - t, 1.6) + SHEET_IN;
  return drain;
};

export const upperPressCenterY = SHEET_OUT + PRESS_R;
export const lowerPressCenterY = -FELT_T - PRESS_R;

// Sheet top including compression by the upper press roll.
export const webTop = (x: number) => {
  let h = slurryHeight(x);
  const dx = x - PRESS_X;
  if (Math.abs(dx) < PRESS_R) {
    const rollBottom = upperPressCenterY - Math.sqrt(PRESS_R * PRESS_R - dx * dx);
    h = Math.min(h, rollBottom);
  }
  if (x > PRESS_X) h = Math.min(h, SHEET_OUT);
  return h;
};

// Wetness 1 = slurry, 0 = pressed sheet. Drives colour/opacity.
export const wetness = (x: number) => {
  if (x < PRESS_X - 0.3) {
    const t = Math.min(1, Math.max(0, (x - BREAST_X) / 7.5));
    return 1 - 0.6 * t; // 1 -> 0.4 (wet mat)
  }
  const t = Math.min(1, Math.max(0, (x - (PRESS_X - 0.3)) / 0.6));
  return 0.4 - 0.32 * t;
};
