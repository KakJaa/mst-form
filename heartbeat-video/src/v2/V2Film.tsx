/**
 * The Journey of a Heartbeat — V2 (landscape 1920×1080, 1800 frames).
 * Same engine as V1 (cardiac model, deformation, particles, camera path, timings, narration).
 * New: scene environments, V2 looks, process-driven camera emphasis, large type, progressive labels.
 */
import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {BloodParticles} from '../components/BloodParticles';
import {ElectricalConduction} from '../components/ElectricalConduction';
import {HeartAnatomy, type HeartSlots} from '../components/HeartAnatomy';
import {HeartExterior} from '../components/HeartExterior';
import {NarrationTrack} from '../components/NarrationTrack';
import {Lungs} from '../components/PulmonaryCirculation';
import {CutawayMask, CutEdge} from '../components/SceneTransition';
import {BodySilhouette, SystemicCirculation} from '../components/SystemicCirculation';
import {HEART_OUTER} from '../engine/anatomy';
import {cardiacState, type CardiacState} from '../engine/CardiacCycleController';
import {activationFrom, warpAll} from '../engine/ChamberContraction';
import {getRoute, type Layer} from '../engine/flowRoutes';
import {clamp, closedPath, ramp, window01, type P} from '../engine/geometry';
import {simulate, type ParticleFrame} from '../engine/particles';
import {LookProvider, mixLook, V2_DARK_LOOK, V2_LOOK, type Look} from '../look';
import {CUT_CENTER, director, SIMS, type SimKey} from '../scenes/director';
import {mixHex} from '../theme';
import {SCENES, sceneAt} from '../timeline';
import {AlveolarV2} from './AlveolarV2';
import {labelsV2} from './labelsV2';
import {cameraFilm, captionCues, LANDSCAPE, projectV, rigTransform} from './layout';
import {LabelV2, labelV2Progress, T2} from './typeV2';

// ── scene environments ──────────────────────────────────────────────────────
type Env = {top: string; bottom: string; pool: string; dark: number};
export const ENVS: Record<string, Env> = {
  s01: {top: '#FCF8F2', bottom: '#EFE2D2', pool: '#FFFFFF', dark: 0},
  s02: {top: '#FCF8F2', bottom: '#EDE0CF', pool: '#FFFFFF', dark: 0},
  s03: {top: '#F5F8FB', bottom: '#D9E4EF', pool: '#FFFFFF', dark: 0},
  s04: {top: '#F1F6FC', bottom: '#F3DDE3', pool: '#FFFFFF', dark: 0},
  s05: {top: '#F8F3ED', bottom: '#E6D8C9', pool: '#FFFDF9', dark: 0},
  s06: {top: '#10233A', bottom: '#050C17', pool: '#1D3A5C', dark: 1},
  s07: {top: '#FFFFFF', bottom: '#EAF0F5', pool: '#FFFFFF', dark: 0},
};
const BLEND = 26;
export const envAt = (f: number): Env => {
  const s = sceneAt(f);
  const i = SCENES.indexOf(s);
  const cur = ENVS[s.id];
  if (i === 0 || f - s.from >= BLEND) return cur;
  const prev = ENVS[SCENES[i - 1].id];
  const t = ramp(f, s.from - 2, s.from + BLEND);
  return {top: mixHex(prev.top, cur.top, t), bottom: mixHex(prev.bottom, cur.bottom, t), pool: mixHex(prev.pool, cur.pool, t), dark: prev.dark + (cur.dark - prev.dark) * t};
};
export const darkAt = (f: number) => ramp(f, 1252, 1284) * (1 - ramp(f, 1618, 1652));
export const lookAt = (f: number): Look => mixLook(V2_LOOK, V2_DARK_LOOK, darkAt(f));
const inkAt = (f: number) => mixHex(T2.ink, '#F2F6FA', darkAt(f));
const softAt = (f: number) => mixHex(T2.inkSoft, '#B9C8D8', darkAt(f));

// ── per-scene HUD content ───────────────────────────────────────────────────
const HEADINGS: Record<string, string> = {
  s02: 'Inside the heart',
  s03: 'Right-heart\ncirculation',
  s04: 'Gas exchange\nin the lungs',
  s05: 'Left-heart\ncirculation',
  s06: 'Electrical\nconduction',
};
const SPOT: {from: number; to: number; p: P}[] = [
  {from: 430, to: 716, p: {x: 360, y: 560}},
  {from: 972, to: 1252, p: {x: 690, y: 560}},
];

const particleFrame = (key: SimKey, f: number): ParticleFrame | null => {
  const s = SIMS[key];
  return f < s.from || f > s.to ? null : simulate(s)[f - s.from];
};

