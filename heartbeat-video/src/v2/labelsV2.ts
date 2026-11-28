/**
 * V2 progressive labels for every scene (screen slots chosen per scene composition).
 * Never more than two labels animate in at once; S02 holds the four chamber labels together.
 */
import type {CardiacState} from '../engine/CardiacCycleController';
import type {P} from '../engine/geometry';
import type {LabelV2Spec} from './typeV2';

const LA: P = {x: 96, y: 600};
const LB: P = {x: 96, y: 770};
const C_L1: P = {x: 96, y: 500};
const C_L2: P = {x: 96, y: 720};
const C_R1: P = {x: 1420, y: 500};
const C_R2: P = {x: 1420, y: 720};
const E_LEFT: P = {x: 96, y: 760};
const E_R1: P = {x: 1376, y: 300};
const E_R2: P = {x: 1376, y: 470};
const DARK_INK = '#F2F6FA';

const pill = (o: number) => ({text: o > 0.5 ? 'Open' : 'Closed', on: o > 0.5});

export const labelsV2 = (st: CardiacState): LabelV2Spec[] => [
  // S02 — four chambers
  {id: 'ra2', text: 'Right atrium', note: 'from the body', anchors: [{x: 285, y: 432}], slot: C_L1, in: 240, out: 419},
  {id: 'la2', text: 'Left atrium', note: 'from the lungs', anchors: [{x: 716, y: 396}], slot: C_R1, side: 'right', in: 246, out: 419},
  {id: 'rv2', text: 'Right ventricle', note: 'pumps to the lungs', anchors: [{x: 400, y: 720}], slot: C_L2, in: 300, out: 419},
  {id: 'lv2', text: 'Left ventricle', note: 'pumps to the body', anchors: [{x: 720, y: 690}], slot: C_R2, side: 'right', in: 306, out: 419},

  // S03 — right heart
  {id: 'vc', text: 'Venae cavae', note: 'return blood from the body', anchors: [{x: 262, y: 250}, {x: 170, y: 660}], slot: LA, in: 428, out: 498},
  {id: 'opb', text: 'Oxygen-poor blood', note: 'blue is a teaching colour', color: '#1C5FAE', anchors: [{x: 268, y: 260}], slot: LB, in: 446, out: 506},
  {id: 'ra', text: 'Right atrium', anchors: [{x: 292, y: 440}], slot: LA, in: 496, out: 572},
  {id: 'tv', text: 'Tricuspid valve', pill: pill(st.valves.tricuspid), anchors: [{x: 323, y: 580}], slot: LB, in: 512, out: 719},
  {id: 'rv', text: 'Right ventricle', anchors: [{x: 410, y: 700}], slot: LA, in: 572, out: 662},
  {id: 'pv', text: 'Pulmonary valve', pill: pill(st.valves.pulmonary), anchors: [{x: 545, y: 300}], slot: LA, in: 664, out: 719},

  // S04 — lungs (wide view, heart centred)
  {id: 'lungs', text: 'Lungs', anchors: [{x: -250, y: 640}], slot: {x: 96, y: 640}, in: 752, out: 808},
  {id: 'pa', text: 'Pulmonary\narteries', color: '#1C5FAE', anchors: [{x: 850, y: 178}], slot: {x: 1500, y: 560}, side: 'right', in: 744, out: 808},
  {id: 'pvn', text: 'Pulmonary veins', note: 'oxygen-rich blood to the heart', color: '#B0213A', anchors: [{x: 950, y: 445}], slot: LA, in: 934, out: 990},

  // S05 — left heart
  {id: 'orb', text: 'Oxygen-rich blood', note: 'red is a teaching colour', color: '#B0213A', anchors: [{x: 960, y: 445}], slot: LB, in: 972, out: 1040},
  {id: 'la', text: 'Left atrium', anchors: [{x: 716, y: 396}], slot: LA, in: 994, out: 1066},
  {id: 'mv', text: 'Mitral valve', pill: pill(st.valves.mitral), anchors: [{x: 708, y: 491}], slot: LB, in: 1044, out: 1162},
  {id: 'lv', text: 'Left ventricle', note: 'thick wall contracts inward', anchors: [{x: 760, y: 680}], slot: LA, in: 1070, out: 1176},
  {id: 'av', text: 'Aortic valve', pill: pill(st.valves.aortic), anchors: [{x: 470, y: 422}], slot: LB, in: 1162, out: 1259},
  {id: 'ao', text: 'Aorta', note: 'carries blood to the body', anchors: [{x: 600, y: 36}], slot: LA, in: 1184, out: 1259},

  // S06 — conduction (dark scene)
  {id: 'sa', text: 'SA node', note: 'the natural pacemaker', ink: DARK_INK, anchors: [{x: 262, y: 322}], slot: E_LEFT, in: 1266, out: 1372},
  {id: 'aw', text: 'Signal spreads\nacross the atria', ink: DARK_INK, anchors: [{x: 716, y: 380}], slot: E_R1, side: 'right', in: 1322, out: 1394},
  {id: 'avn', text: 'AV node', note: 'brief delay', ink: DARK_INK, anchors: [{x: 386, y: 548}], slot: E_LEFT, in: 1376, out: 1462},
  {id: 'his', text: 'Bundle of His', ink: DARK_INK, anchors: [{x: 480, y: 566}], slot: E_R1, side: 'right', in: 1404, out: 1466},
  {id: 'bb', text: 'Bundle branches', ink: DARK_INK, anchors: [{x: 600, y: 720}], slot: E_R2, side: 'right', in: 1420, out: 1484},
  {id: 'pk', text: 'Purkinje fibres', ink: DARK_INK, anchors: [{x: 800, y: 760}], slot: E_R1, side: 'right', in: 1468, out: 1520},
  {id: 'vcon', text: 'Ventricles\ncontract together', note: 'just after the signal', ink: DARK_INK, anchors: [{x: 700, y: 700}], slot: {x: 96, y: 700}, in: 1484, out: 1562},
  {id: 'fill', text: 'Relaxation\nand filling', ink: DARK_INK, anchors: [{x: 420, y: 700}], slot: E_R1, side: 'right', in: 1562, out: 1619},
];
