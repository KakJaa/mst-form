#!/usr/bin/env bash
# Usage: scripts/contact-sheet.sh out/sheet.png 0 40 90 ...   (renders half-res stills and tiles them 3-wide)
set -e
OUT=$1; shift
TMP=out/frames; mkdir -p $TMP; rm -f $TMP/*.png
for f in "$@"; do
  npx remotion still src/index.ts HeartbeatJourney $TMP/f_$(printf %04d $f).png --frame=$f --scale=0.5 --log=error >/dev/null
done
python3 - "$OUT" $TMP <<'PY'
import sys,glob
from PIL import Image, ImageDraw
out,d=sys.argv[1],sys.argv[2]
fs=sorted(glob.glob(d+'/f_*.png'))
ims=[Image.open(f).convert('RGB') for f in fs]
w,h=ims[0].size; cols=3; rows=(len(ims)+cols-1)//cols
o=Image.new('RGB',(w*cols,h*rows),(40,40,40))
for i,(im,f) in enumerate(zip(ims,fs)):
    x,y=(i%cols)*w,(i//cols)*h; o.paste(im,(x,y))
    ImageDraw.Draw(o).text((x+8,y+8),f.split('_')[-1][:-4],fill=(255,255,0))
o.save(out)
PY
