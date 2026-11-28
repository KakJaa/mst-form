import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import './fonts';
import {AlveolarExchange} from './components/AlveolarExchange';
import {AnatomicalLabel} from './components/AnatomicalLabel';
import {BloodParticles, oxyColor} from './components/BloodParticles';
import {CameraRig, cameraAt} from './components/CameraRig';
import {ElectricalConduction} from './components/ElectricalConduction';
import {HeartAnatomy, type HeartSlots} from './components/HeartAnatomy';
import {HeartExterior} from './components/HeartExterior';
import {Badge, CyclePhaseStrip, ECGStrip, Legend, SceneChip} from './components/Hud';
import {Captions, NarrationTrack} from './components/NarrationTrack';
import {Lungs} from './components/PulmonaryCirculation';
import {CutawayMask, CutEdge, FrameTreatment} from './components/SceneTransition';
import {BodySilhouette, SystemicCirculation} from './components/SystemicCirculation';
import {HEART_OUTER} from './engine/anatomy';
import {cardiacState} from './engine/CardiacCycleController';
import {activationFrom, warpAll} from './engine/ChamberContraction';
import {getRoute, type Layer} from './engine/flowRoutes';
import {closedPath, window01} from './engine/geometry';
import {simulate, type ParticleFrame} from './engine/particles';
import {CUT_CENTER, director, SIMS, type SimKey} from './scenes/director';
import {ALL_LABELS, labelProgress} from './scenes/labels';
import {Scene01Overlay} from './scenes/Scene01';
import {Scene07Overlay} from './scenes/Scene07';
import {C} from './theme';
import {SCENES, sceneAt} from './timeline';

const particleFrame = (key: SimKey, f: number): ParticleFrame | null => {
  const s = SIMS[key];
  if (f < s.from || f > s.to) return null;
  return simulate(s)[f - s.from];
};

export type VideoProps = {showCaptions?: boolean; showLegend?: boolean};

export const HeartbeatJourney: React.FC<VideoProps> = ({showCaptions = true}) => {
  const frame = useCurrentFrame();
  const cam = cameraAt(frame);
  const st = cardiacState(frame);
  const w = director(frame);
  const act = activationFrom(st, w.gain);
  const scene = sceneAt(frame);
  const sIdx = SCENES.indexOf(scene) + 1;

  // particle slots by layer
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
            id={k}
            data={data}
            layer={layer}
            act={act}
            opacity={op}
            color={(p) => oxyColor(getRoute(routes[p.route]).oxy)}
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

  return (
    <AbsoluteFill style={{backgroundColor: C.navy}}>
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
        <defs>
          <radialGradient id="bgGlow" cx="0.5" cy="0.48" r="0.65">
            <stop offset="0" stopColor={C.blueGrey} stopOpacity="0.75" />
            <stop offset="1" stopColor={C.navy} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={1920} height={1080} fill="url(#bgGlow)" opacity={0.35 + 0.65 * w.light} />
        <CameraRig cam={cam}>
          <defs>
            <clipPath id="heartOuterClip">
              <path d={outer} />
            </clipPath>
            <CutawayMask id="cutMask" cx={CUT_CENTER.x} cy={CUT_CENTER.y} r={w.cutR} />
          </defs>
          <BodySilhouette opacity={w.body} />
          <Lungs opacity={w.lungs} slot={slot('lung')} />
          <SystemicCirculation frame={frame} opacity={w.systemic} particleOpacity={w.systemicParticles} zoom={cam.zoom} />
          {w.anatomy > 0.001 && (
            <g opacity={w.anatomy}>
              <HeartAnatomy
                state={st}
                act={act}
                highlight={w.highlight}
                valveHighlight={w.valveHighlight}
                rvGhost={w.rvGhost}
                slots={slots}
              />
            </g>
          )}
          {w.exterior > 0.001 && (
            <g opacity={w.exterior} mask={w.cutR > 0 ? 'url(#cutMask)' : undefined}>
              {w.anatomy <= 0.001 && (
                // HeartExterior relies on shared defs (fibre texture) from HeartAnatomy
                <g opacity={0}>
                  <HeartAnatomy state={st} act={act} />
                </g>
              )}
              <HeartExterior act={act} light={w.light} vesselReveal={w.vesselReveal} />
            </g>
          )}
          <CutEdge cx={CUT_CENTER.x} cy={CUT_CENTER.y} r={w.cutR} opacity={w.cutEdge} clipId="heartOuterClip" />
        </CameraRig>
        <AlveolarExchange lf={frame - 812} opacity={w.alveolar} pan={w.alveolarPan} />
        {/* fixed label layer — screen space, independent of camera scale */}
        {ALL_LABELS.map((l) => {
          const p = labelProgress(l, frame);
          if (p <= 0.001) return null;
          const sub = l.dynamicSub ? l.dynamicSub(st) : l.sub;
          return <AnatomicalLabel key={l.id} l={{...l, sub}} cam={cam} p={p} />;
        })}
      </svg>
      <FrameTreatment />
      <Scene01Overlay frame={frame} st={st} cam={cam} />
      <Scene07Overlay frame={frame} st={st} cam={cam} />
      <SceneChip
        index={sIdx}
        title={scene.title}
        opacity={sIdx === 1 ? 0 : window01(frame, scene.from + 4, scene.from + 20, scene.to - 12, scene.to + 1) * (frame > 1700 ? 0 : 1)}
      />
      <Badge text="Slowed for clarity · a real heartbeat lasts about 0.8 s" opacity={window01(frame, 440, 460, 705, 719) + window01(frame, 975, 995, 1245, 1259)} />
      <Badge text="Electrical timing slowed for education · not real time" opacity={window01(frame, 1268, 1285, 1600, 1619)} />
      <CyclePhaseStrip st={st} opacity={window01(frame, 445, 465, 705, 719)} only={['tricuspid', 'pulmonary']} />
      <CyclePhaseStrip st={st} opacity={window01(frame, 975, 995, 1245, 1259)} only={['mitral', 'aortic']} />
      <CyclePhaseStrip st={st} opacity={window01(frame, 1270, 1290, 1600, 1619)} />
      <ECGStrip lf={frame - 1260} opacity={window01(frame, 1270, 1290, 1600, 1619)} />
      <Legend opacity={window01(frame, 430, 455, 1690, 1705) * (1 - w.alveolar)} />
      {showCaptions && <Captions frame={frame} />}
      <NarrationTrack />
    </AbsoluteFill>
  );
};
