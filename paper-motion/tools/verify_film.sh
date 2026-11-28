#!/usr/bin/env bash
# Verify the full film master and produce QC evidence. Exits non-zero on any spec failure.
set -euo pipefail
F="${1:-out/FROM_TREE_TO_PAPER_full_60s_1080p_MASTER.mp4}"
Q=out/qc_film; mkdir -p "$Q"; fail=0
probe() { ffprobe -v error -select_streams v:0 -show_entries "stream=$1" -of default=nw=1:nk=1 "$F"; }
W=$(probe width); H=$(probe height); PF=$(probe pix_fmt); FR=$(probe r_frame_rate); C=$(probe codec_name)
NB=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of default=nw=1:nk=1 "$F")
DUR=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$F")
A=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels,duration -of default=nw=1 "$F" | tr '\n' ' ')
echo "video: codec=$C ${W}x${H} $PF fps=$FR frames=$NB duration=$DUR"; echo "audio: $A"
[ "$C" = h264 ] && [ "$W$H" = 19201080 ] && [ "$PF" = yuv420p ] && [ "$FR" = 30/1 ] && [ "$NB" = 1800 ] || { echo "FAIL video spec"; fail=1; }
python3 -c "import sys; sys.exit(0 if abs(float('$DUR')-60.0)<1e-3 else 1)" || { echo "FAIL duration"; fail=1; }
echo "$A" | grep -q "codec_name=aac" && echo "$A" | grep -q "sample_rate=48000" && echo "$A" | grep -q "channels=2" || { echo "FAIL audio spec"; fail=1; }
ffmpeg -nostats -v info -i "$F" -map 0:a:0 -af ebur128=peak=true -f null - 2>&1 | sed -n '/Summary/,$p' | grep -E "I:|LRA:|Peak:" | sed 's/^ */ebur128: /'
ffmpeg -v error -i "$F" -vf "signalstats,metadata=print:file=$Q/signalstats.txt" -f null -
python3 - "$Q/signalstats.txt" <<'PY' || fail=1
import re,sys
rows=[];cur={}
for line in open(sys.argv[1]):
    m=re.match(r'frame:(\d+)',line)
    if m:
        if cur: rows.append(cur)
        cur={'n':int(m.group(1))}
    for k in ('YAVG','YMIN','YMAX'):
        m=re.search(r'lavfi\.signalstats\.%s=([\d.]+)'%k,line)
        if m: cur[k]=float(m.group(1))
if cur: rows.append(cur)
bad=[r['n'] for r in rows if r['YMAX']-r['YMIN']<20 or r['YAVG']<16 or r['YAVG']>245]
ya=[r['YAVG'] for r in rows]
print(f"frames_scanned={len(rows)} luma_mean_range={min(ya):.1f}..{max(ya):.1f} blank_or_flat_frames={len(bad)} {bad[:10]}")
sys.exit(1 if bad or len(rows)!=1800 else 0)
PY
for s in 3 9.5 17 24.5 32 39.5 47 53 58.9; do
  ffmpeg -v error -y -ss $s -i "$F" -frames:v 1 "$Q/t${s}s.png"
  ffmpeg -v error -y -ss $s -i "$F" -frames:v 1 -vf scale=390:-2 "$Q/t${s}s_w390.png"
  ffmpeg -v error -y -ss $s -i "$F" -frames:v 1 -vf scale=375:-2 "$Q/t${s}s_w375.png"
done
ffmpeg -v error -y -i "$F" -vf "select='not(mod(n,60))',scale=384:-2,tile=5x6" -frames:v 1 "$Q/FILM_contact_sheet.png"
echo "QC -> $Q"; exit $fail
