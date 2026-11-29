"""Procedurally synthesised (original, royalty-free) music bed + SFX for the ad.
Run: python scripts_audio.py <out_dir>"""
import sys, os, numpy as np, soundfile as sf
from scipy import signal
SR = 44100
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)
def t_(d): return np.arange(int(SR*d))/SR
def env(n, a=0.01, r=0.3, d=None):
    e = np.ones(n); na = max(1,int(a*SR)); e[:na] = np.linspace(0,1,na)
    nr = min(n, int(r*SR)); e[-nr:] *= np.linspace(1,0,nr)**2
    return e
def lp(x, fc, o=2): b,a = signal.butter(o, fc/(SR/2), 'low'); return signal.lfilter(b,a,x)
def hp(x, fc, o=2): b,a = signal.butter(o, fc/(SR/2), 'high'); return signal.lfilter(b,a,x)
def bp(x, lo, hi, o=2): b,a = signal.butter(o, [lo/(SR/2), hi/(SR/2)], 'band'); return signal.lfilter(b,a,x)
def norm(x, peak=0.9): return x/ (np.max(np.abs(x))+1e-9) * peak
def save(name, x, stereo_w=0.0):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        d = int(0.011*SR)
        r = np.concatenate([np.zeros(d), x[:-d]]) if stereo_w>0 else x
        x = np.stack([x*(1-stereo_w*0.3) + r*stereo_w*0.3, x*(1-stereo_w*0.3)+np.roll(x,d//2)*stereo_w*0.3],1)
    sf.write(os.path.join(out, name), x.astype(np.float32), SR)
def midi(m): return 440*2**((m-69)/12)

# ---------------- MUSIC ----------------
BPM = 92; beat = 60/BPM; DUR = 31.5
N = int(SR*DUR); L = np.zeros(N); Rr = np.zeros(N)
def add(buf, x, t0, gain=1.0):
    i = int(t0*SR); j = min(len(buf), i+len(x));
    if i < len(buf): buf[i:j] += x[:j-i]*gain
chords = [[53,57,60,64,67],[50,57,60,64,65],[46,53,57,62,65],[48,55,60,62,64]]  # Fmaj9, Dm9(ish), Bbmaj7, C6/9
bass_roots = [41,38,34,36]
INTRO = 4.0
bar = 4*beat
nbars = int(DUR/bar)+1
for b in range(nbars):
    t0 = b*bar; ch = chords[b%4]
    # pad
    tt = t_(bar+0.6)
    pad = sum(np.sin(2*np.pi*midi(m)*tt + 0.3*np.sin(2*np.pi*0.3*tt))*0.5 + 0.18*np.sin(2*np.pi*midi(m)*2.003*tt) for m in ch)
    pad = lp(pad, 1800 if t0 >= INTRO else 700) * env(len(tt), 0.35, 0.6) * 0.05
    add(L, pad, t0); add(Rr, pad, t0+0.004)
    if t0 + bar <= INTRO - 0.01:
        continue
    # electric-piano arpeggio (FM)
    pat = [0,2,4,3,1,3,4,2]
    for k in range(8):
        st = t0 + k*beat/2
        if st < INTRO: continue
        m = ch[pat[k]] + 12
        d = 0.9; tt = t_(d); fc = midi(m)
        idx = 1.6*np.exp(-tt*6)
        x = np.sin(2*np.pi*fc*tt + idx*np.sin(2*np.pi*fc*tt)) * np.exp(-tt*3.2)
        x *= env(len(tt), 0.003, 0.2)
        pan = 0.5 + 0.35*np.sin(k*1.3)
        g = 0.07 * (1.0 if k%2==0 else 0.75)
        add(L, x, st, g*(1-pan)*1.4); add(Rr, x, st, g*pan*1.4)
    # bass
    for k,(off,ln) in enumerate([(0,1.4),(2,0.9),(3.5,0.45)]):
        st = t0+off*beat
        if st < INTRO: continue
        tt = t_(ln*beat+0.1); fc = midi(bass_roots[b%4])
        x = (np.sin(2*np.pi*fc*tt) + 0.25*np.sin(4*np.pi*fc*tt)) * env(len(tt), 0.008, 0.12)
        add(L, x, st, 0.16); add(Rr, x, st, 0.16)
    # drums
    for k in range(4):
        st = t0 + k*beat
        if st < INTRO: continue
        if k in (0,2):
            tt = t_(0.35); f = 110*np.exp(-tt*18)+45
            kick = np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt*9)
            add(L, kick, st, 0.26); add(Rr, kick, st, 0.26)
        if k in (1,3):
            tt = t_(0.25); sn = bp(rng.standard_normal(len(tt)), 900, 5000)*np.exp(-tt*22)
            add(L, sn, st, 0.05); add(Rr, sn, st+0.003, 0.05)
        for h in range(2):
            hs = st + h*beat/2 + (0.018 if h else 0)
            tt = t_(0.06); hat = hp(rng.standard_normal(len(tt)), 7000)*np.exp(-tt*60)
            add(L, hat, hs, 0.035 if h else 0.025); add(Rr, hat, hs, 0.025 if h else 0.035)
# intro tension: soft ticking clock-like pluck + filtered riser
for k in range(int(INTRO/(beat/2))):
    st = k*beat/2; tt = t_(0.15)
    x = np.sin(2*np.pi*midi(77 if k%2 else 72)*tt)*np.exp(-tt*30)
    add(L, x, st, 0.05); add(Rr, x, st+0.01, 0.05)
tt = t_(INTRO); riser = bp(rng.standard_normal(len(tt)), 300, 3000)*np.linspace(0,1,len(tt))**3*0.12
add(L, riser, 0); add(Rr, riser, 0.002)
# final ring chord + fade
fade = np.ones(N); nf = int(1.8*SR); fade[-nf:] = np.linspace(1,0,nf)**1.5
L *= fade; Rr *= fade
mix = np.stack([L, Rr], 1)
# gentle reverb-ish: add delayed, lowpassed copies
for dly, g in [(0.083,0.18),(0.131,0.14),(0.197,0.1),(0.29,0.07)]:
    d = int(dly*SR); wet = np.zeros_like(mix); wet[d:] = mix[:-d]*g
    mix += np.stack([lp(wet[:,1],3500), lp(wet[:,0],3500)],1)
mix = np.tanh(mix*1.4)/1.4
sf.write(os.path.join(out,'music.wav'), (norm(mix,0.8)).astype(np.float32), SR)

# ---------------- SFX ----------------
def noise(d): return rng.standard_normal(int(SR*d))
# whoosh
tt = t_(0.7); w = noise(0.7); sweep = np.zeros_like(w)
fcs = 300 + 3000*np.sin(np.pi*tt/0.7)**2
for i in range(0, len(w), 512):
    seg = w[i:i+1024]; f0 = fcs[min(i, len(fcs)-1)]
    sweep[i:i+len(seg)] += bp(seg, max(80,f0*0.5), min(18000,f0*1.6))[:len(seg)]*np.hanning(len(seg))
save('whoosh.wav', norm(sweep*np.sin(np.pi*tt/0.7)**1.5, 0.7), 1)
# metal clank (pots)
def clank(seed, base):
    r = np.random.default_rng(seed); tt = t_(1.2)
    parts = sum(np.sin(2*np.pi*base*m*tt + r.random()*6)*np.exp(-tt*(3+m*1.5))*(1/m) for m in [1,2.76,5.4,8.93,13.3])
    hit = hp(r.standard_normal(len(tt)),2000)*np.exp(-tt*60)*0.5
    thud = np.sin(2*np.pi*70*tt)*np.exp(-tt*25)
    return norm(parts*0.6 + hit + thud*0.7, 0.8)
for i,b in enumerate([320, 410, 260, 520, 360, 290]):
    save(f'clank{i}.wav', clank(i+11, b), 0.6)
# ceramic/glass lid lift: soft clink + air
tt = t_(1.0)
clink = sum(np.sin(2*np.pi*f*tt)*np.exp(-tt*k) for f,k in [(2350,9),(3720,12),(5150,16)])
air = bp(noise(1.0), 400, 2500)*np.exp(-((tt-0.35)/0.25)**2)*0.4
save('lid.wav', norm(clink*0.5 + air, 0.7), 1)
# soft pop for labels
tt = t_(0.18); f = 500 + 700*np.exp(-tt*30)
save('pop.wav', norm(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt*28), 0.6))
# knob click (detent)
tt = t_(0.08)
save('click.wav', norm(hp(noise(0.08), 1500)*np.exp(-tt*120) + np.sin(2*np.pi*1800*tt)*np.exp(-tt*90)*0.5, 0.7))
# sizzle (frying) 3s
d=3.0; tt=t_(d); base = hp(noise(d), 3000)*0.25
crack = np.zeros_like(tt)
for _ in range(900):
    i = rng.integers(0, len(tt)-400); a = rng.random()**3
    crack[i:i+400] += hp(rng.standard_normal(400),2500)*np.exp(-np.arange(400)/40)*a
s_ = base*(0.6+0.4*np.sin(2*np.pi*0.7*tt)**2) + crack
save('sizzle.wav', norm(lp(s_, 12000)*env(len(tt),0.05,0.4), 0.6), 1)
# stir-fry: sizzle + spatula scrapes
scr = np.zeros_like(tt)
for k in range(5):
    st = int((0.2+k*0.55)*SR); n = int(0.35*SR)
    seg = bp(rng.standard_normal(n), 600, 3500)*np.hanning(n)
    scr[st:st+n] += seg*0.6
save('stirfry.wav', norm(s_*0.8 + scr, 0.65), 1)
# steam hiss
hs = bp(noise(d), 2500, 9000)*(0.6+0.4*np.sin(2*np.pi*0.4*tt+1))
save('steam.wav', norm(hs*env(len(tt),0.3,0.8), 0.45), 1)
# boiling bubbles
bub = np.zeros_like(tt)
for _ in range(260):
    i = rng.integers(0, len(tt)-3000); f0 = 300+rng.random()*900; n=int(0.03*SR+rng.random()*0.03*SR)
    tb = np.arange(n)/SR; fb = f0*(1+tb*25)
    bub[i:i+n] += np.sin(2*np.pi*np.cumsum(fb)/SR)*np.exp(-tb*60)*(0.3+rng.random())
save('boil.wav', norm(lp(bub,4000) + bp(noise(d),200,800)*0.05, 0.55), 1)
# splash
tt=t_(0.8); sp = bp(noise(0.8), 500, 6000)*np.exp(-tt*7)
save('splash.wav', norm(sp, 0.6), 1)
# soft landing thud
tt=t_(0.5); save('thud.wav', norm(np.sin(2*np.pi*(60+40*np.exp(-tt*20))*tt)*np.exp(-tt*10) + lp(noise(0.5),400)*np.exp(-tt*30)*0.3, 0.7))
# sparkle chime (CTA)
tt=t_(1.6); ch=np.zeros_like(tt)
for k,m in enumerate([84,88,91,96]):
    st=int(k*0.07*SR); tk=np.arange(len(tt)-st)/SR
    ch[st:] += np.sin(2*np.pi*midi(m)*tk)*np.exp(-tk*3.5)
save('chime.wav', norm(ch, 0.5), 1)
# egg crack
tt=t_(0.25); save('crack.wav', norm(hp(noise(0.25),1200)*(np.exp(-tt*80)+0.6*np.exp(-np.maximum(0,tt-0.07)*90)*(tt>0.07)), 0.6))
print('ok')
