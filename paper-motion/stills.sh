#!/usr/bin/env bash
# Render inspection stills: ./stills.sh 0 60 150 ...
set -e
B=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell
mkdir -p out/stills
for f in "$@"; do
  npx remotion still src/index.ts ${COMP:-SampleFormingPressingV2} "out/stills/${PREFIX:-v2_}f$(printf %03d $f).png" --frame=$f --gl=angle --browser-executable=$B --log=error
done