const Heading: React.FC<{f: number}> = ({f}) => {
  const s = sceneAt(f);
  const text = HEADINGS[s.id];
  if (!text) return null;
  const a = ramp(f, s.from + 4, s.from + 24) * (1 - ramp(f, s.to - 10, s.to + 1));
  return (
    <div style={{position: 'absolute', left: 96, top: 84, opacity: a, color: inkAt(f), fontSize: T2.heading, fontWeight: 700, lineHeight: 1.02, letterSpacing: -1.5, whiteSpace: 'pre-line'}}>
      {text}
    </div>
  );
};

const Pill: React.FC<{text: string; on: boolean; ink: string; dark: boolean}> = ({text, on, ink, dark}) => (
  <span
    style={{
      fontSize: T2.minor,
      fontWeight: 600,
      padding: '4px 20px 6px',
      borderRadius: 999,
      border: `2.5px solid ${on ? (dark ? '#E9B85D' : T2.open) : ink}`,
      background: on ? (dark ? '#E9B85D' : T2.open) : 'transparent',
      color: on ? (dark ? '#0A1628' : '#FFFFFF') : ink,
      whiteSpace: 'nowrap',
    }}
  >
    {text}
  </span>
);

const PhaseBlock: React.FC<{f: number; st: CardiacState}> = ({f, st}) => {
  const s = sceneAt(f);
  if (!['s03', 's05', 's06'].includes(s.id)) return null;
  const a = ramp(f, s.from + 10, s.from + 30) * (1 - ramp(f, s.to - 10, s.to + 1));
  const ink = inkAt(f);
  const dark = darkAt(f) > 0.5;
  const valves =
    s.id === 's06'
      ? ([
          ['Tricuspid', st.valves.tricuspid],
          ['Mitral', st.valves.mitral],
          ['Pulmonary', st.valves.pulmonary],
          ['Aortic', st.valves.aortic],
        ] as const)
      : [];
  return (
    <div style={{position: 'absolute', left: 96, top: 270, opacity: a, color: ink, display: 'flex', flexDirection: 'column', gap: 12}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 16, fontSize: T2.body, fontWeight: 600, letterSpacing: -0.5}}>
        <span style={{width: 18, height: 18, borderRadius: 9, background: dark ? '#E9B85D' : s.id === 's05' ? T2.rich : T2.poor}} />
        {st.phase}
      </div>
      {valves.length > 0 && (
        <div style={{display: 'grid', gridTemplateColumns: 'auto auto', gap: '10px 10px', justifyContent: 'start', marginTop: 4}}>
          {valves.map(([n, o]) => (
            <Pill key={n} text={`${n} ${o > 0.5 ? 'open' : 'closed'}`} on={o > 0.5} ink={ink} dark={dark} />
          ))}
        </div>
      )}
      <div style={{fontSize: T2.minor, fontWeight: 500, color: softAt(f)}}>{s.id === 's06' ? 'Slowed down for teaching' : 'Slow motion'}</div>
    </div>
  );
};

