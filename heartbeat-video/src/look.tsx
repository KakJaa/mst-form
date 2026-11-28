/**
 * Look — the visual skin of the anatomical components.
 * The animation engine (geometry, cardiac model, deformation, particles) is shared;
 * only colours/lighting change. V1_LOOK reproduces the original film exactly.
 */
import React, {createContext, useContext} from 'react';

export type Look = {
  id: 'v1' | 'v2';
  myo: {hi: string; mid: string; lo: string; fibre: number};
  rim: {color: string; strong: number; soft: number};
  /** drop shadow below the heart (light backgrounds) */
  shadow: number;
  cavity: {base: string; poorTint: string; richTint: string; tint: number; hlMix: string; shade: number; edge: string; edgeOpacity: number};
  septum: {base: string; hl: string};
  vessel: {poorWall: string; poorDeep: string; richWall: string; richDeep: string; rim: string; rimOpacity: number; sheen: number};
  valve: {leaflet: string; leafletHl: string; outline: string; outlineOpacity: number; chordae: string; chordaeOpacity: number; papillary: string; annulus: string};
  particle: {poor: string; rich: string; outlinePoor: string; outlineRich: string; outlineWidth: number; trail: number; highlight: number};
  highlight: string;
  /** colour used to dim inactive anatomy (spotlight) */
  dim: string;
  ext: {
    g: [string, string, string, string];
    spec: string;
    vesselEdge: string;
    richMid: string;
    richHi: string;
    poorMid: string;
    poorHi: string;
    fat: string;
    fatOpacity: number;
    coronary: string;
    coronaryBranch: string;
    coronaryHi: string;
    vein: string;
    aurR: string;
    aurL: string;
    aurEdge: string;
    reveal: string;
  };
  lung: {hi: string; mid: string; lo: string; tex: string; texOpacity: number; rim: string; rimOpacity: number; airway: string; airwayOpacity: number; fissure: string; tree: number};
  body: {a: string; b: string; c: string; rim: string; rimOpacity: number; fillOpacity: number};
  systemic: {richOuter: string; poorOuter: string; outerOpacity: number; fillOpacity: number; rich: string; poor: string};
};

export const V1_LOOK: Look = {
  id: 'v1',
  myo: {hi: '#8b3b48', mid: '#5A2A33', lo: '#2a1018', fibre: 1},
  rim: {color: '#9FC4DD', strong: 0.85, soft: 0.5},
  shadow: 0,
  cavity: {base: '#12080c', poorTint: '#378BD8', richTint: '#C43C4E', tint: 0.14, hlMix: '#3b2a35', shade: 0.55, edge: '#000', edgeOpacity: 0},
  septum: {base: '#5A2A33', hl: '#a45a66'},
  vessel: {poorWall: '#3a4a68', poorDeep: '#1f2a40', richWall: '#6a2c36', richDeep: '#3d141c', rim: '#9FC4DD', rimOpacity: 0.08, sheen: 0.025},
  valve: {leaflet: '#E6D6C8', leafletHl: '#E8F3FA', outline: '#2a1218', outlineOpacity: 0.6, chordae: '#E6D6C8', chordaeOpacity: 0.42, papillary: '#8A4450', annulus: '#C9A46A'},
  particle: {poor: '#378BD8', rich: '#C43C4E', outlinePoor: '#000', outlineRich: '#000', outlineWidth: 0, trail: 0.28, highlight: 0.28},
  highlight: '#E8F3FA',
  dim: '#081525',
  ext: {
    g: ['#b55563', '#82343f', '#4a1a24', '#1e0a10'],
    spec: '#ffd9de',
    vesselEdge: '#12070b',
    richMid: '#7d2f3c',
    richHi: '#a24a58',
    poorMid: '#4b5576',
    poorHi: '#6f7da0',
    fat: '#C9A46A',
    fatOpacity: 0.32,
    coronary: '#b03a4a',
    coronaryBranch: '#a3384a',
    coronaryHi: '#ffb3bd',
    vein: '#4c5a7c',
    aurR: '#8a3946',
    aurL: '#7a313e',
    aurEdge: '#2a0f17',
    reveal: '#081525',
  },
  lung: {hi: '#5d6f84', mid: '#34465a', lo: '#1a2a3b', tex: '#9fc4dd', texOpacity: 0.14, rim: '#9FC4DD', rimOpacity: 0.35, airway: '#8ea6ba', airwayOpacity: 0.35, fissure: '#0d1a28', tree: 1},
  body: {a: '#1d3a52', b: '#10263a', c: '#0c1d2d', rim: '#9FC4DD', rimOpacity: 0.35, fillOpacity: 0.9},
  systemic: {richOuter: '#5c1f2b', poorOuter: '#1e3a5e', outerOpacity: 0.9, fillOpacity: 0.55, rich: '#C43C4E', poor: '#378BD8'},
};

