"""Builds compositions/desk.html for the FlowQ demo from one recorded take.

usage: python3 build.py <take-dir>
  <take-dir> holds yt/frames.json and cursor.json from scripts/demo/rec-doron.mjs.

What it writes:
- the shots: one <video> per segment of SEGS (source range, speed), each fading in over the one before;
- the cursor: the logged mouse path mapped onto the edit's timeline, smoothed with a spring (as Screen Studio
  does), drawn larger than life, with a soft bounce and ring on every press;
- the camera: hand-placed targets (CAM) eased between by a critically damped spring, so it never jumps;
- the headline column: a few short words per beat (HEAD), the active line dark, the others quiet.
Re-run it after changing SEGS, CAM or HEAD; the edit's file is generated, not hand-edited.
"""
import json, math, sys

FPS = 60
PAGE_W, PAGE_H, BAR = 1600, 900, 56  # page px; the drawn browser toolbar is BAR page px tall
CONTENT_H = PAGE_H + BAR
K = 1.0  # page px -> screen px at zoom 1 (window 1600 wide)
WIN_X, WIN_W = 160, 1600
WIN_H = round(CONTENT_H * K, 1)
WIN_Y = round((1080 - WIN_H) / 2, 1)
ICON = (1530, -28)  # where the toolbar's FlowQ icon is drawn (page px; logged at y -18, scaled)

# (id, file, source start, source end, speed)
SEGS = [
    ("hunt", "yt", 5.8, 12.6, 1.4),
    ("icon", "yt", 14.8, 19.6, 1.0),
    ("jump", "yt", 24.6, 28.2, 1.2),
    ("editopen", "yt", 34.4, 36.0, 1.3),
    ("drag", "yt", 38.2, 44.8, 1.4),
    ("rowopen", "yt", 46.9, 48.4, 1.3),
    ("speed", "yt", 49.7, 53.4, 1.3),
    ("dup", "yt", 54.8, 57.4, 1.2),
    ("skip", "yt", 58.4, 62.8, 1.4),
    ("done", "yt", 64.8, 66.2, 1.3),
    ("play", "yt", 68.0, 70.2, 1.0),
    ("prefs", "yt", 73.9, 75.1, 1.3),
    ("mirror", "yt", 77.2, 80.2, 1.0),
    ("count", "yt", 85.2, 88.2, 1.0),
    ("save", "yt", 93.2, 95.6, 1.2),
    ("sched", "yt", 98.4, 99.8, 1.3),
    ("nextwk", "yt", 101.8, 102.9, 1.3),
    ("sat", "yt", 105.3, 107.5, 1.2),
    ("view", "yt", 110.2, 111.0, 1.2),
    ("week", "week", 0.5, 4.5, 1.0),
]
XFADE = 0.15

# Camera targets: (edit time, zoom, focus x, focus y in page px). The spring eases between them.
CAM = [
    (0.0, 1.0, 800, 450),
    (0.7, 1.75, 300, 580),
    (4.5, 1.9, 1380, 70),
    (6.9, 1.45, 1320, 330),
    (9.4, 1.3, 1080, 430),
    (12.4, 2.05, 1400, 440),
    (14.0, 2.2, 1395, 450),
    (18.4, 2.2, 1400, 520),
    (24.6, 2.2, 1400, 580),
    (27.8, 1.75, 1380, 450),
    (29.9, 1.15, 900, 430),
    (31.0, 1.4, 1260, 220),
    (32.4, 1.15, 880, 420),
    (34.8, 2.6, 1420, 235),
    (37.8, 2.0, 1385, 380),
    (40.0, 2.2, 1410, 255),
    (44.4, 1.0, 800, 450),
    (45.4, 1.7, 925, 285),
]
# Focus: the card stays sharp and lifted while the rest of the page blurs and fades. (from, to) in edit time.
FOCUS = [(12.66, 28.99), (35.11, 44.54)]
CARD = (1222, 71, 1586, 886)  # the card on the page (left, top, right, bottom), page px
GRADE = '{"preset":null,"intensity":1,"effects":{"blur":0.5}}'
CAM_OMEGA = 5.2  # rad/s: settles in about a second
CUR_OMEGA = 20.0
CUR_ZETA = 0.9

