# Joins pieces of the recorded takes into one silent footage file for the HyperFrames edit.
# usage: python3 scripts/demo/cut.py <takes-dir> <full|short> <out.mp4>
# <takes-dir> holds take1/take.mp4 (switch on, Gemini cut) and take3/take.mp4 (edits and practice on the #68 move list,
# from the remembered cut), made by rec.mjs + assemble.py. take2 was the same edits on the older list.
import subprocess, sys
TAKES, WHICH, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
# (take, in, out, speed): seconds on each take's own clock
CUTS = {
  "full": [
    (1, 1.0, 6.0, 1),     # the problem: the class plays
    (1, 6.0, 10.6, 1),    # the switch, Reading
    (1, 10.6, 18.6, 4),   # Cutting while Gemini watches (shown 4x)
    (1, 18.6, 23.0, 1),   # Ready: 17 named moves
    (3, 8.5, 14.6, 1),    # the list opens
    (3, 14.6, 21.3, 1),   # drag a row (pressed on its name) to first place
    (3, 21.3, 28.6, 1.4), # duplicate
    (3, 28.6, 35.8, 1.4), # remove
    (3, 35.8, 47.4, 1.4), # 0.85x
    (3, 47.5, 56.5, 1),   # play my version from the top
    (3, 57.6, 65.5, 1),   # Next: the slowed move at 0.85x
  ],
  "short": [
    (1, 3.5, 6.0, 1),
    (1, 7.4, 10.6, 1),
    (1, 10.6, 18.6, 8),
    (1, 18.6, 21.0, 1),
    (3, 14.4, 20.9, 1.5),
    (3, 35.8, 47.4, 1.8),
    (3, 48.6, 55.0, 1.2),
    (3, 58.6, 63.5, 1.2),
  ],
}[WHICH]
inputs = []; parts = []
for i, (take, a, b, sp) in enumerate(CUTS):
  inputs += ["-ss", f"{a}", "-to", f"{b}", "-i", f"{TAKES}/take{take}/take.mp4"]
  parts.append(f"[{i}:v]setpts=(PTS-STARTPTS)/{sp},fps=30,settb=1/30[v{i}]")
fc = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(len(CUTS))) + f"concat=n={len(CUTS)}:v=1:a=0,format=yuv420p[out]"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", fc, "-map", "[out]", "-c:v", "libx264", "-crf", "17", "-preset", "medium", OUT], check=True)
t = 0
for take, a, b, sp in CUTS:
  d = (b - a) / sp; print(f"take{take} {a:5.1f}-{b:5.1f} x{sp}  ->  {t:6.2f}-{t + d:6.2f}"); t += d
print("total", round(t, 2))