const ECGV2: React.FC<{f: number}> = ({f}) => {
  const lf = f - 1260;
  const a = window01(f, 1334, 1352, 1600, 1619);
  if (a <= 0.001) return null;
  const W = 460;
  const H = 170;
  const total = 360;
  const g = (x: number, c: number, w: number, amp: number) => amp * Math.exp(-(((x - c) / w) ** 2));
  const y = (x: number) => g(x, 90, 18, -18) + g(x, 176, 4, 10) + g(x, 186, 5, -78) + g(x, 196, 4, 22) + g(x, 290, 26, -26);
  const pts: string[] = [];
  const upto = clamp(lf, 0, total);
  for (let x = 0; x <= upto; x += 1.5) pts.push(`${((x / total) * W).toFixed(1)},${(H * 0.68 + y(x)).toFixed(1)}`);
  const marks: [number, string][] = [
    [90, 'P'],
    [186, 'QRS'],
    [290, 'T'],
  ];
  return (
    <div style={{position: 'absolute', left: 1400, top: 610, opacity: a}}>
      <div style={{fontSize: T2.minor, fontWeight: 600, color: '#F2F6FA', marginBottom: 8}}>ECG (schematic)</div>
      <svg width={W} height={H} style={{overflow: 'visible'}}>
        <rect width={W} height={H} rx={14} fill="#0A1628" stroke="#2A4466" strokeWidth={2} />
        <polyline points={pts.join(' ')} fill="none" stroke="#E9B85D" strokeWidth={4} strokeLinejoin="round" />
        <circle cx={(upto / total) * W} cy={H * 0.68 + y(upto)} r={7} fill="#FFF3D6" />
        {marks.map(([x, t]) =>
          lf > x + 6 ? (
            <text key={t} x={(x / total) * W} y={34} fill="#E9B85D" fontFamily={T2.font} fontWeight={700} fontSize={32} textAnchor="middle">
              {t}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
};

const TitleV2: React.FC<{f: number}> = ({f}) => {
  if (f > 180) return null;
  const p = ramp(f, 90, 128);
  const sub = ramp(f, 112, 140);
  const out = 1 - ramp(f, 162, 178);
  const edge = -20 + p * 140;
  const mask = `linear-gradient(90deg, #000 ${edge - 20}%, transparent ${edge}%)`;
  return (
    <div style={{position: 'absolute', left: 110, top: 330, width: 900, opacity: out, color: T2.ink}}>
      <div style={{fontSize: T2.title, fontWeight: 700, lineHeight: 1.0, letterSpacing: -2.5, WebkitMaskImage: mask, maskImage: mask, transform: `translateY(${(1 - p) * 16}px)`}}>
        The Journey
        <br />
        of a Heartbeat
      </div>
      <div style={{fontSize: T2.body, fontWeight: 600, color: '#B0213A', marginTop: 28, opacity: sub}}>How the human heart pumps blood</div>
    </div>
  );
};

const FinalV2: React.FC<{f: number}> = ({f}) => {
  if (f < 1700) return null;
  const lines = ['One heart.', 'Two circulations.', 'A continuous journey.'];
  return (
    <div style={{position: 'absolute', left: 1110, top: 340, width: 780, color: T2.ink}}>
      {lines.map((l, i) => {
        const p = ramp(f, 1712 + i * 14, 1740 + i * 14);
        const edge = -20 + p * 140;
        const mask = `linear-gradient(90deg, #000 ${edge - 20}%, transparent ${edge}%)`;
        return (
          <div key={l} style={{fontSize: 70, fontWeight: i === 2 ? 700 : 600, lineHeight: 1.18, letterSpacing: -1.2, color: i === 2 ? '#B0213A' : T2.ink, WebkitMaskImage: mask, maskImage: mask}}>
            {l}
          </div>
        );
      })}
      <div style={{display: 'flex', gap: 28, marginTop: 34, fontSize: T2.minor, fontWeight: 600, opacity: ramp(f, 1758, 1782)}}>
        <span style={{color: '#1C5FAE'}}>Pulmonary</span>
        <span style={{color: '#B0213A'}}>Systemic</span>
      </div>
    </div>
  );
};

const CaptionV2: React.FC<{f: number}> = ({f}) => {
  const cues = captionCues(52);
  const cue = cues.find((c) => f >= c.from - 4 && f <= c.to + 4);
  if (!cue) return null;
  const a = ramp(f, cue.from - 4, cue.from + 4) * (1 - ramp(f, cue.to - 2, cue.to + 4));
  const d = darkAt(f);
  return (
    <div style={{position: 'absolute', left: 0, right: 0, bottom: 44, display: 'flex', justifyContent: 'center', opacity: a}}>
      <div
        style={{
          maxWidth: 1640,
          padding: '14px 34px 18px',
          borderRadius: 18,
          background: d > 0.5 ? 'rgba(8,18,32,0.82)' : 'rgba(255,255,255,0.88)',
          boxShadow: '0 10px 40px rgba(20,34,51,0.14)',
          color: inkAt(f),
          fontSize: T2.caption,
          fontWeight: 600,
          lineHeight: 1.25,
          textAlign: 'center',
          letterSpacing: -0.3,
          whiteSpace: 'nowrap',
        }}
      >
        {cue.text}
      </div>
    </div>
  );
};

export const HeartbeatJourneyV2: React.FC<{showCaptions?: boolean}> = ({showCaptions = true}) => {
  const frame = useCurrentFrame();
  const vp = LANDSCAPE;
  const cam = cameraFilm(frame, vp);
  const st = cardiacState(frame);
  const w = director(frame);
  const act = activationFrom(st, w.gain);
  const env = envAt(frame);
  const look = lookAt(frame);

  const slot = (layer: Layer) => (
    <>
      {(Object.keys(SIMS) as SimKey[]).map((k) => {
        const op = w.particles[k] ?? 0;
        if (op <= 0.001) return null;
        const data = particleFrame(k, frame);
        if (!data) return null;
        const routes = SIMS[k].routes;
        return (
          <BloodParticles
            key={k}
            id={`v2${k}`}
            data={data}
            layer={layer}
            act={act}
            opacity={op}
            color={(p) => (getRoute(routes[p.route]).oxy === 'poor' ? look.particle.poor : look.particle.rich)}
          />
        );
      })}
    </>
  );
  const slots: HeartSlots = {
    behind: slot('behind'),
    chambers: slot('chambers'),
    rv: slot('rv'),
    front: slot('front'),
    overlay: <ElectricalConduction lf={frame - 1260} act={act} opacity={w.conduction} />,
  };
  const outer = closedPath(warpAll(HEART_OUTER, act));

  // spotlight on the structure doing the work
  const spot = SPOT.map((s) => ({...s, a: window01(frame, s.from, s.from + 24, s.to - 20, s.to)})).find((s) => s.a > 0);
  const focus = spot ? projectV(spot.p, cam, vp) : {x: 960, y: 540};
  const spotR = 640 * (cam.zoom / 1.3);
  const labels = labelsV2(st);
  const scrim = Math.max(window01(frame, 432, 456, 708, 724), window01(frame, 966, 990, 1248, 1264), window01(frame, 1272, 1296, 1604, 1620));

  return (
    <AbsoluteFill style={{background: `linear-gradient(165deg, ${env.top} 0%, ${env.bottom} 100%)`, fontFamily: T2.font}}>
      <svg width={vp.w} height={vp.h} style={{position: 'absolute', inset: 0}}>
        <defs>
          <radialGradient id="v2pool" cx={focus.x} cy={focus.y} r={900} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={env.pool} stopOpacity={env.dark > 0.5 ? 0.55 : 0.85} />
            <stop offset="1" stopColor={env.pool} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="v2spot" cx={focus.x} cy={focus.y} r={spotR} gradientUnits="userSpaceOnUse">
            <stop offset="0.6" stopColor={env.bottom} stopOpacity="0" />
            <stop offset="1" stopColor={env.bottom} stopOpacity={0.62 * (spot?.a ?? 0)} />
          </radialGradient>
        </defs>
        <rect width={vp.w} height={vp.h} fill="url(#v2pool)" />
        <LookProvider look={look}>
          <g transform={rigTransform(cam, vp)}>
            <defs>
              <clipPath id="v2heartOuterClip">
                <path d={outer} />
              </clipPath>
              <CutawayMask id="v2cutMask" cx={CUT_CENTER.x} cy={CUT_CENTER.y} r={w.cutR} />
            </defs>
            <BodySilhouette opacity={w.body} />
            <Lungs opacity={w.lungs} slot={slot('lung')} />
            <SystemicCirculation frame={frame} opacity={w.systemic} particleOpacity={w.systemicParticles} zoom={cam.zoom} />
            {w.anatomy > 0.001 && (
              <g opacity={w.anatomy}>
                <HeartAnatomy state={st} act={act} highlight={w.highlight} valveHighlight={{}} rvGhost={w.rvGhost} slots={slots} />
              </g>
            )}
            {w.exterior > 0.001 && (
              <g opacity={w.exterior} mask={w.cutR > 0 ? 'url(#v2cutMask)' : undefined}>
                {w.anatomy <= 0.001 && (
                  <g opacity={0}>
                    <HeartAnatomy state={st} act={act} />
                  </g>
                )}
                <HeartExterior act={act} light={w.light} vesselReveal={w.vesselReveal} />
              </g>
            )}
            <CutEdge cx={CUT_CENTER.x} cy={CUT_CENTER.y} r={w.cutR} opacity={w.cutEdge} clipId="v2heartOuterClip" />
          </g>
        </LookProvider>
        {spot && <rect width={vp.w} height={vp.h} fill="url(#v2spot)" />}
        {/* reading scrim behind the left text column (light scenes with a left column) */}
        <linearGradient id="v2scrim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={env.top} stopOpacity="0.9" />
          <stop offset="0.62" stopColor={env.top} stopOpacity="0.78" />
          <stop offset="1" stopColor={env.top} stopOpacity="0" />
        </linearGradient>
        <rect width={900} height={vp.h} fill="url(#v2scrim)" opacity={scrim} />
        <AlveolarV2 lf={frame - 812} opacity={w.alveolar} pan={w.alveolarPan} />
        {labels.map((l) => (
          <LabelV2 key={l.id} l={l} cam={cam} vp={vp} p={labelV2Progress(l, frame)} />
        ))}
      </svg>
      <TitleV2 f={frame} />
      <Heading f={frame} />
      <PhaseBlock f={frame} st={st} />
      <ECGV2 f={frame} />
      <FinalV2 f={frame} />
      {showCaptions && <CaptionV2 f={frame} />}
      <NarrationTrack />
    </AbsoluteFill>
  );
};