/** V2 — premium editorial: vivid layered myocardium, pale cut surfaces, ink outlines. */
export const V2_LOOK: Look = {
  id: 'v2',
  myo: {hi: '#F07A63', mid: '#D2433F', lo: '#7E1C2A', fibre: 0.55},
  rim: {color: '#FFF4EC', strong: 0.95, soft: 0.55},
  shadow: 1,
  cavity: {base: '#F6F1EE', poorTint: '#D6E4F2', richTint: '#F3C9C6', tint: 1, hlMix: '#FFFFFF', shade: 0.16, edge: '#8E2230', edgeOpacity: 0.55},
  septum: {base: '#C93C3C', hl: '#E5675A'},
  vessel: {poorWall: '#6F8FC6', poorDeep: '#3D5A8C', richWall: '#D9534F', richDeep: '#8A2030', rim: '#FFFFFF', rimOpacity: 0.28, sheen: 0.18},
  valve: {leaflet: '#FFF8EE', leafletHl: '#FFFFFF', outline: '#5B1E2A', outlineOpacity: 0.95, chordae: '#7A3440', chordaeOpacity: 0.7, papillary: '#C9474A', annulus: '#E9B85D'},
  particle: {poor: '#2F7FD6', rich: '#D23246', outlinePoor: '#123C73', outlineRich: '#6B0F1F', outlineWidth: 1.4, trail: 0.35, highlight: 0.5},
  highlight: '#1B2A3A',
  dim: '#E7EEF5',
  ext: {
    g: ['#F7A08A', '#E35E50', '#B3303C', '#6E1726'],
    spec: '#FFF1EA',
    vesselEdge: '#5B1E2A',
    richMid: '#D9534F',
    richHi: '#F28C7E',
    poorMid: '#6F8FC6',
    poorHi: '#A9C1E6',
    fat: '#F2CF8A',
    fatOpacity: 0.55,
    coronary: '#B5263A',
    coronaryBranch: '#C23A48',
    coronaryHi: '#FFD3D8',
    vein: '#4E6FA8',
    aurR: '#E86A5C',
    aurL: '#D9564C',
    aurEdge: '#7E1C2A',
    reveal: '#F7F1E8',
  },
  lung: {hi: '#FBE3E6', mid: '#F2BFC8', lo: '#DE97A6', tex: '#B5657A', texOpacity: 0.18, rim: '#FFFFFF', rimOpacity: 0.8, airway: '#B7C9DD', airwayOpacity: 0.7, fissure: '#B9707F', tree: 1},
  body: {a: '#E9EEF4', b: '#DCE4EE', c: '#CFD9E5', rim: '#9AAFC6', rimOpacity: 0.7, fillOpacity: 1},
  systemic: {richOuter: '#FFFFFF', poorOuter: '#FFFFFF', outerOpacity: 0.95, fillOpacity: 0.95, rich: '#D23246', poor: '#2F7FD6'},
};

/** V2 for the electrical scene: same anatomy, deeper tissue so golden signals read clearly. */
export const V2_DARK_LOOK: Look = {
  ...V2_LOOK,
  myo: {hi: '#C8503F', mid: '#8E2632', lo: '#3E0C18', fibre: 0.5},
  rim: {color: '#F3C98A', strong: 0.9, soft: 0.45},
  shadow: 0,
  cavity: {base: '#1A2438', poorTint: '#1F3F6E', richTint: '#5E1A2A', tint: 0.55, hlMix: '#3B4E6E', shade: 0.4, edge: '#E07A6A', edgeOpacity: 0.35},
  septum: {base: '#8E2632', hl: '#B8433F'},
  vessel: {poorWall: '#3F5F96', poorDeep: '#1D3157', richWall: '#A23140', richDeep: '#4A0F1C', rim: '#F3C98A', rimOpacity: 0.12, sheen: 0.06},
  valve: {leaflet: '#F4E6D6', leafletHl: '#FFFFFF', outline: '#2A0E14', outlineOpacity: 0.8, chordae: '#E8CFC0', chordaeOpacity: 0.5, papillary: '#A8414A', annulus: '#E9B85D'},
  particle: {poor: '#4C96E6', rich: '#E0485C', outlinePoor: '#0B2140', outlineRich: '#3A0712', outlineWidth: 1.2, trail: 0.3, highlight: 0.4},
  highlight: '#F3E2C4',
  dim: '#0A1628',
};

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const mixH = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) + ((((pb >> s) & 255) - ((pa >> s) & 255)) * t));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};
/** Interpolate two looks (colours and numbers) for continuous scene-to-scene transitions. */
export const mixLook = (a: Look, b: Look, t: number): Look => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const mix = (x: unknown, y: unknown): unknown => {
    if (isHex(x) && isHex(y)) return mixH(x, y, t);
    if (typeof x === 'number' && typeof y === 'number') return x + (y - x) * t;
    if (Array.isArray(x) && Array.isArray(y)) return x.map((v, i) => mix(v, y[i]));
    if (x && y && typeof x === 'object' && typeof y === 'object') {
      const o: Record<string, unknown> = {};
      for (const k of Object.keys(x as object)) o[k] = mix((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k]);
      return o;
    }
    return t < 0.5 ? x : y;
  };
  return mix(a, b) as Look;
};

const Ctx = createContext<Look>(V1_LOOK);
export const LookProvider: React.FC<{look: Look; children: React.ReactNode}> = ({look, children}) => <Ctx.Provider value={look}>{children}</Ctx.Provider>;
export const useLook = () => useContext(Ctx);