# Headline beats: (start, end, label, lines, [(line index, active from, active to)] or None)
HEAD_UNUSED = [
    (0.15, 4.75, "", ["Love the workout.", "Not the scrubbing."], [(0, 0.15, 99), (1, 1.5, 99)]),
    (4.95, 9.55, "FlowQ", ["One click.", "Every move, found."], [(0, 4.95, 99), (1, 6.9, 99)]),
    (9.75, 12.55, "", ["Jump to any move."], None),
    (12.75, 27.8, "Make it yours", ["Move it earlier", "Slow it down", "Do it again", "Skip it"],
     [(0, 12.75, 18.6), (1, 18.6, 22.6), (2, 22.6, 24.77), (3, 24.77, 99)]),
    (28.0, 38.0, "Follow along", ["Play your version", "Mirror the coach", "See what’s left"],
     [(0, 28.0, 31.19), (1, 31.19, 35.11), (2, 35.11, 99)]),
    (38.2, 48.4, "", ["Save it.", "Put it on your week."], [(0, 38.2, 99), (1, 40.1, 99)]),
]


def timeline():
    out, t = [], 0.0
    for sid, f, a, b, r in SEGS:
        d = (b - a) / r
        out.append(dict(id=sid, file=f, src=a, srcEnd=b, rate=r, start=t, dur=d))
        t += d
    return out, t


def main(take):
    tl, total = timeline()
    fr = json.load(open(f"{take}/yt/frames.json"))
    t0 = fr[0]["ts"]
    log = json.load(open(f"{take}/cursor.json"))
    for e in log:
        e["s"] = e["t"] - t0
        if e["y"] < 0:
            e["y"] = e["y"] * (-ICON[1] / 18)

    def raw_at(s):
        # last logged position at or before source time s
        lo, hi = 0, len(log) - 1
        if s <= log[0]["s"]:
            return log[0]["x"], log[0]["y"]
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if log[mid]["s"] <= s:
                lo = mid
            else:
                hi = mid - 1
        a = log[lo]
        b = log[min(lo + 1, len(log) - 1)]
        if b["s"] > a["s"] and b["e"] == "mouseMoved":
            k = min(1, max(0, (s - a["s"]) / (b["s"] - a["s"])))
            return a["x"] + (b["x"] - a["x"]) * k, a["y"] + (b["y"] - a["y"]) * k
        return a["x"], a["y"]

    def out_to_src(t):
        for g in tl:
            if g["start"] <= t < g["start"] + g["dur"]:
                return g["file"], g["src"] + (t - g["start"]) * g["rate"]
        g = tl[-1]
        return g["file"], g["srcEnd"]

    n = int(math.ceil(total * FPS)) + 1
    dt = 1 / FPS
    # cursor: spring toward the raw path (sub-stepped)
    cur = []
    x, y = raw_at(tl[0]["src"])
    vx = vy = 0.0
    sub = 8
    for i in range(n):
        t = i * dt
        f, s = out_to_src(t)
        if f == "yt":
            tx, ty = raw_at(s)
        else:
            tx, ty = x, y
        for _ in range(sub):
            h = dt / sub
            ax = CUR_OMEGA**2 * (tx - x) - 2 * CUR_ZETA * CUR_OMEGA * vx
            ay = CUR_OMEGA**2 * (ty - y) - 2 * CUR_ZETA * CUR_OMEGA * vy
            vx += ax * h
            vy += ay * h
            x += vx * h
            y += vy * h
        cur.append((round(x, 1), round(y, 1)))
    presses = []
    for e in log:
        if e["e"] != "mousePressed":
            continue
        for g in tl:
            if g["file"] == "yt" and g["src"] <= e["s"] < g["srcEnd"]:
                presses.append(round(g["start"] + (e["s"] - g["src"]) / g["rate"], 3))
    # camera: critically damped spring toward the current target (zoom in log space)
    cam = []
    z, fx, fy = CAM[0][1], CAM[0][2], CAM[0][3]
    lz = math.log(z)
    vz = vfx = vfy = 0.0
    for i in range(n):
        t = i * dt
        tgt = [c for c in CAM if c[0] <= t][-1]
        tz, tfx, tfy = math.log(tgt[1]), tgt[2], tgt[3]
        for _ in range(sub):
            h = dt / sub
            w = CAM_OMEGA
            vz += (w * w * (tz - lz) - 2 * w * vz) * h
            vfx += (w * w * (tfx - fx) - 2 * w * vfx) * h
            vfy += (w * w * (tfy - fy) - 2 * w * vfy) * h
            lz += vz * h
            fx += vfx * h
            fy += vfy * h
        zz = math.exp(lz)
        # keep the view inside the page (content px: toolbar on top)
        cy = fy + BAR
        hw, hh = PAGE_W / (2 * zz), CONTENT_H / (2 * zz)
        cx = min(max(fx, hw), PAGE_W - hw)
        cy = min(max(cy, hh), CONTENT_H - hh)
        s = zz * K
        ox = WIN_W / 2 - s * cx
        oy = WIN_H / 2 - s * cy
        cam.append((round(s, 4), round(ox, 2), round(oy, 2)))
    write_html(tl, total, cur, presses, cam)
    print(f"total {total:.2f}s, {len(presses)} presses, {n} samples")


