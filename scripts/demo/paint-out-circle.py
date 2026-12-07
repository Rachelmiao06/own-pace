# Paints the class's own countdown circle out of the walkthrough footage (used by scripts/demo/paint-out-circle.sh).
# A clean plate of the static corner (from a REST frame) is blended over the circle, matched in brightness to
# the ring just outside it, frame by frame.  usage: ffmpeg ... rawvideo rgb24 540x540 | python3 paint-out-circle.py plate.png | ffmpeg ...
import sys, numpy as np
from PIL import Image
W=H=540; C=270; R=226
plate=np.asarray(Image.open(sys.argv[1]).convert('RGB').crop((1750,74,1750+W,74+H))).astype(np.float32)
yy,xx=np.mgrid[0:H,0:W]; d=np.hypot(xx-C,yy-C)
alpha=np.clip((R+14-d)/28.0,0,1)[...,None]          # soft edge from R-14 to R+14
ann=(d>R+16)&(d<R+30)                                # just outside the patch: what the frame looks like now
pm=plate[ann].mean(0)
inp=sys.stdin.buffer; out=sys.stdout.buffer; n=W*H*3
while True:
    b=inp.read(n)
    if len(b)<n: break
    f=np.frombuffer(b,np.uint8).reshape(H,W,3).astype(np.float32)
    off=f[ann].mean(0)-pm
    p=np.clip(plate+off,0,255)
    o=f*(1-alpha)+p*alpha
    out.write(o.astype(np.uint8).tobytes())
