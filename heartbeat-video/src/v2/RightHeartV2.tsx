/**
 * V2 — Scene 03 (Right-heart circulation) redesign, landscape and portrait.
 * Same engine as V1: cardiac model, deformation field, valve-gated particle simulation,
 * camera path and timings. Only skin, framing, typography and emphasis change.
 */
import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {BloodParticles, oxyColorLook} from '../components/BloodParticles';
import {HeartAnatomy, type HeartSlots} from '../components/HeartAnatomy';
import {NarrationTrack} from '../components/NarrationTrack';
import {cardiacState} from '../engine/CardiacCycleController';
import {activationFrom} from '../engine/ChamberContraction';
import {getRoute, type Layer} from '../engine/flowRoutes';
import {ramp, type P} from '../engine/geometry';
import {simulate} from '../engine/particles';
import {LookProvider, V2_LOOK} from '../look';
import {director, SIMS} from '../scenes/director';
import {cameraV2, captionCues, LANDSCAPE, PORTRAIT, projectV, rigTransform, type Viewport} from './layout';
import {LabelV2, labelV2Progress, T2, type LabelV2Spec} from './typeV2';

export const S03_RANGE = {from: 420, to: 719};

/** scene environment: soft cool clinical light */
const ENV = {top: '#F5F8FB', bottom: '#D9E4EF', pool: '#FFFFFF'};

const isOpen = (o: number) => o > 0.5;

/** Progressive labels — never more than two on screen at once. */
export const s03LabelsV2 = (vp: Viewport, st: ReturnType<typeof cardiacState>): LabelV2Spec[] => {
  const L = vp.kind === 'landscape';
  const slotA: P = L ? {x: 96, y: 600} : {x: 72, y: 1392};
  const slotB: P = L ? {x: 96, y: 770} : {x: 72, y: 1540};
  return [
    {id: 'vc', text: 'Venae cavae', note: 'return blood from the body', anchors: [{x: 262, y: 250}, {x: 170, y: 660}], slot: slotA, in: 428, out: 498},
    {id: 'opb', text: 'Oxygen-poor blood', note: 'blue is a teaching colour', color: '#1C5FAE', anchors: [{x: 268, y: 260}], slot: slotB, in: 446, out: 506},
    {id: 'ra', text: 'Right atrium', anchors: [{x: 292, y: 440}], slot: slotA, in: 496, out: 572},
    {
      id: 'tv',
      text: 'Tricuspid valve',
      pill: {text: isOpen(st.valves.tricuspid) ? 'Open' : 'Closed', on: isOpen(st.valves.tricuspid)},
      anchors: [{x: 323, y: 580}],
      slot: slotB,
      in: 512,
      out: 719,
    },
    {id: 'rv', text: 'Right ventricle', anchors: [{x: 410, y: 700}], slot: slotA, in: 572, out: 662},
    {
      id: 'pv',
      text: 'Pulmonary valve',
      pill: {text: isOpen(st.valves.pulmonary) ? 'Open' : 'Closed', on: isOpen(st.valves.pulmonary)},
      anchors: [{x: 545, y: 300}],
      slot: slotA,
      in: 664,
      out: 719,
    },
  ];
};

const PhaseDot: React.FC<{active: boolean}> = ({active}) => (
  <span style={{width: 18, height: 18, borderRadius: 9, display: 'inline-block', background: active ? T2.rich : T2.poor}} />
);