def write_html(tl, total, cur, presses, cam):
    vids, sharp = [], []
    for i, g in enumerate(tl):
        last = i == len(tl) - 1
        dur = g["dur"] + (0 if last else XFADE)
        src = "assets/footage.mp4" if g["file"] == "yt" else "assets/week.mp4"
        common = (f'src="{src}" muted playsinline data-start="{g["start"]:.3f}" data-duration="{dur:.3f}" '
                  f'data-media-start="{g["src"]:.2f}" data-playback-rate="{g["rate"]}"')
        grade = f" data-color-grading='{GRADE}'" if g["file"] == "yt" else ""
        vids.append(f'            <video id="v-{g["id"]}" class="clip shot" {common}{grade} data-track-index="3" '
                    f'style="z-index:{i + 1}; --hf-color-grading-blur: 0"></video>')
        a, b = g["start"], g["start"] + dur
        if g["file"] == "yt" and any(a < f1 + 0.6 and b > f0 - 0.6 for f0, f1 in FOCUS):
            sharp.append(f'              <video id="s-{g["id"]}" class="clip shot sharp" {common} data-track-index="4" '
                         f'style="z-index:{i + 1}"></video>')
    week_start = [g for g in tl if g["file"] == "week"][0]["start"]
    heads, headjs = [], []
    for hi, (a, b, label, lines, act) in enumerate([]):
        cls = "list" if len(lines) > 2 else "pair"
        lab = f'<div class="h-label">{label}</div>' if label else ""
        ls = "".join(f'<div class="h-line" id="h{hi}-{li}">{t}</div>' for li, t in enumerate(lines))
        heads.append(
            f'    <div id="head-{hi}" class="clip head {cls}" data-start="{a:.2f}" data-duration="{b - a:.2f}" '
            f'data-track-index="5">{lab}{ls}</div>'
        )
        headjs.append(f"    headBeat({hi}, {a:.2f}, {b:.2f}, {len(lines)}, {json.dumps(act)}, {json.dumps(bool(label))});")
    data = json.dumps({"fps": FPS, "cur": cur, "cam": cam, "presses": presses, "weekAt": week_start, "focus": FOCUS})
    html = TEMPLATE
    for k, v in {
        "__VIDS__": "\n".join(vids),
        "__SHARP__": "\n".join(sharp),
        "__CL__": str(CARD[0]), "__CT__": str(CARD[1]), "__CR__": str(1600 - CARD[2]), "__CB__": str(900 - CARD[3]),
        "__CW__": str(CARD[2] - CARD[0]), "__CH__": str(CARD[3] - CARD[1]),
        "__HEADS__": "\n".join(heads),
        "__HEADJS__": "\n".join(headjs),
        "__DATA__": data,
        "__TOTAL__": f"{total:.3f}",
        "__WEEK__": f"{week_start:.3f}",
        "__WEEKDUR__": f"{total - week_start:.3f}",
        "__WINX__": str(WIN_X),
        "__WINY__": str(WIN_Y),
        "__WINW__": str(WIN_W),
        "__WINH__": str(WIN_H),
        "__BAR__": str(BAR),
        "__CONTENTH__": str(CONTENT_H),
        "__ICONX__": str(ICON[0]),
        "__ICONY__": str(ICON[1] + BAR),
    }.items():
        html = html.replace(k, v)
    open("compositions/desk.html", "w").write(html)


