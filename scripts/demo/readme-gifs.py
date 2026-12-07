"""README GIFs from readme-shots.mjs recordings, 2026-12-06.
usage: python3 scripts/demo/readme-gifs.py <rawDir> <outDir> [name ...]
Each recording (frames already cropped to its clip, drawn at 2x) is downscaled to WIDTH, resampled to FPS at the frames' real
timing, given a short cross-fade from the last frame back to the first so the loop has no jump, and written with
ffmpeg's palettegen/paletteuse. Stills (<rawDir>/*.png) are downscaled the same way and saved as PNG.
"""
import json, os, subprocess, sys, tempfile
from PIL import Image

FPS = 15
# Output width per picture (px); the rest are 460, a card's width at about 1.2×.
WIDTH = {"default": 460, "hero": 1320, "week": 1320, "library": 1100, "calendar": 560}
FADE = 0.45  # seconds of cross-fade back to the first frame


def gif(raw, out, name, width):
    meta = json.load(open(f"{raw}/{name}/frames.json"))
    c = meta["clip"]
    frames = [(f["t"] / 1000, f["f"]) for f in meta["frames"]]
    end = meta["end"] / 1000
    h = round(width * c["height"] / c["width"])
    cache = {}

    def at(t):
        f = frames[0][1]
        for ft, fn in frames:
            if ft <= t:
                f = fn
            else:
                break
        if f not in cache:
            cache[f] = Image.open(f"{raw}/{name}/{f}").convert("RGB").resize((width, h), Image.LANCZOS)
        return cache[f]

    seq = [at(i / FPS) for i in range(int(end * FPS))]
    first, last = seq[0], seq[-1]
    n = int(FADE * FPS)
    seq += [Image.blend(last, first, (k + 1) / (n + 1)) for k in range(n)]
    with tempfile.TemporaryDirectory() as tmp:
        for i, im in enumerate(seq):
            im.save(f"{tmp}/{i:05d}.png")
        dst = f"{out}/{name}.gif"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{tmp}/%05d.png", "-vf",
                        "split[a][b];[a]palettegen=max_colors=128:stats_mode=diff:reserve_transparent=0[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
                        "-loop", "0", dst], check=True)
    print(f"{name}.gif {width}x{h} {len(seq)} frames {os.path.getsize(dst) / 1e6:.2f} MB")


def still(raw, out, name, width):
    im = Image.open(f"{raw}/{name}.png").convert("RGB")
    im = im.resize((width, round(width * im.size[1] / im.size[0])), Image.LANCZOS)
    im.save(f"{out}/{name}.png", optimize=True)
    print(f"{name}.png {im.size[0]}x{im.size[1]} {os.path.getsize(f'{out}/{name}.png') / 1e6:.2f} MB")


if __name__ == "__main__":
    raw, out = sys.argv[1], sys.argv[2]
    only = set(sys.argv[3:])
    os.makedirs(out, exist_ok=True)
    for e in sorted(os.listdir(raw)):
        name = e[:-4] if e.endswith(".png") else e
        if only and name not in only:
            continue
        w = WIDTH.get(name, WIDTH["default"])
        if os.path.isdir(f"{raw}/{e}") and os.path.exists(f"{raw}/{e}/frames.json"):
            gif(raw, out, e, w)
        elif e.endswith(".png"):
            still(raw, out, name, w)
