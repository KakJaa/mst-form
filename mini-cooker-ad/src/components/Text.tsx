import React from 'react';
import {useCurrentFrame, interpolate} from 'remotion';
import {FONT, SERIF, C} from '../theme';
import {clamp, easeOut, tw} from '../lib/anim';

/** Big mobile-readable headline; words rise in with mask + blur. */
export const Headline: React.FC<{
  text: string;
  start?: number;
  end?: number;
  y?: number;
  size?: number;
  accent?: string[]; // words to tint
  color?: string;
  sub?: string;
}> = ({text, start = 0, end = 99999, y = 260, size = 92, accent = [], color = C.forest, sub}) => {
  const f = useCurrentFrame();
  const words = text.split(' ');
  const out = tw(f, end - 10, end, 0, 1);
  if (f < start - 1 || f > end + 1) return null;
  return (
    <div style={{position: 'absolute', top: y, left: 70, right: 70, textAlign: 'center', opacity: 1 - out, transform: `translateY(${-out * 30}px)`}}>
      <div style={{fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.08, letterSpacing: -1.5, color, textShadow: '0 2px 24px rgba(255,250,240,0.9)'}}>
        {words.map((w, i) => {
          const t = interpolate(f, [start + i * 3, start + i * 3 + 14], [0, 1], {...clamp, easing: easeOut});
          const isAcc = accent.includes(w.replace(/[?,.]/g, ''));
          return (
            <span key={i} style={{display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom', padding: '0 0.14em 0.08em'}}>
              <span
                style={{
                  display: 'inline-block',
                  transform: `translateY(${(1 - t) * 105}%)`,
                  filter: `blur(${(1 - t) * 6}px)`,
                  color: isAcc ? C.sageDeep : undefined,
                  fontFamily: isAcc ? SERIF : FONT,
                  fontStyle: isAcc ? 'italic' : 'normal',
                  fontWeight: isAcc ? 600 : 800,
                }}
              >
                {w}
              </span>
            </span>
          );
        })}
      </div>
      {sub && (
        <div style={{marginTop: 18, fontFamily: FONT, fontWeight: 600, fontSize: 40, color: C.sageDeep, opacity: tw(f, start + 12, start + 24)}}>{sub}</div>
      )}
    </div>
  );
};

export type Word = {w: string; s: number; e: number}; // seconds, relative to line start
export type Line = {key: string; text: string; start: number; dur: number; words: Word[]}; // start/dur in seconds (global)

/** Word-highlighted caption bar. Groups words into short phrases (<= maxChars). */
export const Captions: React.FC<{lines: Line[]; fps: number; y?: number; maxChars?: number}> = ({lines, fps, y = 1430, maxChars = 26}) => {
  const f = useCurrentFrame();
  const t = f / fps;
  const line = lines.find((l) => t >= l.start - 0.05 && t <= l.start + l.dur + 0.25);
  if (!line) return null;
  // chunk words
  const chunks: Word[][] = [];
  let cur: Word[] = [];
  let len = 0;
  line.words.forEach((w) => {
    if (len + w.w.length > maxChars && cur.length) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(w);
    len += w.w.length + 1;
    if (/[?.,]$/.test(w.w) && len > maxChars * 0.45) {
      chunks.push(cur);
      cur = [];
      len = 0;
    }
  });
  if (cur.length) chunks.push(cur);
  const lt = t - line.start;
  let ci = chunks.findIndex((c) => lt < c[c.length - 1].e + 0.05);
  if (ci < 0) ci = chunks.length - 1;
  const chunk = chunks[ci];
  const cStart = line.start + chunk[0].s;
  const appear = interpolate(t, [cStart - 0.08, cStart + 0.1], [0, 1], clamp);
  const fadeOut = interpolate(t, [line.start + line.dur + 0.05, line.start + line.dur + 0.25], [1, 0], clamp);
  return (
    <div style={{position: 'absolute', top: y, left: 60, right: 60, display: 'flex', justifyContent: 'center', opacity: fadeOut}}>
      <div
        style={{
          background: 'rgba(36,50,40,0.82)',
          borderRadius: 30,
          padding: '18px 34px 22px',
          boxShadow: '0 12px 40px rgba(30,40,30,0.25)',
          transform: `translateY(${(1 - appear) * 16}px) scale(${0.96 + 0.04 * appear})`,
          fontFamily: FONT,
          fontWeight: 800,
          fontSize: 58,
          lineHeight: 1.15,
          textAlign: 'center',
          color: '#FFFDF6',
          maxWidth: 940,
        }}
      >
        {chunk.map((w, i) => {
          const active = lt >= w.s - 0.03 && lt <= w.e + 0.05;
          const said = lt > w.e + 0.05;
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                margin: '0 9px',
                color: active ? C.gold : said ? '#FFFDF6' : 'rgba(255,253,246,0.62)',
                transform: `scale(${active ? 1.08 : 1})`,
              }}
            >
              {w.w}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const Disclosure: React.FC<{y?: number; opacity?: number; size?: number}> = ({y = 168, opacity = 1, size = 30}) => (
  <div style={{position: 'absolute', top: y, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity}}>
    <div style={{fontFamily: FONT, fontWeight: 700, fontSize: size, color: '#3a4a3e', background: 'rgba(255,253,246,0.78)', padding: '8px 22px', borderRadius: 40, letterSpacing: 0.3}}>
      Demonstrasi animasi AI&nbsp;&nbsp;|&nbsp;&nbsp;Pautan affiliate
    </div>
  </div>
);

/** Callout chip with leader line, positioned in screen px. */
export const Callout: React.FC<{x: number; y: number; tx: number; ty: number; label: string; sub?: string; t: number; side?: 'l' | 'r'}> = ({x, y, tx, ty, label, sub, t, side = 'r'}) => {
  if (t <= 0) return null;
  const lineT = Math.min(1, t * 1.6);
  const chipT = Math.max(0, Math.min(1, (t - 0.35) / 0.65));
  return (
    <>
      <svg width={1080} height={1920} style={{position: 'absolute', left: 0, top: 0}}>
        <circle cx={x} cy={y} r={10 * lineT} fill={C.white} stroke={C.sageDeep} strokeWidth={4} />
        <line x1={x} y1={y} x2={x + (tx - x) * lineT} y2={y + (ty - y) * lineT} stroke={C.white} strokeWidth={4} strokeLinecap="round" />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: side === 'r' ? tx : undefined,
          right: side === 'l' ? 1080 - tx : undefined,
          top: ty - 50,
          opacity: chipT,
          transform: `scale(${0.85 + 0.15 * chipT})`,
          transformOrigin: side === 'r' ? 'left center' : 'right center',
          background: 'rgba(255,253,246,0.95)',
          borderRadius: 26,
          padding: "12px 24px",
          boxShadow: '0 14px 40px rgba(40,50,30,0.22)',
          fontFamily: FONT,
          whiteSpace: 'nowrap',
        }}
      >
        <div style={{fontWeight: 800, fontSize: 44, color: C.forest, lineHeight: 1.05}}>{label}</div>
        {sub && <div style={{fontWeight: 600, fontSize: 30, color: C.sageDeep, marginTop: 4}}>{sub}</div>}
      </div>
    </>
  );
};