export const RightHeartV2: React.FC<{vp?: Viewport; offset?: number; showCaptions?: boolean}> = ({vp = LANDSCAPE, offset = S03_RANGE.from, showCaptions = true}) => {
  const frame = useCurrentFrame() + offset;
  const st = cardiacState(frame);
  const w = director(frame);
  const act = activationFrom(st, w.gain);
  const cam = cameraV2(frame, vp);
  const land = vp.kind === 'landscape';

  const sim = SIMS.right;
  const data = frame >= sim.from && frame <= sim.to ? simulate(sim)[frame - sim.from] : null;
  const pOpacity = ramp(frame, 420, 436);
  const slot = (layer: Layer) =>
    data ? (
      <BloodParticles
        id="v2r"
        data={data}
        layer={layer}
        act={act}
        opacity={pOpacity}
        color={(p) => oxyColorLook(getRoute(sim.routes[p.route]).oxy, 'v2')}
      />
    ) : null;
  const slots: HeartSlots = {behind: slot('behind'), chambers: slot('chambers'), rv: slot('rv'), front: slot('front')};

  // spotlight on the right heart; left heart and arch recede
  const focus = projectV({x: 360, y: 560}, cam, vp);
  const spotR = (land ? 620 : 560) * (cam.zoom / 1.3);
  const labels = s03LabelsV2(vp, st);
  const cues = captionCues(land ? 52 : 30);
  const cue = cues.find((c) => frame >= c.from - 4 && frame <= c.to + 4);
  const cueA = cue ? ramp(frame, cue.from - 4, cue.from + 4) * (1 - ramp(frame, cue.to - 2, cue.to + 4)) : 0;
  const headIn = ramp(frame, 420, 440);

  return (
    <AbsoluteFill style={{background: `linear-gradient(165deg, ${ENV.top} 0%, ${ENV.bottom} 100%)`, fontFamily: T2.font}}>
      <svg width={vp.w} height={vp.h} style={{position: 'absolute', inset: 0}}>
        <defs>
          <radialGradient id="pool" cx={focus.x} cy={focus.y} r={spotR * 1.4} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={ENV.pool} stopOpacity="0.9" />
            <stop offset="1" stopColor={ENV.pool} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="spot" cx={focus.x} cy={focus.y} r={spotR} gradientUnits="userSpaceOnUse">
            <stop offset="0.62" stopColor={ENV.bottom} stopOpacity="0" />
            <stop offset="1" stopColor={ENV.bottom} stopOpacity="0.62" />
          </radialGradient>
        </defs>
        <rect width={vp.w} height={vp.h} fill="url(#pool)" />
        <LookProvider look={V2_LOOK}>
          <g transform={rigTransform(cam, vp)}>
            <HeartAnatomy state={st} act={act} highlight={w.highlight} valveHighlight={{}} rvGhost={0} slots={slots} />
          </g>
        </LookProvider>
        <rect width={vp.w} height={vp.h} fill="url(#spot)" />
        {!land && (
          <>
            <linearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={ENV.top} stopOpacity="1" />
              <stop offset="0.62" stopColor={ENV.top} stopOpacity="0.92" />
              <stop offset="1" stopColor={ENV.top} stopOpacity="0" />
            </linearGradient>
            <rect width={vp.w} height={400} fill="url(#topFade)" />
            <linearGradient id="botFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={ENV.bottom} stopOpacity="0" />
              <stop offset="0.3" stopColor={ENV.bottom} stopOpacity="0.94" />
              <stop offset="1" stopColor={ENV.bottom} stopOpacity="1" />
            </linearGradient>
            <rect y={1180} width={vp.w} height={740} fill="url(#botFade)" />
          </>
        )}
        {labels.map((l) => (
          <LabelV2 key={l.id} l={l} cam={cam} vp={vp} p={labelV2Progress(l, frame)} />
        ))}
      </svg>

      {/* heading + phase (screen-fixed, large) */}
      <div style={{position: 'absolute', left: land ? 96 : 72, top: land ? 84 : 96, opacity: headIn, color: T2.ink}}>
        <div style={{fontSize: T2.heading, fontWeight: 700, lineHeight: 1.02, letterSpacing: -1.5, width: land ? 620 : 940}}>
          Right-heart{land ? <br /> : ' '}circulation
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 16, marginTop: land ? 40 : 22, fontSize: T2.body, fontWeight: 600, letterSpacing: -0.5}}>
          <PhaseDot active={false} />
          {st.phase}
        </div>
        <div style={{fontSize: T2.minor, fontWeight: 500, color: T2.inkSoft, marginTop: 6}}>Slow motion</div>
      </div>

      {/* subtitles */}
      {showCaptions && cue && (
        <div style={{position: 'absolute', left: 0, right: 0, bottom: land ? 44 : 120, display: 'flex', justifyContent: 'center', opacity: cueA}}>
          <div
            style={{
              maxWidth: land ? 1640 : 960,
              padding: '14px 34px 18px',
              borderRadius: 18,
              background: 'rgba(255,255,255,0.86)',
              boxShadow: '0 10px 40px rgba(20,34,51,0.12)',
              color: T2.ink,
              fontSize: T2.caption,
              fontWeight: 600,
              lineHeight: 1.25,
              textAlign: 'center',
              letterSpacing: -0.3,
            }}
          >
            {cue.text}
          </div>
        </div>
      )}
      <NarrationTrack offset={offset} />
    </AbsoluteFill>
  );
};

export const RightHeartV2Portrait: React.FC<{showCaptions?: boolean}> = (p) => <RightHeartV2 vp={PORTRAIT} {...p} />;
