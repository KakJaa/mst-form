import React from 'react';
import {AbsoluteFill, useCurrentFrame, random, interpolate} from 'remotion';
import {Kitchen} from '../components/Kitchen';
import {PotMacro} from '../components/PotMacro';
import {Steam} from '../components/Steam';
import {EggTop, BaoTop, Broccoli, CarrotCoin, PepperStrip, SnapPea, Corn} from '../components/Food';
import {Stage} from './Stage';
import {FONT, C} from '../theme';
import {clamp, easeOut, easeIO, easeIn, tw, settle, blobPath, mixColor} from '../lib/anim';

/* ---------------- FRY: egg ---------------- */
const Fry: React.FC<{t: number; len: number}> = ({t, len}) => {
  const fall = tw(t, 0, 9, 0, 1, easeIn);
  const spread = settle(Math.max(0, t - 8) / 14, 5, 9) * (t > 8 ? 1 : 0);
  const cook = tw(t, 10, Math.max(16, len - 4), 0, 1, easeIO);
  const sc = 1.55 - 0.55 * fall;
  const shellOut = tw(t, 0, 12, 0, 1, easeOut);
  return (
    <g>
      {/* oil film */}
      <path d={blobPath(250, 9, 0.06)} fill="rgba(255,220,150,0.06)" stroke="rgba(255,240,200,0.12)" strokeWidth={2} />
      <g transform={`translate(${-20 + 20 * fall},${-120 * (1 - fall)}) scale(${sc})`} opacity={0.6 + 0.4 * fall}>
        <EggTop spread={t < 8 ? 0.05 : spread} cook={cook} />
      </g>
      {/* sizzle bubbles around white edge */}
      {t > 9 &&
        Array.from({length: 26}).map((_, i) => {
          const per = 6 + Math.floor(random(`sz${i}`) * 7);
          const ph = ((t + random(`szo${i}`) * per) % per) / per;
          const a = random(`sza${i}`) * Math.PI * 2;
          const r = (40 + 150 * spread) * (1.02 + random(`szr${i}`) * 0.14);
          return <circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r={2 + 5 * ph} fill="none" stroke="rgba(255,250,235,0.8)" strokeWidth={1.4} opacity={(1 - ph) * 0.9} />;
        })}
      {/* shell halves pulling away (top of frame) */}
      {shellOut < 1 && (
        <g opacity={1 - shellOut}>
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${s * (30 + 260 * shellOut)},${-420 - 220 * shellOut}) rotate(${s * (20 + 50 * shellOut)}) scale(1.4)`}>
              <path d="M-50,0 A50,58 0 0 0 50,0 L38,-6 L26,4 L12,-8 L0,4 L-14,-6 L-26,4 L-38,-6 Z" fill="#e9c9a0" />
              <path d="M-44,6 A44,48 0 0 0 44,6" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={4} />
            </g>
          ))}
        </g>
      )}
    </g>
  );
};

/* ---------------- STIR-FRY: vegetables + wooden spatula ---------------- */
const VEG = Array.from({length: 30}).map((_, i) => ({
  type: i % 4,
  r: 30 + random(`vr${i}`) * 250,
  a: random(`va${i}`) * Math.PI * 2,
  rot: random(`vro${i}`) * 360,
  s: 1.5 + random(`vs${i}`) * 0.5,
  hopPh: random(`vh${i}`),
}));
const StirFry: React.FC<{t: number; len: number}> = ({t, len}) => {
  const sweep = Math.sin((t / 22) * Math.PI * 2) * 0.9 + t * 0.035; // radians
  const glaze = tw(t, 0, len);
  return (
    <g>
      <path d={blobPath(280, 3, 0.05)} fill="rgba(255,200,120,0.08)" />
      {VEG.map((v, i) => {
        const land = settle(Math.max(0, t - i * 0.35) / 10, 6, 10);
        const near = Math.cos(v.a - sweep);
        const push = Math.max(0, near) * 0.5;
        const a = v.a + sweep * 0.55 + push * 0.4;
        const hop = Math.max(0, Math.sin(((t + v.hopPh * 20) / 20) * Math.PI * 2)) * (t > 10 ? 0.18 : 0);
        const x = Math.cos(a) * v.r;
        const y = Math.sin(a) * v.r;
        const s = v.s * (1 + hop) * (0.6 + 0.4 * land) * (t < i * 0.35 ? 0 : 1);
        const rot = v.rot + sweep * 40;
        const el = v.type === 0 ? <Broccoli x={0} y={0} s={1.0} fresh={1 - glaze * 0.4} /> : v.type === 1 ? <CarrotCoin /> : v.type === 2 ? <PepperStrip color={i % 8 === 2 ? '#d8342a' : '#f2b01e'} /> : <SnapPea />;
        return (
          <g key={i} transform={`translate(${x + hop * 30},${y + hop * 40}) rotate(${rot}) scale(${s})`} opacity={land > 0 ? 1 : 0}>
            {el}
            <ellipse cx={-6} cy={-10} rx={12} ry={4} fill={`rgba(255,255,255,${0.15 + 0.35 * glaze})`} />
          </g>
        );
      })}
      {/* wooden spatula sweeping */}
      <g transform={`rotate(${(sweep * 180) / Math.PI + 200}) scale(1.35)`} opacity={tw(t, 4, 10)}>
        <rect x={60} y={-34} width={210} height={68} rx={26} fill="#c99462" />
        <rect x={60} y={-34} width={210} height={68} rx={26} fill="none" stroke="rgba(90,50,20,0.35)" strokeWidth={3} />
        <rect x={262} y={-14} width={420} height={28} rx={14} fill="#b9824f" />
        <path d="M80,-20 L250,-20 M80,0 L255,2 M80,18 L250,16" stroke="rgba(110,60,25,0.3)" strokeWidth={2} />
      </g>
    </g>
  );
};

/* ---------------- STEAM: dumplings in steamer ---------------- */
const DUMP = [
  [-150, -90],
  [0, -150],
  [150, -80],
  [-90, 70],
  [80, 80],
  [0, -10],
];
const SteamDumplings: React.FC<{t: number; len: number}> = ({t, len}) => {
  const cook = tw(t, 12, len - 2);
  return (
    <g>
      <g transform="translate(-230,150) rotate(-30)">
        <Corn x={0} y={0} s={1.9} />
      </g>
      <g transform="translate(240,140) rotate(25)">
        <Corn x={0} y={0} s={1.8} />
      </g>
      <Broccoli x={235} y={-160} s={2.0} rot={30} />
      <Broccoli x={-255} y={-30} s={1.9} rot={-20} />
      {DUMP.map(([x, y], i) => {
        const land = settle(Math.max(0, t - i * 1.6) / 9, 6, 11);
        const sc = (t < i * 1.6 ? 0 : 1) * (1.35 - 0.35 * land) * (1 + 0.06 * cook);
        return (
          <g key={i} transform={`translate(${x},${y}) scale(${sc})`}>
            <BaoTop x={0} y={0} r={74} cooked={cook} seed={i + 1} />
          </g>
        );
      })}
    </g>
  );
};

/* ---------------- BOIL: noodles ---------------- */
const STRANDS = Array.from({length: 34}).map((_, i) => ({
  a: random(`ns${i}`) * Math.PI * 2,
  r: random(`nr${i}`),
  ph: random(`np${i}`) * 10,
}));
const Boil: React.FC<{t: number; len: number}> = ({t, len}) => {
  const drop = tw(t, 0, 8, 0, 1, easeIn);
  const loosen = tw(t, 9, len - 2, 0, 1, easeOut);
  const splash = tw(t, 8, 24);
  const stir = t * 0.06;
  return (
    <g>
      <circle r={350} fill="url(#fBroth)" opacity={0.9} />
      {/* rolling bubbles */}
      {Array.from({length: 40}).map((_, i) => {
        const per = 10 + Math.floor(random(`bb${i}`) * 14);
        const ph = ((t + random(`bbo${i}`) * per) % per) / per;
        const a = random(`bba${i}`) * Math.PI * 2;
        const r = 60 + random(`bbr${i}`) * 270;
        return <circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r={(4 + random(`bbs${i}`) * 12) * ph} fill="url(#fBubble)" opacity={1 - ph} />;
      })}
      {/* splash ring */}
      {splash > 0 && splash < 1 && <circle r={120 + 220 * splash} fill="none" stroke="rgba(255,240,210,0.6)" strokeWidth={10 * (1 - splash)} />}
      <g transform={`rotate(${(stir * 180) / Math.PI}) scale(${1.4 - 0.4 * drop})`} opacity={0.5 + 0.5 * drop}>
        {/* noodle cake → loosened strands */}
        <rect x={-120} y={-120} width={240} height={240} rx={30} fill={mixColor('#e8b85e', '#f6d88f', loosen)} opacity={1 - loosen} />
        {STRANDS.map((s, i) => {
          const spreadR = 20 + (30 + s.r * 270) * loosen;
          let d = '';
          for (let k = 0; k <= 16; k++) {
            const u = k / 16;
            const ang = s.a + (u - 0.5) * (0.9 + loosen * 1.8);
            const wav = Math.sin(u * 18 + s.ph + t * 0.15) * (12 - 6 * loosen);
            const rr = spreadR + wav + (1 - loosen) * (u - 0.5) * 160;
            const x = loosen < 0.2 ? -110 + u * 220 : Math.cos(ang) * rr;
            const y = loosen < 0.2 ? -110 + (i / 34) * 220 + wav : Math.sin(ang) * rr;
            const xm = x * (1 - Math.min(1, loosen * 5)) + Math.cos(ang) * rr * Math.min(1, loosen * 5);
            const ym = y * (1 - Math.min(1, loosen * 5)) + Math.sin(ang) * rr * Math.min(1, loosen * 5);
            d += `${k ? 'L' : 'M'}${xm.toFixed(1)},${ym.toFixed(1)}`;
          }
          return <path key={i} d={d} stroke={i % 3 ? mixColor('#f0c46d', '#f8df9f', loosen) : '#e2a94f'} strokeWidth={7} fill="none" strokeLinecap="round" />;
        })}
      </g>
      {/* chopsticks */}
      <g transform={`rotate(${-30 + Math.sin(t / 8) * 18}) translate(${Math.cos(t / 6) * 40},${Math.sin(t / 6) * 30})`} opacity={tw(t, 10, 16)}>
        <rect x={-20} y={-8} width={640} height={16} rx={8} fill="url(#fChop)" />
        <rect x={-10} y={26} width={640} height={16} rx={8} fill="url(#fChop)" transform="rotate(-4)" />
      </g>
    </g>
  );
};

const SEGS = [
  {key: 'Goreng', C: Fry, variant: 'pot' as const},
  {key: 'Tumis', C: StirFry, variant: 'pot' as const},
  {key: 'Kukus', C: SteamDumplings, variant: 'steamer' as const},
  {key: 'Rebus', C: Boil, variant: 'pot' as const},
];

export const S4Functions: React.FC<{dur: number; cuts: number[]}> = ({dur, cuts}) => {
  const f = useCurrentFrame();
  const starts = [0, ...cuts];
  let si = 0;
  for (let i = 0; i < starts.length; i++) if (f >= starts[i]) si = i;
  const seg = SEGS[si];
  const t = f - starts[si];
  const len = (starts[si + 1] ?? dur) - starts[si];
  // whip transition around each cut
  const nearCut = [0, ...cuts].map((c) => f - c).find((d) => d > -6 && d < 6 && (d >= 0 || f > 6));
  const whip = nearCut === undefined ? 0 : (1 - Math.abs(nearCut) / 6) * (f < 6 ? 1.2 : 1);
  const whipDir = nearCut === undefined ? 0 : nearCut < 0 ? -1 : 1;
  const camS = 1.02 + 0.05 * Math.sin(f / 40) + 0.04 * whip;
  const steamAmt = si === 2 ? 1.4 : si === 3 ? 1.1 : 0.55;
  const Comp = seg.C;
  return (
    <AbsoluteFill>
      <Kitchen blur={14} counterY={560} drift={f} cabinet={false} />
      <AbsoluteFill style={{background: 'rgba(246,240,228,0.35)'}} />
      <Stage cam={{s: camS, r: whip * whipDir * 4}}>
        <g transform="translate(540,1010) scale(1.08)">
          <PotMacro variant={seg.variant}>
            <g transform={`rotate(${whip * whipDir * 30})`} style={{filter: whip > 0.3 ? `blur(${whip * 6}px)` : undefined}}>
              <Comp t={t} len={len} />
            </g>
          </PotMacro>
          <Steam f={f} y={40} w={520} rise={700} amount={steamAmt} seed={`fn${si}`} size={95} count={30} life={60} />
          <Steam f={f} y={0} w={700} rise={300} amount={whip * 2.2} seed="whip" size={180} count={14} life={20} />
        </g>
      </Stage>
      <FunctionBar active={si} f={f} starts={starts} />
    </AbsoluteFill>
  );
};

const FunctionBar: React.FC<{active: number; f: number; starts: number[]}> = ({active, f, starts}) => {
  const appear = interpolate(f, [0, 12], [0, 1], {...clamp, easing: easeOut});
  return (
    <div style={{position: 'absolute', top: 250, left: 40, right: 40, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, opacity: appear, transform: `translateY(${(1 - appear) * 30}px)`}}>
      {SEGS.map((s, i) => {
        const on = i === active;
        const seen = i < active;
        const pop = on ? settle(Math.max(0, f - starts[i]) / 12, 6, 12) : 0;
        return (
          <React.Fragment key={s.key}>
            {i > 0 && <span style={{fontFamily: FONT, fontSize: 56, color: C.sage, fontWeight: 800}}>•</span>}
            <span
              style={{
                fontFamily: FONT,
                fontWeight: 800,
                fontSize: on ? 82 : 60,
                letterSpacing: -1,
                color: on ? C.white : seen ? C.forest : 'rgba(44,61,49,0.45)',
                background: on ? C.sageDeep : 'transparent',
                borderRadius: 24,
                padding: on ? '6px 22px 12px' : '6px 6px 12px',
                transform: `scale(${0.9 + 0.1 * pop})`,
                boxShadow: on ? '0 12px 30px rgba(60,80,50,0.3)' : undefined,
                textShadow: on ? undefined : '0 2px 18px rgba(255,250,240,0.9)',
              }}
            >
              {s.key}
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
