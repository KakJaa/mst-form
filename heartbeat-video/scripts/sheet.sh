#!/usr/bin/env bash
# Usage: scripts/sheet.sh <CompositionId> <out.png> <cols> frame frame ...
set -e
COMP=$1; OUT=$2; COLS=$3; shift 3
TMP=out/frames_$COMP; mkdir -p $TMP; rm -f $TMP/*.png
for f in "$@"; do npx remotion still src/index.ts $COMP $TMP/f_$(printf %04d $f).png --frame=$f --scale=0.5 --log=error >/dev/null; done
python3 - "$OUT" $TMP $COLS <<'PY'
import sys,glob
from PIL import Image, ImageDraw
out,d,cols=sys.argv[1],sys.argv[2],int(sys.argv[3])
fs=sorted(glob.glob(d+'/f_*.png')); ims=[Image.open(f).convert('RGB') for f in fs]
w,h=ims[0].size; rows=(len(ims)+cols-1)//cols
o=Image.new('RGB',(w*cols,h*rows),(60,60,60))
for i,(im,f) in enumerate(zip(ims,fs)):
    x,y=(i%cols)*w,(i//cols)*h; o.paste(im,(x,y)); ImageDraw.Draw(o).text((x+8,y+8),f.split('_')[-1][:-4],fill=(255,0,255))
o.save(out)
PY
