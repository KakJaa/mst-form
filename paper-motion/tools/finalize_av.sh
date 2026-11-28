#!/usr/bin/env bash
# Mux the rendered picture with the mastered mix -> full-res master + smaller mobile review copy.
set -euo pipefail
RAW=out/v2_raw.mp4; MIX=out/audio/mix.wav
MASTER=out/V2_REVIEW_AV_sample_05-06_forming_pressing_1080p_MASTER.mp4
MOBILE=out/V2_REVIEW_AV_sample_05-06_forming_pressing_720p_MOBILE.mp4
ffmpeg -v error -y -i "$RAW" -i "$MIX" -map 0:v:0 -map 1:a:0 \
  -vf "scale=in_range=full:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 18 -profile:v high \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -shortest -movflags +faststart "$MASTER"
ffmpeg -v error -y -i "$MASTER" -vf "scale=1280:720:flags=lanczos" -c:v libx264 -preset slow -crf 23 -profile:v high \
  -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 160k -ar 48000 -ac 2 -t 15 -movflags +faststart "$MOBILE"
ls -la "$MASTER" "$MOBILE"
