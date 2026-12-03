import json,sys,subprocess,os
d=sys.argv[1]; fr=json.load(open(f"{d}/frames.json")); marks=json.load(open(f"{d}/marks.json"))
fr.sort(key=lambda f:f["n"])
with open(f"{d}/list.txt","w") as o:
  for i,f in enumerate(fr):
    dur = (fr[i+1]["ts"]-f["ts"]) if i+1<len(fr) else 0.033
    o.write(f"file 'f/{f['n']:05d}.jpg'\nduration {max(dur,0.001):.4f}\n")
  o.write(f"file 'f/{fr[-1]['n']:05d}.jpg'\n")
# record offset between first frame ts and the "start" mark is ~0
subprocess.run(["ffmpeg","-y","-loglevel","error","-f","concat","-safe","0","-i",f"{d}/list.txt","-vf","fps=30,format=yuv420p","-c:v","libx264","-crf","14","-preset","medium",f"{d}/take.mp4"],check=True)
print("ok", fr[-1]["ts"]-fr[0]["ts"])
