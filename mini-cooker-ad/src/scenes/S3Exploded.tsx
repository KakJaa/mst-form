import React from 'react';
import {AbsoluteFill, useCurrentFrame, random} from 'remotion';
import {Kitchen} from '../components/Kitchen';
import {Cooker, TOP, SEAT} from '../components/Cooker';
import {Headline, Callout} from '../components/Text';
import {Stage} from './Stage';
import {Steam} from '../components/Steam';
import {Bao, Corn, Broccoli, Meatball, Lettuce, NoodleMound} from '../components/Food';
import {easeOut, easeIO, easeIn, tw} from '../lib/anim';

const S_TOP = TOP - 96; // steamer rim (local, seated before SEAT offset)

export const PotSoup: React.FC<{f: number; boil?: number}> = ({f, boil = 1}) => (
  <g>
    <ellipse cy={TOP + 14} rx={232} ry={54} fill="#b4552c" />
    <ellipse cy={TOP + 10} rx={200} ry={40} fill="rgba(230,120,60,0.5)" />
    <ellipse cy={TOP + 14} rx={232} ry={54} fill="none" stroke="rgba(255,230,190,0.25)" strokeWidth={3} />
    <Lettuce x={-150} y={TOP - 40} s={1.35} rot={-28} />
    <Lettuce x={-80} y={TOP - 60} s={1.1} rot={6} />
    <Broccoli x={150} y={TOP - 30} s={1.5} rot={12} />
    <Broccoli x={190} y={TOP - 6} s={1.2} rot={-12} />
    <NoodleMound w={205} h={66} y={TOP + 30} f={f} />
    <Meatball x={-30} y={TOP - 40} r={40} />
    <Meatball x={60} y={TOP - 36} r={38} />
    <Meatball x={120} y={TOP + 2} r={36} />
    {/* boiling bubbles at broth edge */}
    {Array.from({length: 16}).map((_, i) => {
      const per = 14 + Math.floor(random(`pb${i}`) * 12);
      const ph = ((f + random(`pbo${i}`) * per) % per) / per;
      const a = random(`pba${i}`) * Math.PI * 2;
      const rr = 150 + random(`pbr${i}`) * 75;
      const x = Math.cos(a) * rr;
      const y = TOP + 16 + Math.sin(a) * rr * 0.23;
      if (y < TOP + 10 && Math.abs(x) < 170) return null;
      return <circle key={i} cx={x} cy={y} r={(3 + random(`pbs${i}`) * 6) * ph} fill="url(#fBubble)" opacity={(1 - ph) * boil} />;
    })}
  </g>
);

export const SteamerFood: React.FC<{cooked?: number}> = ({cooked = 1}) => (
  <g>
    <Corn x={-40} y={S_TOP - 34} s={1.15} rot={-4} />
    <Corn x={60} y={S_TOP - 38} s={1.15} rot={5} />
    <Corn x={160} y={S_TOP - 22} s={1.1} rot={10} />
    <Corn x={-150} y={S_TOP - 18} s={1.1} rot={-10} />
    <Bao x={-150} y={S_TOP + 22} s={1.05} cooked={cooked} />
    <Bao x={130} y={S_TOP + 24} s={1.05} cooked={cooked} />
    <Broccoli x={-55} y={S_TOP + 26} s={1.2} rot={-14} />
    <Bao x={20} y={S_TOP + 34} s={1.15} cooked={cooked} />
    <Broccoli x={205} y={S_TOP + 18} s={1.0} rot={18} />
  </g>
);

export const S3Exploded: React.FC<{dur: number}> = ({dur}) => {
  const f = useCurrentFrame();
  const S0 = 0.98;
  const CX = 540;
  const CY = 1150;
  const lidUp = tw(f, 4, 34, 0, 1, easeOut);
  const lidY = TOP - 490 * lidUp;
  const stIn = tw(f, 16, 50, 0, 1, easeOut);
  const steamerLift = 1250 - (1250 - 232) * stIn;
  const push = tw(f, dur - 24, dur, 0, 1, easeIn);
  const camS = (1.06 - 0.1 * tw(f, 0, 50, 0, 1, easeIO) - 0.02 * tw(f, 50, dur - 24)) * (1 + 1.6 * push);
  const camY = 40 * tw(f, 0, 50, 0, 1, easeIO) + 330 * push;
  const burst = tw(f, 4, 14) * (1 - tw(f, 30, 60)) * 1.6 + 0.7;
  const map = (lx: number, ly: number) => ({
    x: 540 + (CX + lx * S0 - 540) * camS,
    y: 960 + (CY + ly * S0 - 960 + camY) * camS,
  });
  const steamerRimY = S_TOP + SEAT - 232;
  const a = map(-150, steamerRimY + 40);
  const b = map(-175, TOP + 10);
  return (
    <AbsoluteFill>
      <Kitchen blur={9} drift={f + 120} />
      <Stage cam={{s: camS, y: camY}}>
        <g transform={`translate(${CX},${CY}) scale(${S0})`}>
          <Cooker
            id="s3"
            yaw={-12 + 4 * tw(f, 0, dur)}
            knob={2}
            steamer
            steamerLift={steamerLift}
            lidSeatY={lidY}
            lidTilt={-4 * lidUp}
            lidX={-10 * lidUp}
            potContent={<PotSoup f={f} />}
            overPot={<Steam f={f} y={TOP - 10} w={360} rise={360} amount={burst} seed="pot" size={70} />}
            steamerContent={<SteamerFood />}
            overSteamer={<Steam f={f + 30} y={S_TOP - 30} w={340} rise={260} amount={0.9 * stIn} seed="stm" size={60} count={18} />}
          />
        </g>
      </Stage>
      <AbsoluteFill style={{background: '#fffaf0', opacity: tw(f, dur - 10, dur, 0, 0.85)}} />
      <div style={{opacity: 1 - push}}>
      <Callout x={a.x} y={a.y} tx={110} ty={a.y - 170} side="r" label="Atas: Kukus" sub="pau, jagung, sayur" t={tw(f, 48, 66)} />
      <Callout x={b.x} y={b.y} tx={36} ty={b.y + 250} side="r" label="Bawah: Rebus" sub="mi, bebola, sup" t={tw(f, 60, 78)} />
      </div>
      <Headline text="Atas kukus, bawah rebus" accent={['kukus,', 'rebus', 'kukus']} start={6} end={dur - 14} y={250} />
    </AbsoluteFill>
  );
};