TEMPLATE = r"""<template>
  <!-- Generated by build.py from a recorded take. Change build.py and run it again rather than editing this file. -->
  <style>
    #root {
      position: absolute;
      inset: 0;
      overflow: hidden;
      background: radial-gradient(120% 120% at 50% 0%, #fdfdfc 0%, #ededeb 100%);
    }
    #win {
      position: absolute;
      left: __WINX__px;
      top: __WINY__px;
      width: __WINW__px;
      height: __WINH__px;
      border-radius: 18px;
      overflow: hidden;
      background: #ffffff;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.06), 0 40px 90px rgb(32 32 36 / 0.13), 0 8px 22px rgb(32 32 36 / 0.06);
    }
    /* Everything the camera moves: the toolbar and the page, in page px. */
    #content { position: absolute; left: 0; top: 0; width: 1600px; height: __CONTENTH__px; transform-origin: 0 0; }
    #bar { position: absolute; left: 0; top: 0; width: 1600px; height: __BAR__px; background: #f3f3f4; border-bottom: 1px solid #e5e5e8; }
    .dot { position: absolute; top: 22px; width: 13px; height: 13px; border-radius: 50%; background: #d4d4d8; }
    .url {
      position: absolute; left: 110px; top: 12px; width: 760px; height: 32px; border-radius: 16px; background: #ffffff;
      font-family: "Inter", sans-serif; font-size: 16px; color: #6b6b73; display: flex; align-items: center; padding-left: 18px;
    }
    #ext-puzzle { position: absolute; left: 1478px; top: 17px; width: 22px; height: 22px; border-radius: 5px; border: 2px solid #b9b9bf; }
    #ext-icon { position: absolute; left: calc(__ICONX__px - 13px); top: calc(__ICONY__px - 13px); width: 26px; height: 26px; }
    #ext-ring { position: absolute; left: calc(__ICONX__px - 19px); top: calc(__ICONY__px - 19px); width: 38px; height: 38px; border-radius: 50%; background: rgb(32 32 36 / 0.08); opacity: 0; }
    #page { position: absolute; left: 0; top: __BAR__px; width: 1600px; height: 900px; overflow: hidden; background: #fff; }
    .shot { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; object-fit: cover; }
    /* Focus: a veil over the blurred page, and the card's sharp copy lifted above it. */
    #veil { position: absolute; inset: 0; background: rgb(250 250 249 / 0.55); z-index: 60; opacity: 0; }
    #lift-shadow {
      position: absolute; left: __CL__px; top: __CT__px; width: __CW__px; height: __CH__px; border-radius: 14px; z-index: 61; opacity: 0;
      box-shadow: 0 30px 70px rgb(32 32 36 / 0.20), 0 8px 20px rgb(32 32 36 / 0.10);
    }
    #lift {
      position: absolute; inset: 0; z-index: 62; opacity: 0;
      clip-path: inset(__CT__px __CR__px __CB__px __CL__px round 12px);
      transform-origin: 1404px 480px;
    }
    /* The cursor: a soft sphere floating above the screen, the same size at any zoom. */
    #cursor { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 90; }
    #cur-shadow {
      position: absolute; left: -20px; top: -8px; width: 40px; height: 16px; border-radius: 50%;
      background: rgb(32 32 36 / 0.42); filter: blur(8px);
    }
    #cur-ball {
      position: absolute; left: -21px; top: -21px; width: 42px; height: 42px; border-radius: 50%;
      background: radial-gradient(circle at 34% 28%, #ffffff 0%, #fbfbfb 34%, #e6e6ea 76%, #cfcfd5 100%);
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.10), inset 0 -3px 6px rgb(32 32 36 / 0.10), 0 2px 4px rgb(32 32 36 / 0.14);
    }
    #sweep {
      position: absolute; left: __CL__px; top: __CT__px; width: __CW__px; height: 220px; z-index: 55; opacity: 0;
      background: linear-gradient(180deg, rgb(234 98 166 / 0) 0%, rgb(234 98 166 / 0.22) 35%, rgb(183 140 231 / 0.26) 55%, rgb(118 149 231 / 0.18) 75%, rgb(118 149 231 / 0) 100%);
      border-radius: 12px; mix-blend-mode: multiply;
    }
    #cur-ripple { position: absolute; left: -36px; top: -36px; width: 72px; height: 72px; border-radius: 50%; border: 2px solid rgb(32 32 36 / 0.16); opacity: 0; }
  </style>

  <div id="root" data-composition-id="desk" data-width="1920" data-height="1080">
    <div id="win" data-layout-allow-overflow>
      <div id="content" data-layout-allow-overflow>
        <div id="page">
__VIDS__
          <div id="sweep"></div>
          <div id="veil"></div>
          <div id="lift-shadow"></div>
          <div id="lift">
__SHARP__
          </div>
        </div>
        <div id="bar">
          <div class="dot" style="left: 22px"></div>
          <div class="dot" style="left: 44px"></div>
          <div class="dot" style="left: 66px"></div>
          <div id="url-yt" class="url clip" data-start="0" data-duration="__WEEK__" data-track-index="2">youtube.com/watch?v=Cy1oZLVK2vo</div>
          <div id="url-week" class="url clip" data-start="__WEEK__" data-duration="__WEEKDUR__" data-track-index="2">FlowQ · My Week</div>
          <div id="ext-puzzle"></div>
          <div id="ext-ring"></div>
          <img id="ext-icon" src="assets/flowq-icon.svg" alt="" />
        </div>
      </div>
      <div id="cursor">
        <div id="cur-ripple"></div>
        <div id="cur-shadow"></div>
        <div id="cur-ball"></div>
      </div>
    </div>
  </div>

  <script>
    const D = __DATA__;
    const tl = gsap.timeline({ paused: true });
    const content = document.querySelector("#content");
    const cursor = document.querySelector("#cursor");
    const sample = (arr, t) => {
      const f = Math.max(0, Math.min(arr.length - 1.001, t * D.fps));
      const i = Math.floor(f), k = f - i, a = arr[i], b = arr[i + 1];
      return a.map((v, j) => v + (b[j] - v) * k);
    };
    // Camera and cursor follow the timeline's time (precomputed springs, so any frame renders on its own).
    // The cursor lives outside the camera: placed through it, but never scaled by it.
    function render(t) {
      const [s, ox, oy] = sample(D.cam, t);
      content.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
      const [x, y] = sample(D.cur, t);
      cursor.style.transform = `translate(${ox + s * x}px, ${oy + s * (y + __BAR__)}px)`;
    }
    const clock = { t: 0 };
    tl.to(clock, { t: __TOTAL__, duration: __TOTAL__, ease: "none", onUpdate: () => render(clock.t) }, 0);
    render(0);

    // Every press: the sphere lifts a little, sinks to the surface (its shadow tightens), then floats back up.
    tl.set("#cur-shadow", { y: 14, scale: 1, opacity: 1 }, 0);
    for (const p of D.presses) {
      tl.to("#cur-shadow", { y: 18, scale: 1.12, opacity: 0.85, duration: 0.16, ease: "power2.out" }, p - 0.24);
      tl.to("#cur-ball", { y: -3, scale: 1.04, duration: 0.16, ease: "power2.out" }, p - 0.24);
      tl.to("#cur-ball", { y: 2, scale: 0.84, duration: 0.09, ease: "power3.in" }, p - 0.08);
      tl.to("#cur-shadow", { y: 4, scale: 0.7, opacity: 1, duration: 0.09, ease: "power3.in" }, p - 0.08);
      tl.to("#cur-ball", { y: 0, scale: 1, duration: 0.5, ease: "elastic.out(1, 0.55)" }, p + 0.03);
      tl.to("#cur-shadow", { y: 14, scale: 1, duration: 0.5, ease: "elastic.out(1, 0.55)" }, p + 0.03);
      tl.fromTo("#cur-ripple", { opacity: 0.9, scale: 0.4 }, { opacity: 0, scale: 1.4, duration: 0.55, ease: "power2.out" }, p);
    }
    // The toolbar icon answers its click.
    const iconPress = D.presses.find((p) => p > 5 && p < 8);
    if (iconPress) {
      tl.fromTo("#ext-ring", { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "power2.out" }, iconPress - 0.5);
      tl.fromTo("#ext-icon", { scale: 1 }, { scale: 0.86, duration: 0.09, ease: "power2.out" }, iconPress - 0.04);
      tl.to("#ext-icon", { scale: 1, duration: 0.4, ease: "back.out(2.4)" }, iconPress + 0.05);
      tl.to("#ext-ring", { opacity: 0, duration: 0.3, ease: "power2.in" }, iconPress + 0.6);
    }
    // While the card reads the video, a soft band of the timeline's colours sweeps down it, twice.
    if (iconPress) {
      for (const [k, at] of [[0, iconPress + 0.35], [1, iconPress + 1.25]]) {
        tl.fromTo("#sweep", { opacity: 0, y: -120 }, { opacity: 1, y: 180, duration: 0.45, ease: "power1.in" }, at);
        tl.to("#sweep", { opacity: 0, y: 640, duration: 0.55, ease: "power2.out" }, at + 0.45);
      }
    }
    // No cursor on My Week.
    tl.to("#cursor", { opacity: 0, duration: 0.25, ease: "power2.in" }, D.weekAt - 0.15);
    // Shots dissolve into each other (the sharp copies too).
    document.querySelectorAll(".shot").forEach((v) => {
      const prev = v.previousElementSibling;
      if (!prev || !prev.classList.contains("shot")) return;
      tl.fromTo(v, { opacity: 0 }, { opacity: 1, duration: __XFADE__, ease: "none" }, parseFloat(v.dataset.start));
    });
    // Focus: the page blurs and pales, the card lifts toward the viewer; then everything settles back.
    const base = [...document.querySelectorAll(".shot:not(.sharp)")].filter((v) => v.hasAttribute("data-color-grading"));
    for (const [a, b] of D.focus) {
      tl.to(base, { "--hf-color-grading-blur": 0.5, duration: 0.6, ease: "power2.inOut" }, a);
      tl.to("#veil", { opacity: 1, duration: 0.6, ease: "power2.inOut" }, a);
      tl.to(["#lift", "#lift-shadow"], { opacity: 1, duration: 0.35, ease: "power2.out" }, a);
      tl.fromTo(["#lift", "#lift-shadow"], { scale: 1 }, { scale: 1.018, duration: 0.8, ease: "power3.out" }, a + 0.05);
      tl.to(base, { "--hf-color-grading-blur": 0, duration: 0.5, ease: "power2.inOut" }, b - 0.5);
      tl.to("#veil", { opacity: 0, duration: 0.5, ease: "power2.inOut" }, b - 0.5);
      tl.to(["#lift", "#lift-shadow"], { scale: 1, duration: 0.5, ease: "power2.inOut" }, b - 0.5);
      tl.to(["#lift", "#lift-shadow"], { opacity: 0, duration: 0.25, ease: "power2.in" }, b - 0.2);
    }

    window.__timelines["desk"] = tl;
  </script>
</template>
""".replace("__XFADE__", str(XFADE))

if __name__ == "__main__":
    main(sys.argv[1])
