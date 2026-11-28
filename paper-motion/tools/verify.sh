#!/usr/bin/env bash
# Verify a sample render and produce QC evidence. Usage: tools/verify.sh <v2.mp4> [v1.mp4] [--audio]
# Exits non-zero if spec checks fail (no hardcoded success flags).
set -euo pipefail
F="$1"; V1="${2:-out/V1_sample_05-06_forming_pressing_SILENT_PREVIEW.mp4}"; WANT_AUDIO="${3:-}"
Q=out/qc_v2; mkdir -p "$Q"
fail=0
probe() { ffprobe -v error -select_streams v:0 -show_entries "stream=$1" -of default=nw=1:nk=1 "$F"; }
W=$(probe width); H=$(probe height); PF=$(probe pix_fmt); FR=$(probe r_frame_rate); CODEC=$(probe codec_name)
NB=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of default=nw=1:nk=1 "$F")
DUR=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$F")
AUD=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$F" | wc -l)
echo "codec=$CODEC size=${W}x${H} pix_fmt=$PF fps=$FR decoded_frames=$NB duration=$DUR audio_streams=$AUD"
[ "$CODEC" = h264 ] || { echo "FAIL codec"; fail=1; }
[ "$W$H" = 19201080 ] || { echo "FAIL resolution"; fail=1; }
[ "$PF" = yuv420p ] || { echo "FAIL pix_fmt"; fail=1; }
[ "$FR" = 30/1 ] || { echo "FAIL fps"; fail=1; }
[ "$NB" = 450 ] || { echo "FAIL frame count"; fail=1; }
python3 -c "import sys; sys.exit(0 if abs(float('$DUR')-15.0)<1e-3 else 1)" || { echo "FAIL duration"; fail=1; }
if [ "$WANT_AUDIO" = "--audio" ]; then
  A=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels,duration -of default=nw=1 "$F" | tr '\n' ' ')
  echo "audio: $A"
  echo "$A" | grep -q "codec_name=aac" || { echo "FAIL audio codec"; fail=1; }
  echo "$A" | grep -q "sample_rate=48000" || { echo "FAIL audio rate"; fail=1; }
  echo "$A" | grep -q "channels=2" || { echo "FAIL audio channels"; fail=1; }
  AD=$(ffprobe -v error -select_streams a:0 -show_entries stream=duration -of default=nw=1:nk=1 "$F")
  python3 -c "import sys; sys.exit(0 if abs(float('$AD')-15.0)<0.03 else 1)" || { echo "FAIL audio duration $AD"; fail=1; }
  ffmpeg -nostats -v info -i "$F" -map 0:a:0 -af ebur128=peak=true -f null - 2>&1 | grep -A12 "Summary:" | grep -E "I:|LRA:|Peak:" | sed 's/^ */ebur128 (decoded AAC): /'
fi
# blank / flat frame scan: per-frame luma mean and std-dev proxy (YMAX-YMIN)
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
sys.exit(1 if bad or len(rows)!=450 else 0)
PY
# sample frames at 0/3/7/8/10/14 s (+ 14.95 s last frame)
for s in 0 3 7 8 10 14 14.95; do
  ffmpeg -v error -y -ss $s -i "$F" -frames:v 1 "$Q/t${s}s.png"
  ffmpeg -v error -y -ss $s -i "$F" -frames:v 1 -vf scale=390:-2 "$Q/t${s}s_w390.png"
  ffmpeg -v error -y -ss $s -i "$F" -frames:v 1 -vf scale=375:-2 "$Q/t${s}s_w375.png"
  if [ -f "$V1" ]; then
    ffmpeg -v error -y -ss $s -i "$V1" -ss $s -i "$F" -filter_complex "[0:v]scale=960:-2[a];[1:v]scale=960:-2[b];[a][b]hstack" -frames:v 1 "$Q/compare_V1_V2_t${s}s.png"
  fi
done
ffmpeg -v error -y -i "$F" -vf "select='not(mod(n,30))',scale=480:-2,tile=4x4" -frames:v 1 "$Q/V2_contact_sheet.png"
echo "QC images -> $Q"
exit $fail
