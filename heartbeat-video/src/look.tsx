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
};

const Ctx = createContext<Look>(V1_LOOK);
export const LookProvider: React.FC<{look: Look; children: React.ReactNode}> = ({look, children}) => <Ctx.Provider value={look}>{children}</Ctx.Provider>;
export const useLook = () => useContext(Ctx);
