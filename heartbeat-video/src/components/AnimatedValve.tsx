import React from 'react';
import type {ValveDef} from '../engine/anatomy';
import {warp, type Activation} from '../engine/ChamberContraction';
import {lerp, type P} from '../engine/geometry';
import {C} from '../theme';
import {useLook} from '../look';

/**
 * AnimatedValve — leaflets hinge on the annulus. `open` (0..1) is supplied by the
 * CardiacCycleController (pressure-driven by phase); the valve never decides by itself.
 *  • AV valves: closed leaflets coapt at the centre and billow toward the atrium;
 *    open leaflets swing into the ventricle; chordae tendineae run to papillary muscles.
 *  • Semilunar valves: closed cusps meet centrally and belly toward the ventricle;
 *    open cusps flatten against the arterial wall, pointing downstream.
 */
export const AnimatedValve: React.FC<{
  def: ValveDef;
  open: number;
  act: Activation;
  highlight?: number;
  opacity?: number;
}> = ({def, open, act, highlight = 0, opacity = 1}) => {
  const a = warp(def.a, act);
  const b = warp(def.b, act);
  const n = def.flow;
  const nl = Math.hypot(n.x, n.y);
  const nx = n.x / nl;
  const ny = n.y / nl;
  const m: P = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
  const LK = useLook();
  const isAV = def.kind === 'av';
  const L = def.leaflet;

  const leaflet = (h: P, other: P) => {
    // closed tip: meet at centre (slight overlap), displaced upstream/downstream for coaptation
    const bulge = isAV ? -7 : 5; // AV billows toward atrium; semilunar cusps belly toward ventricle
    const closedTip = {x: m.x + (h.x - other.x) * 0.02 + nx * bulge * 0.4, y: m.y + (h.y - other.y) * 0.02 + ny * bulge * 0.4};
    const inward = {x: (m.x - h.x) * 0.18, y: (m.y - h.y) * 0.18};
    const openTip = {x: h.x + nx * L + inward.x, y: h.y + ny * L + inward.y};
    const tip = {x: lerp(closedTip.x, openTip.x, open), y: lerp(closedTip.y, openTip.y, open)};
    // control point gives the leaflet its belly
    const mid = {x: (h.x + tip.x) / 2, y: (h.y + tip.y) / 2};
    const ctrl = {
      x: mid.x + nx * bulge * (1 - open) * (isAV ? 1.6 : 2.2) - inward.x * open * 0.4,
      y: mid.y + ny * bulge * (1 - open) * (isAV ? 1.6 : 2.2) - inward.y * open * 0.4,
    };
    return {tip, ctrl, d: `M${h.x},${h.y}Q${ctrl.x},${ctrl.y} ${tip.x},${tip.y}`};
  };
  const la = leaflet(a, b);
  const lb = leaflet(b, a);
  const col = highlight > 0 ? LK.valve.leafletHl : LK.valve.leaflet;
  const papA = warp({x: def.a.x + nx * L * 1.9 + (m.x - def.a.x) * 0.45, y: def.a.y + ny * L * 1.9}, act);
  const papB = warp({x: def.b.x + nx * L * 1.9 + (m.x - def.b.x) * 0.45, y: def.b.y + ny * L * 1.9}, act);

  return (
    <g opacity={opacity}>
      {highlight > 0 && (
        <circle cx={m.x} cy={m.y} r={Math.hypot(b.x - a.x, b.y - a.y) * 0.75} fill={C.signal} opacity={0.07 * highlight} />
      )}
      {isAV && (
        <g stroke={LK.valve.chordae} strokeWidth={LK.id === 'v2' ? 1.8 : 1.3} opacity={LK.valve.chordaeOpacity} fill="none">
          <path d={`M${la.tip.x},${la.tip.y}L${papA.x},${papA.y}M${la.ctrl.x},${la.ctrl.y}L${papA.x},${papA.y}`} />
          <path d={`M${lb.tip.x},${lb.tip.y}L${papB.x},${papB.y}M${lb.ctrl.x},${lb.ctrl.y}L${papB.x},${papB.y}`} />
          <ellipse cx={papA.x} cy={papA.y} rx={9} ry={14} fill={LK.valve.papillary} stroke="none" opacity={0.9} />
          <ellipse cx={papB.x} cy={papB.y} rx={9} ry={14} fill={LK.valve.papillary} stroke="none" opacity={0.9} />
        </g>
      )}
      {/* annulus (fibrous ring) */}
      <circle cx={a.x} cy={a.y} r={5} fill={LK.valve.annulus} opacity={0.8} />
      <circle cx={b.x} cy={b.y} r={5} fill={LK.valve.annulus} opacity={0.8} />
      {[la, lb].map((l, i) => (
        <g key={i} fill="none" strokeLinecap="round">
          <path d={l.d} stroke={LK.valve.outline} strokeWidth={isAV ? 8 : 7} opacity={LK.valve.outlineOpacity} />
          <path d={l.d} stroke={col} strokeWidth={isAV ? 5 : 4.5} />
          <path d={l.d} stroke="#fff" strokeWidth={1.2} opacity={0.35} />
        </g>
      ))}
    </g>
  );
};
