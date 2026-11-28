import React from 'react';
import {
  HEART_OUTER,
  LA_CAVITY,
  LV_CAVITY,
  RA_CAVITY,
  RV_CAVITY,
  SEPTUM,
  VALVES,
  VESSELS,
  type VesselDef,
} from '../engine/anatomy';
import {warpAll, type Activation} from '../engine/ChamberContraction';
import type {CardiacState} from '../engine/CardiacCycleController';
import {closedPath, openPath} from '../engine/geometry';
import {C, mixHex} from '../theme';
import {AnimatedValve} from './AnimatedValve';
import {useLook, type Look} from '../look';

export type ChamberId = 'ra' | 'rv' | 'la' | 'lv';
export type Highlights = Partial<Record<ChamberId | 'septum' | 'wall', number>>;

export type HeartSlots = {
  /** drawn with the posterior vessels (descending aorta, IVC, RPA, right pulmonary veins) */
  behind?: React.ReactNode;
  /** drawn with LA / LV / RA cavities and the ascending aorta */
  chambers?: React.ReactNode;
  /** drawn with the RV + outflow tract (anterior) */
  rv?: React.ReactNode;
  /** drawn with anterior vessels (SVC, pulmonary trunk, LPA, left pulmonary veins) */
  front?: React.ReactNode;
  /** over everything inside the heart group (conduction overlay etc.) */
  overlay?: React.ReactNode;
};

const cavityFill = (L: Look, oxy: 'poor' | 'rich', tint: number, hl: number) =>
  mixHex(mixHex(L.cavity.base, oxy === 'poor' ? L.cavity.poorTint : L.cavity.richTint, L.cavity.tint * tint), L.cavity.hlMix, 0.35 * hl);

export const Vessel: React.FC<{v: VesselDef; reveal?: number; tint?: number; opacity?: number}> = ({
  v,
  reveal = 1,
  tint = 1,
  opacity = 1,
}) => {
  const d = openPath(v.c);
  const len = 4000;
  const dash = reveal < 1 ? {strokeDasharray: len, strokeDashoffset: len * (1 - reveal)} : {};
  const L = useLook();
  const wallCol = v.oxy === 'rich' ? L.vessel.richWall : L.vessel.poorWall;
  const wallColDeep = v.oxy === 'rich' ? L.vessel.richDeep : L.vessel.poorDeep;
  return (
    <g fill="none" strokeLinecap="butt" opacity={opacity}>
      <path d={d} stroke={wallColDeep} strokeWidth={v.hw * 2 + 16} {...dash} />
      <path d={d} stroke={wallCol} strokeWidth={v.hw * 2 + 10} {...dash} />
      <path d={d} stroke={L.vessel.rim} strokeWidth={v.hw * 2 + 10} opacity={L.vessel.rimOpacity} {...dash} />
      <path d={d} stroke={cavityFill(L, v.oxy, tint, 0)} strokeWidth={v.hw * 2} {...dash} />
      <path d={d} stroke="#fff" strokeWidth={v.hw * 0.5} opacity={L.vessel.sheen} {...dash} />
    </g>
  );
};

/** Split the aorta into a posterior (descending) piece and an anterior (root + arch) piece. */
export const AORTA_ARCH: VesselDef = {...VESSELS.aorta, id: 'aortaArch', c: VESSELS.aorta.c.slice(0, 8)};
export const AORTA_DESC: VesselDef = {...VESSELS.aorta, id: 'aortaDesc', c: VESSELS.aorta.c.slice(6)};

