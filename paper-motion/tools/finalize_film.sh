#!/usr/bin/env bash
# Mux the rendered film with the mastered mix -> 1080p master + separate 720p mobile review copy.
set -euo pipefail
RAW=out/film_raw.mp4; MIX=out/audio_film/mix.wav
MASTER=out/FROM_TREE_TO_PAPER_full_60s_1080p_MASTER.mp4
MOBILE=out/FROM_TREE_TO_PAPER_full_60s_720p_MOBILE.mp4
ffmpeg -v error -y -i "$RAW" -i "$MIX" -map 0:v:0 -map 1:a:0 \
  -vf "scale=in_range=full:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 18 -profile:v high \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -t 60 -movflags +faststart "$MASTER"
ffmpeg -v error -y -i "$MASTER" -vf "scale=1280:720:flags=lanczos" -c:v libx264 -preset slow -crf 23 -profile:v high \
  -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 160k -ar 48000 -ac 2 -t 60 -movflags +faststart "$MOBILE"
ls -la "$MASTER" "$MOBILE"
