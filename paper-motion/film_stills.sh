#!/usr/bin/env bash
# Inspection stills of the full film at GLOBAL frames: ./film_stills.sh 0 90 179 ...
set -e
B=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell
mkdir -p out/film_stills
for f in "$@"; do
  npx remotion still src/index.ts FullFilm "out/film_stills/g$(printf %04d $f).png" --frame=$f --gl=angle --timeout=300000 --browser-executable=$B --log=error
done