export const HeartAnatomy: React.FC<{
  state: CardiacState;
  act: Activation;
  highlight?: Highlights;
  rvGhost?: number;
  tint?: number;
  vesselReveal?: number;
  slots?: HeartSlots;
  valveHighlight?: Partial<Record<keyof typeof VALVES, number>>;
}> = ({state, act, highlight = {}, rvGhost = 0, tint = 1, vesselReveal = 1, slots = {}, valveHighlight = {}}) => {
  const L = useLook();
  const v2 = L.id === 'v2';
  const outer = closedPath(warpAll(HEART_OUTER, act));
  const ra = closedPath(warpAll(RA_CAVITY, act));
  const rv = closedPath(warpAll(RV_CAVITY, act));
  const la = closedPath(warpAll(LA_CAVITY, act));
  const lv = closedPath(warpAll(LV_CAVITY, act));
  const septum = closedPath(warpAll(SEPTUM, act));
  const h = (k: ChamberId | 'septum' | 'wall') => highlight[k] ?? 0;
  const glow = (k: ChamberId, d: string) =>
    h(k) > 0 ? <path d={d} fill="none" stroke={L.highlight} strokeWidth={v2 ? 5 : 3} opacity={0.75 * h(k)} filter={v2 ? undefined : 'url(#softGlow)'} /> : null;
  const edge = (d: string) => (L.cavity.edgeOpacity > 0 ? <path d={d} fill="none" stroke={L.cavity.edge} strokeWidth={3} opacity={L.cavity.edgeOpacity} /> : null);

  return (
    <g>
      <defs>
        <radialGradient id="myoGrad" cx="0.42" cy="0.38" r="0.75">
          <stop offset="0" stopColor={L.myo.hi} />
          <stop offset="0.55" stopColor={L.myo.mid} />
          <stop offset="1" stopColor={L.myo.lo} />
        </radialGradient>
        <linearGradient id="rimGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={L.rim.color} stopOpacity={L.rim.strong} />
          <stop offset="0.45" stopColor={L.rim.color} stopOpacity="0.08" />
          <stop offset="0.8" stopColor={L.rim.color} stopOpacity="0.0" />
          <stop offset="1" stopColor={L.rim.color} stopOpacity={L.rim.soft} />
        </linearGradient>
        <radialGradient id="cavShade" cx="0.5" cy="0.45" r="0.62">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={L.cavity.shade} />
        </radialGradient>
        {v2 && (
          <>
            <radialGradient id="keyLight" cx="0.3" cy="0.22" r="0.7">
              <stop offset="0" stopColor="#FFE3D6" stopOpacity="0.55" />
              <stop offset="0.5" stopColor="#FFE3D6" stopOpacity="0.08" />
              <stop offset="1" stopColor="#FFE3D6" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="terminator" x1="0.2" y1="0.1" x2="0.9" y2="1">
              <stop offset="0.55" stopColor="#3A0A14" stopOpacity="0" />
              <stop offset="1" stopColor="#3A0A14" stopOpacity="0.45" />
            </linearGradient>
            <filter id="heartShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="28" />
            </filter>
          </>
        )}
        <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <pattern id="fibres" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)">
          <path d="M0,9 L18,9" stroke="#000" strokeWidth="1.2" opacity="0.13" />
        </pattern>
      </defs>

      {/* ── posterior vessels ── */}
      <g id="vessels-posterior">
        <Vessel v={AORTA_DESC} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.rpa} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.rpvSup} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.rpvInf} reveal={vesselReveal} tint={tint} />
        {slots.behind}
      </g>

      {/* ── heart wall (myocardium) ── */}
      <g id="heart-wall">
        {v2 && <path d={outer} fill="#4A1A2A" opacity={0.28 * L.shadow} filter="url(#heartShadow)" transform="translate(26,40)" />}
        <path d={outer} fill="url(#myoGrad)" />
        <path d={outer} fill="url(#fibres)" opacity={L.myo.fibre} />
        {v2 && <path d={outer} fill="url(#keyLight)" />}
        {v2 && <path d={outer} fill="url(#terminator)" />}
        <path d={outer} fill="none" stroke="url(#rimGrad)" strokeWidth={5} />
        {h('wall') > 0 && <path d={outer} fill="none" stroke={L.highlight} strokeWidth={4} opacity={0.6 * h('wall')} />}
      </g>

      {/* ── ascending aorta, IVC orifice and posterior-left chambers ── */}
      <g id="chambers-back">
        <Vessel v={VESSELS.ivc} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.svc} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.lpvSup} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.lpvInf} reveal={vesselReveal} tint={tint} />
        <Vessel v={AORTA_ARCH} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.brachio} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.lcca} reveal={vesselReveal} tint={tint} />
        <Vessel v={VESSELS.lsub} reveal={vesselReveal} tint={tint} />
        <g id="left-atrium">
          <path d={la} fill={cavityFill(L, 'rich', tint, h('la'))} />
          <path d={la} fill="url(#cavShade)" />
          {edge(la)}
          {glow('la', la)}
        </g>
        <g id="left-ventricle">
          <path d={lv} fill={cavityFill(L, 'rich', tint, h('lv'))} />
          <path d={lv} fill="url(#cavShade)" />
          {edge(lv)}
          {glow('lv', lv)}
        </g>
        <g id="right-atrium">
          <path d={ra} fill={cavityFill(L, 'poor', tint, h('ra'))} />
          <path d={ra} fill="url(#cavShade)" />
          {edge(ra)}
          {glow('ra', ra)}
        </g>
        {slots.chambers}
      </g>

      {/* ── septum (separately highlightable) ── */}
      <g id="septum">
        <path d={septum} fill={mixHex(L.septum.base, L.septum.hl, 0.25 + 0.5 * h('septum'))} opacity={0.9} />
        <path d={septum} fill="url(#fibres)" opacity={L.myo.fibre} />
      </g>

      {/* ── right ventricle + outflow tract (anterior) ── */}
      <g id="right-ventricle" opacity={1 - 0.62 * rvGhost}>
        <Vessel v={VESSELS.pulmonaryTrunk} reveal={vesselReveal} tint={tint} />
        <path d={rv} fill={cavityFill(L, 'poor', tint, h('rv'))} />
        <path d={rv} fill="url(#cavShade)" />
        {edge(rv)}
        {glow('rv', rv)}
        {slots.rv}
      </g>

      {/* ── anterior vessels ── */}
      <g id="vessels-anterior">
        <Vessel v={VESSELS.lpa} reveal={vesselReveal} tint={tint} />
        {slots.front}
      </g>

      {/* ── four valves ── */}
      <g id="valves">
        {(Object.keys(VALVES) as (keyof typeof VALVES)[]).map((k) => (
          <AnimatedValve key={k} def={VALVES[k]} open={state.valves[k]} act={act} highlight={valveHighlight[k] ?? 0} />
        ))}
      </g>
      {slots.overlay}
    </g>
  );
};
