/**
 * Interactive preview (not part of the rendered MP4): play / pause / replay, timeline scrubber
 * with scene markers, scene navigation, fullscreen, mute and caption toggle.
 */
import {Player, type PlayerRef} from '@remotion/player';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import manifest from '../src/assets/manifest.json';
import {SCENES, TOTAL_FRAMES} from '../src/timeline';
import {HeartbeatJourney} from '../src/Video';
import '../src/v2/fontsV2';
import {HeartbeatJourneyV2} from '../src/v2/V2Film';

const FPS = 30;
const css = `
:root{--bg:#081525;--panel:#0f2235;--line:#19354A;--text:#E8F3FA;--dim:#8fa7ba;--gold:#E9B85D}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font-family:Inter,system-ui,sans-serif}
.wrap{max-width:1280px;margin:0 auto;padding:20px 16px 40px}
h1{font-weight:400;font-size:22px;margin:0 0 4px}.sub{color:var(--dim);font-size:13px;margin-bottom:14px}
.stage{border-radius:10px;overflow:hidden;border:1px solid var(--line);background:#000}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
button{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:7px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer}
button:hover{border-color:var(--gold)}button.on{border-color:var(--gold);color:var(--gold)}
.time{font-family:"IBM Plex Mono",monospace;font-size:13px;color:var(--dim);margin-left:auto}
.track{position:relative;margin-top:14px;height:34px}
.track input{width:100%;margin:0;accent-color:#E9B85D}
.marks{position:relative;height:16px}
.mark{position:absolute;top:0;font-size:10px;color:var(--dim);border-left:1px solid var(--line);padding-left:3px;white-space:nowrap}
.scenes{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin-top:16px}
.scenes button{text-align:left;line-height:1.3}.scenes button small{display:block;color:var(--dim);font-size:11px}
.note{margin-top:16px;color:var(--dim);font-size:12px;line-height:1.5}
`;

const App: React.FC = () => {
  const ref = useRef<PlayerRef>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [v2, setV2] = useState(true);

  useEffect(() => {
    const p = ref.current;
    if (!p) return;
    const onFrame = (e: {detail: {frame: number}}) => setFrame(e.detail.frame);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    p.addEventListener('frameupdate', onFrame);
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    p.addEventListener('ended', onPause);
    return () => {
      p.removeEventListener('frameupdate', onFrame);
      p.removeEventListener('play', onPlay);
      p.removeEventListener('pause', onPause);
      p.removeEventListener('ended', onPause);
    };
  }, []);

  const seek = useCallback((f: number) => {
    ref.current?.seekTo(f);
    setFrame(f);
  }, []);
  const toggleMute = () => {
    if (!ref.current) return;
    if (muted) ref.current.unmute();
    else ref.current.mute();
    setMuted(!muted);
  };
  const cur = SCENES.find((s) => frame >= s.from && frame <= s.to) ?? SCENES[0];
  const t = (f: number) => `${String(Math.floor(f / FPS / 60)).padStart(1, '0')}:${String(Math.floor(f / FPS) % 60).padStart(2, '0')}.${String(f % FPS).padStart(2, '0')}`;
  const missingArt = Object.entries(manifest.art).filter(([, v]) => !v).map(([k]) => k);
  const missingVo = Object.values(manifest.vo).filter((v) => !v).length;

  return (
    <div className="wrap">
      <style>{css}</style>
      <h1>The Journey of a Heartbeat — preview ({v2 ? 'V2' : 'V1'})</h1>
      <div className="sub">1920×1080 · 30 fps · {TOTAL_FRAMES} frames · now: {String(SCENES.indexOf(cur) + 1).padStart(2, '0')} {cur.title}</div>
      <div className="stage">
        <Player
          ref={ref}
          key={v2 ? 'v2' : 'v1'}
          component={v2 ? HeartbeatJourneyV2 : HeartbeatJourney}
          inputProps={{showCaptions: captions}}
          durationInFrames={TOTAL_FRAMES}
          fps={FPS}
          compositionWidth={1920}
          compositionHeight={1080}
          style={{width: '100%', aspectRatio: '16 / 9'}}
          acknowledgeRemotionLicense
          clickToPlay
        />
      </div>
      <div className="track">
        <input
          type="range"
          min={0}
          max={TOTAL_FRAMES - 1}
          value={frame}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Timeline"
        />
        <div className="marks">
          {SCENES.map((s, i) => (
            <span key={s.id} className="mark" style={{left: `${(s.from / TOTAL_FRAMES) * 100}%`}}>
              {String(i + 1).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>
      <div className="bar">
        <button onClick={() => (playing ? ref.current?.pause() : ref.current?.play())}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => { seek(0); ref.current?.play(); }}>Replay</button>
        <button onClick={toggleMute} className={muted ? 'on' : ''}>{muted ? 'Unmute' : 'Mute'}</button>
        <button onClick={() => setCaptions(!captions)} className={captions ? 'on' : ''}>Captions</button>
        <button onClick={() => ref.current?.requestFullscreen()}>Fullscreen</button>
        <button onClick={() => setV2(!v2)} className={v2 ? 'on' : ''}>{v2 ? 'Showing V2' : 'Showing V1'}</button>
        <button onClick={() => seek(Math.max(0, frame - 1))}>◀ frame</button>
        <button onClick={() => seek(Math.min(TOTAL_FRAMES - 1, frame + 1))}>frame ▶</button>
        <span className="time">{t(frame)} / {t(TOTAL_FRAMES)} · frame {frame}</span>
      </div>
      <div className="scenes">
        {SCENES.map((s, i) => (
          <button key={s.id} className={s.id === cur.id ? 'on' : ''} onClick={() => seek(s.from)}>
            {String(i + 1).padStart(2, '0')} · {s.title}
            <small>{(s.from / FPS).toFixed(0)}–{((s.to + 1) / FPS).toFixed(0)} s · frames {s.from}–{s.to}</small>
          </button>
        ))}
      </div>
      <div className="note">
        Procedural stand-ins in use for: {missingArt.join(', ') || 'none'}. Voice-over: {missingVo} of 7 scene slots empty — captions show the
        draft narration. Controls belong to this preview only and are not rendered into the MP4.
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(<App />);
