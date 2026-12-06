"""Builds the FlowQ walkthrough (index.html + compositions/walk.html).

usage: python3 build.py
A calm, step-by-step walkthrough: a Chrome window stays on screen the whole time, the real YouTube page (recorded
footage) sits in it, and a drawn FlowQ card (laid out after ref/card-*.jpg, screenshots of the live card on main)
shows each click. Before every click the pointer rests, the target gets a soft ring and a small label with the
button's own words; the result holds before the next step. No voice, no caption sentences.

Coordinates: page px (the YouTube page is 1600 x 900). The card is authored at 2x (720 wide) and drawn at 0.5.
Camera targets and the pointer path are eased in Python (springs, sampled at 60 fps) so every frame renders alone.
Change this file and run it again rather than editing the generated HTML.
"""
import json, math

FPS = 60
PAGE_W, PAGE_H = 1600, 900
WIN_X, WIN_Y, WIN_W = 96, 22, 1728
BAR_H = 84  # tab strip + toolbar, screen px
K = WIN_W / PAGE_W  # page px -> screen px at zoom 1
VIEW_H = 1080 - 2 * WIN_Y - BAR_H  # page viewport height, screen px
CARD_X, CARD_Y = 1224, 72  # the card's place on the page (page px)
ICON = ("screen", WIN_X + WIN_W - 118, WIN_Y + 61)  # the FlowQ icon in the toolbar

# The moves on the card (the two talk rows are invented for the Skip the talking step).
ROWS = [
    ("intro", "Intro and welcome", "1:08", "Intro"),
    ("hip", "Hip circles", "1:09", None),
    ("dd", "Downward dog", "0:20", None),
    ("rlf", "Right leg flow", "0:27", None),
    ("cues", "Breathing cues", "0:42", "Talk"),
    ("llr", "Low lunge right", "0:50", None),
    ("llf", "Left leg flow", "0:31", None),
    ("lll", "Low lunge left", "0:41", None),
    ("vf", "Vinyasa flow", "1:37", None),
]
ROW0, PITCH = 740, 98  # authored px (card at 2x)
SECS = {"intro": 68, "hip": 69, "dd": 20, "rlf": 27, "cues": 42, "llr": 50, "llf": 31, "lll": 41, "vf": 97}
REST = [88, 95, 58, 40, 60, 45]
BAR_X, BAR_Y, BAR_W, GAP = 28, 676, 1088, 3  # the bar drawn on the player (page px)


def card(x, y):
    """Card-authored px -> page px."""
    return (CARD_X + x / 2, CARD_Y + y / 2)


def rowc(slot, x=None):
    return card(x if x is not None else 120, ROW0 + slot * PITCH + 49)


# ---------------------------------------------------------------- the script: one list of beats, in seconds
# Each beat: (time, kind, data). Pointer moves: ("ptr", (space, x, y), duration). Clicks: ("click", label, ring box).
STEP_AT = []
BEATS = []
T = 0.0


def at(t):
    global T
    T = t


def step(n):
    STEP_AT.append((round(T, 3), n))


def move(space_xy, dur=0.75):
    global T
    BEATS.append(("ptr", T, dur, space_xy))
    T += dur


def rest(d):
    global T
    T += d


def click(label, box, dwell=0.45, hold=0.0, drag_to=None, drag_dur=0.0):
    """Ring + label on the target, a press, then hold. box = (space, x, y, w, h) in that space's px."""
    global T
    BEATS.append(("ring", T, box, label))
    T += dwell
    BEATS.append(("press", T, drag_to, drag_dur))
    if drag_to:
        BEATS.append(("ptr", T + 0.12, drag_dur, drag_to))
    T += 0.12 + drag_dur
    BEATS.append(("unring", T + 0.25))
    T += hold


# Step 1: open FlowQ from the toolbar.
at(0.0)
step(1)
rest(0.2)
move(ICON, 1.0)
click("FlowQ", ("screen", ICON[1] - 20, ICON[2] - 20, 40, 40), hold=0.0)
OPEN = T  # the card appears
rest(0.4)
move(("page", 760, 470), 1.1)
rest(2.4)

# Step 2: edit the moves.
step(2)
EDITLINK = card(640, 709)
move(("page",) + EDITLINK, 0.8)
click("Edit moves", ("card", 560, 682, 144, 52))
EDIT = T
rest(0.9)
TALK = card(330, 709)
move(("page",) + TALK, 0.7)
click("Skip the talking", ("card", 214, 680, 236, 58))
SKIP = T
rest(1.0)
G3 = rowc(3, 52)  # Low lunge right's grip after the talk rows go
move(("page",) + G3, 0.8)
TOP = rowc(0, 52)
click("Drag to reorder", ("card", 34, ROW0 + 3 * PITCH + 10, 652, 78), drag_to=("page",) + TOP, drag_dur=1.1)
DRAG0, DROP = T - 1.1 - 0.25 - 0.0, T
rest(0.7)
MORE = card(642, ROW0 + 49)
move(("page",) + MORE, 0.7)
click("⋯", ("card", 616, ROW0 + 22, 54, 54))
EXPAND = T
rest(0.6)
CHIP = card(118, ROW0 + 98 + 38)
move(("page",) + CHIP, 0.6)
click("1× ▾", ("card", 52, ROW0 + 98 + 10, 134, 58))
SPEEDMENU = T
rest(0.35)
P075 = card(116, ROW0 + 98 + 160)
move(("page",) + P075, 0.5)
click("0.75×", ("card", 64, ROW0 + 98 + 132, 108, 56))
SPEED = T
rest(0.8)
DUPL = card(318, ROW0 + 98 + 38)
move(("page",) + DUPL, 0.6)
click("Duplicate", ("card", 232, ROW0 + 98 + 10, 176, 58))
DUP = T
rest(1.0)
DONE = card(576, 695)
move(("page",) + DONE, 0.8)
click("Done editing", ("card", 466, 666, 220, 58))
DONEAT = T
rest(0.4)
move(("page", 1120, 640), 1.0)
rest(1.2)
DUR = round(T + 0.4, 2)

# Camera targets: (time, zoom, focus x, focus y) in page px.
CAM = [
    (0.0, 1.0, 800, 450),
    (OPEN + 2.4, 1.32, 1100, 420),
    (EDIT - 0.6, 2.05, 1396, 560),
    (DONEAT + 0.3, 1.32, 1100, 420),
]
CAM_W = 4.2
WZ0 = 1.38  # the opening: close on the toolbar corner, then the whole window
WZ_ORIGIN = (ICON[1] - 40, WIN_Y + 6)


def wz_at(t):
    a, d = OPEN + 0.1, 1.2
    if t <= a:
        return WZ0
    if t >= a + d:
        return 1.0
    return WZ0 + (1.0 - WZ0) * ease((t - a) / d)


def wz_apply(x, y, z):
    return WZ_ORIGIN[0] + z * (x - WZ_ORIGIN[0]), WZ_ORIGIN[1] + z * (y - WZ_ORIGIN[1])


def spring_track(targets, n, omega, log_first=True):
    out, sub, dt = [], 8, 1 / FPS
    s = [math.log(targets[0][1]), targets[0][2], targets[0][3]]
    v = [0.0, 0.0, 0.0]
    for i in range(n):
        t = i * dt
        tg = [c for c in targets if c[0] <= t][-1]
        goal = [math.log(tg[1]), tg[2], tg[3]]
        for _ in range(sub):
            h = dt / sub
            for j in range(3):
                v[j] += (omega * omega * (goal[j] - s[j]) - 2 * omega * v[j]) * h
                s[j] += v[j] * h
        out.append((math.exp(s[0]), s[1], s[2]))
    return out


def cam_xform(z, fx, fy):
    s = z * K
    vw, vh = WIN_W / s, VIEW_H / s
    cx = min(max(fx, vw / 2), PAGE_W - vw / 2)
    cy = min(max(fy, vh / 2), PAGE_H - vh / 2)
    return s, WIN_W / 2 - s * cx, VIEW_H / 2 - s * cy


def to_screen(pt, cam):
    space, x, y = pt[0], pt[1], pt[2]
    if space == "screen":
        return x, y
    s, ox, oy = cam
    return WIN_X + ox + s * x, WIN_Y + BAR_H + oy + s * y


def ease(u):
    return u * u * u * (u * (u * 6 - 15) + 10)  # smootherstep


def build():
    n = int(math.ceil(DUR * FPS)) + 1
    camtrack = [cam_xform(*c) for c in spring_track(CAM, n, CAM_W)]
    # pointer: piecewise eased moves between waypoints; converted to screen with the camera of that frame
    moves = [b for b in BEATS if b[0] == "ptr"]
    presses = [b for b in BEATS if b[0] == "press"]
    start_pt = ("screen", 1100, 900)
    ptr = []
    wz = [wz_at(i / FPS) for i in range(n)]
    for i in range(n):
        t = i / FPS
        cam = camtrack[i]
        prev, cur = start_pt, start_pt
        pos = None
        for m in moves:
            _, t0, d, dest = m
            if t < t0:
                break
            prev = cur
            cur = dest
            if t < t0 + d:
                a, b = to_screen(prev, cam), to_screen(dest, cam)
                u = ease((t - t0) / d)
                pos = (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
                break
        if pos is None:
            pos = to_screen(cur, cam)
        pos = wz_apply(pos[0], pos[1], wz[i])
        ptr.append((round(pos[0], 1), round(pos[1], 1)))
    data = {
        "fps": FPS,
        "cam": [(round(a, 4), round(b, 2), round(c, 2)) for a, b, c in camtrack],
        "ptr": ptr,
        "wz": [round(z, 4) for z in wz], "wzo": WZ_ORIGIN,
        "rings": [(round(b[1], 3), b[2], b[3]) for b in BEATS if b[0] == "ring"],
        "unrings": [round(b[1], 3) for b in BEATS if b[0] == "unring"],
        "presses": [round(b[1], 3) for b in presses],
        "steps": STEP_AT,
        "t": {k: round(v, 3) for k, v in dict(OPEN=OPEN, EDIT=EDIT, SKIP=SKIP, DROP=DROP, EXPAND=EXPAND,
                                               SPEEDMENU=SPEEDMENU, SPEED=SPEED, DUP=DUP, DONE=DONEAT).items()},
        "drag": [round(b[1], 3) for b in presses if b[2]][0],
    }
    order = [r[0] for r in ROWS] + [f"rest{i}" for i in range(len(REST))]
    secs = dict(SECS, **{f"rest{i}": v for i, v in enumerate(REST)})
    pxs = (BAR_W - GAP * (len(order) - 1)) / sum(secs.values())
    stops = [(234, 98, 166), (183, 140, 231), (118, 149, 231)]
    def ramp(k):
        a, b = (stops[0], stops[1]) if k < 0.5 else (stops[1], stops[2]); u = k * 2 if k < 0.5 else k * 2 - 1
        return "#%02x%02x%02x" % tuple(round(a[j] + (b[j] - a[j]) * u) for j in range(3))
    real = [r[0] for r in ROWS if not r[3]]
    colr = {rid: ramp(i / (len(real) - 1)) for i, rid in enumerate(real)}
    segs_html, segdata, x = [], [], 0.0
    for sid in order:
        w = round(secs[sid] * pxs, 2)
        c = colr.get(sid, "#c4c4cb" if not sid.startswith("rest") else "#cfd8f3")
        segs_html.append(f'<div class="seg" id="s-{sid}" style="width: {w}px; background: {c}"></div>')
        segdata.append({"id": sid, "w": w, "x": round(x, 2)})
        x += w + GAP
    segs_html.append(f'<div class="seg" id="s-copy" style="width: {round(50 * pxs / 0.75, 2)}px; background: {colr["llr"]}"></div>')
    data["seg"] = segdata
    data["gap"] = GAP
    rows_html = []
    for slot, (rid, name, time, tag) in enumerate(ROWS):
        tg = f'<div class="rtag" style="left: {24 + len(name) * 14.6 + 18:.0f}px">{tag}</div>' if tag else ""
        extra = ""
        if rid == "llr":
            extra = ('<div class="ptag" id="llr-tag">0.75×</div><div class="time t2" id="llr-t2">1:06</div>'
                     '<div class="strip" id="strip"><div class="chip" id="chip"><span id="chip1">1× ▾</span><span id="chip2">0.75× ▾</span></div>'
                     '<div class="dupl" id="dupl"><svg viewBox="0 0 20 20"><rect x="6.5" y="6.5" width="10" height="10" rx="2.5" fill="none" stroke="#202024" stroke-width="1.8"/><path d="M13.5 4.5 V4 a1.5 1.5 0 0 0 -1.5 -1.5 H5 A2.5 2.5 0 0 0 2.5 5 v7 a1.5 1.5 0 0 0 1.5 1.5 h0.5" fill="none" stroke="#202024" stroke-width="1.8"/></svg>Duplicate</div>'
                     '<div class="skp">Skip</div></div>')
        rows_html.append(
            f'<div class="row" id="r-{rid}" style="top: {ROW0 + slot * PITCH}px"><div class="rbg"></div><div class="grip"></div>'
            f'<div class="name">{name}</div>{tg}<div class="time t1">{time}</div>{extra}<div class="more">⋯</div><div class="rule"></div></div>'
        )
    rows_html.insert(
        6,
        f'<div class="row" id="r-copy" style="top: {ROW0}px"><div class="rbg"></div><div class="grip"></div><div class="name">Low lunge right</div>'
        f'<div class="ptag" style="opacity: 1">0.75× Copy</div><div class="time t1">1:06</div><div class="more">⋯</div><div class="rule"></div></div>',
    )
    html = TEMPLATE
    for k, v in {
        "__ROWS__": "\n              ".join(rows_html),
        "__SEGS__": "\n            ".join(segs_html),
        "__BARX__": str(BAR_X), "__BARY__": str(BAR_Y), "__BARW__": str(BAR_W),
        "__DATA__": json.dumps(data),
        "__DUR__": str(DUR),
        "__WINX__": str(WIN_X), "__WINY__": str(WIN_Y), "__WINW__": str(WIN_W), "__BARH__": str(BAR_H),
        "__VIEWH__": str(VIEW_H), "__CARDX__": str(CARD_X), "__CARDY__": str(CARD_Y),
        "__ROW0__": str(ROW0), "__PITCH__": str(PITCH),
        "__OPENV__": f"{OPEN + 0.85:.3f}", "__RESTV__": f"{DUR - OPEN - 0.85:.3f}",
    }.items():
        html = html.replace(k, v)
    open("compositions/walk.html", "w").write(html)
    open("index.html", "w").write(INDEX.replace("__DUR__", str(DUR)))
    print("built", DUR, "s;", json.dumps(data["t"]))


INDEX = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #ececea; }
      #root { position: relative; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="__DUR__" data-width="1920" data-height="1080">
      <div id="walk" data-composition-id="walk" data-composition-src="compositions/walk.html"
        data-start="0" data-duration="__DUR__" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
"""

TEMPLATE = r"""<template>
  <!-- Generated by build.py. Change build.py and run it again rather than editing this file. -->
  <style>
    @font-face { font-family: "Geist"; src: url("assets/fonts/geist-latin-400-normal.woff2") format("woff2"); font-weight: 400; }
    @font-face { font-family: "Geist"; src: url("assets/fonts/geist-latin-600-normal.woff2") format("woff2"); font-weight: 600; }
    @font-face { font-family: "Geist"; src: url("assets/fonts/geist-latin-700-normal.woff2") format("woff2"); font-weight: 700; }
    @font-face { font-family: "IBM Plex Mono"; src: url("assets/fonts/ibm-plex-mono-latin-500-normal.woff2") format("woff2"); font-weight: 500; }
    #root { position: absolute; inset: 0; overflow: hidden; background: radial-gradient(120% 100% at 50% 0%, #f4f4f2 0%, #e6e6e3 100%);
      font-family: "Geist", sans-serif; color: #202024; --line: #e5e5e8; --surface: #f3f3f4; --muted: #6b6b73; }
    /* The Chrome window. */
    #win { transform-origin: 0 0; position: absolute; left: __WINX__px; top: __WINY__px; width: __WINW__px; height: calc(__BARH__px + __VIEWH__px); border-radius: 14px;
      overflow: hidden; background: #fff; box-shadow: 0 0 0 1px rgb(32 32 36 / 0.10), 0 30px 80px rgb(32 32 36 / 0.16), 0 6px 18px rgb(32 32 36 / 0.08); }
    #tabs { position: absolute; left: 0; top: 0; width: 100%; height: 40px; background: #dfe1e5; }
    .light { position: absolute; top: 14px; width: 12px; height: 12px; border-radius: 50%; }
    #tab { position: absolute; left: 88px; top: 6px; width: 290px; height: 34px; border-radius: 10px 10px 0 0; background: #fff; display: flex; align-items: center; gap: 9px; padding: 0 14px; font-size: 13px; white-space: nowrap; overflow: hidden; }
    #tab i { width: 18px; height: 13px; border-radius: 4px; background: #ff0033; position: relative; flex: none; }
    #tab i::after { content: ""; position: absolute; left: 7px; top: 3.5px; border-left: 5px solid #fff; border-top: 3px solid transparent; border-bottom: 3px solid transparent; }
    #tool { position: absolute; left: 0; top: 40px; width: 100%; height: 44px; background: #fff; border-bottom: 1px solid #e3e3e6; }
    .nav { position: absolute; top: 14px; width: 16px; height: 16px; }
    #addr { position: absolute; left: 120px; top: 6px; width: 1300px; height: 32px; border-radius: 16px; background: #f1f3f4; font-size: 14px; color: #3c4043; display: flex; align-items: center; padding-left: 18px; }
    #ext-fq { position: absolute; right: 106px; top: 9px; width: 26px; height: 26px; }
    #ext-pz { position: absolute; right: 66px; top: 11px; width: 22px; height: 22px; }
    #ext-me { position: absolute; right: 22px; top: 9px; width: 26px; height: 26px; border-radius: 50%; background: #c7c7cc; }
    #view { position: absolute; left: 0; top: __BARH__px; width: 100%; height: __VIEWH__px; overflow: hidden; background: #fff; }
    #cam { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; transform-origin: 0 0; }
    #page { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; }
    #sweep { position: absolute; left: 16px; top: 68px; width: 420px; height: 625px; opacity: 0;
      background: linear-gradient(90deg, rgb(234 98 166 / 0) 0%, rgb(234 98 166 / 0.38) 30%, rgb(183 140 231 / 0.46) 52%, rgb(118 149 231 / 0.38) 74%, rgb(118 149 231 / 0) 100%); }
    #bar { position: absolute; left: __BARX__px; top: __BARY__px; width: __BARW__px; height: 7px; }
    .seg { position: absolute; left: 0; top: 0; height: 7px; border-radius: 4px; transform-origin: 50% 50%; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.5); }
    #bhead { position: absolute; left: -7px; top: -4px; width: 15px; height: 15px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.35); }
    /* The FlowQ card, authored at 2x. */
    #card { position: absolute; left: __CARDX__px; top: __CARDY__px; width: 720px; height: 1560px; transform-origin: 0 0; border-radius: 24px; background: #fff;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.06), 0 20px 50px rgb(32 32 36 / 0.16), 0 4px 12px rgb(32 32 36 / 0.08); overflow: hidden; }
    #cover { position: absolute; left: 32px; top: 38px; width: 176px; height: 98px; border-radius: 12px; object-fit: cover; }
    #ttl { position: absolute; left: 232px; top: 46px; width: 150px; font-size: 30px; font-weight: 700; line-height: 1.17; }
    #by { position: absolute; left: 232px; top: 122px; font-size: 26px; color: var(--muted); }
    .ico { position: absolute; top: 62px; width: 36px; height: 36px; }
    #sw { position: absolute; left: 524px; top: 64px; width: 88px; height: 48px; border-radius: 24px; background: #202024; }
    #sw::after { content: ""; position: absolute; right: 6px; top: 6px; width: 36px; height: 36px; border-radius: 50%; background: #fff; }
    #x { position: absolute; left: 648px; top: 56px; font-size: 40px; color: #202024; }
    .wbtn { position: absolute; top: 158px; height: 62px; border-radius: 12px; display: flex; align-items: center; gap: 14px; padding: 0 28px; font-size: 26px; font-weight: 600; white-space: nowrap; }
    #sched { left: 32px; width: 344px; background: var(--surface); }
    #lib { left: 394px; width: 290px; border: 2px solid var(--line); }
    #myweek { position: absolute; right: 36px; top: 244px; font-size: 26px; text-decoration: underline; text-underline-offset: 5px; }
    #mtitle { position: absolute; left: 32px; top: 318px; width: 660px; height: 64px; font-size: 50px; font-weight: 700; letter-spacing: -0.02em; white-space: nowrap; }
    #mtitle span { position: absolute; left: 0; top: 0; }
    #mstat { position: absolute; left: 32px; top: 396px; font-size: 28px; color: var(--muted); white-space: nowrap; }
    #reading { position: absolute; left: 32px; top: 318px; }
    #reading b { display: block; font-size: 50px; font-weight: 700; letter-spacing: -0.02em; }
    #reading span { display: block; margin-top: 18px; font-size: 28px; color: var(--muted); }
    #tline { position: absolute; left: 32px; top: 484px; width: 652px; height: 8px; border-radius: 4px; background: #ececef; }
    #tline .tk { position: absolute; top: -9px; width: 2px; height: 26px; background: #a7a7ae; }
    #tline .played { position: absolute; left: 0; top: 0; width: 18px; height: 8px; border-radius: 4px; background: #ea62a6; }
    #shimmer { position: absolute; left: 0; top: 0; width: 220px; height: 8px; border-radius: 4px; background: linear-gradient(90deg, #ea62a6, #b78ce7, #7695e7); }
    #start { position: absolute; left: 32px; top: 546px; width: 184px; height: 72px; border-radius: 12px; background: #202024; color: #fff; font-size: 28px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 14px; }
    #save { position: absolute; right: 36px; top: 562px; font-size: 26px; text-decoration: underline; text-underline-offset: 5px; }
    #div { position: absolute; left: 18px; right: 18px; top: 648px; height: 2px; background: #ececef; }
    #editlink { position: absolute; right: 36px; top: 690px; font-size: 26px; font-weight: 600; text-decoration: underline; text-underline-offset: 5px; }
    #edith { position: absolute; left: 32px; top: 690px; font-size: 28px; font-weight: 700; }
    #talk { position: absolute; left: 214px; top: 680px; height: 58px; min-width: 236px; padding: 0 22px; border-radius: 29px; background: var(--surface); font-size: 24px; font-weight: 600; display: flex; align-items: center; white-space: nowrap; overflow: hidden; }
    #talk .fill { position: absolute; inset: 0; background: #202024; border-radius: 29px; }
    #talk span { position: relative; }
    #talk #talk2 { position: absolute; left: 22px; color: #fff; }
    #done { position: absolute; left: 466px; top: 666px; width: 220px; height: 58px; border-radius: 12px; border: 2px solid #202024; font-size: 26px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
    #list { position: absolute; left: 0; top: 0; width: 720px; height: 1560px; }
    .row { position: absolute; left: 32px; width: 656px; height: 98px; }
    .rbg { position: absolute; inset: 6px -14px; border-radius: 16px; background: #fff; }
    .row .grip { position: absolute; left: 14px; top: 34px; width: 14px; height: 30px; background: radial-gradient(circle, #8f8f97 2.4px, transparent 3px) 0 0 / 8px 10px; }
    .row .name { position: absolute; left: 24px; top: 32px; font-size: 28px; font-weight: 600; white-space: nowrap; }
    .row .rtag { position: absolute; top: 34px; left: 300px; height: 32px; padding: 0 12px; border-radius: 16px; background: var(--surface); font-size: 20px; font-weight: 600; color: #55555c; display: flex; align-items: center; }
    .row .time { position: absolute; right: 20px; top: 32px; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 28px; }
    .row .ptag { position: absolute; right: 150px; top: 34px; font-size: 26px; color: var(--muted); white-space: nowrap; }
    .row .more { position: absolute; right: 20px; top: 22px; width: 54px; height: 54px; border-radius: 12px; font-size: 30px; color: #6b6b73; display: flex; align-items: center; justify-content: center; }
    .row .rule { position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: #ececef; }
    #r-llr { z-index: 6; }
    #r-copy { z-index: 5; }
    .strip { position: absolute; left: 20px; top: 108px; display: flex; gap: 34px; align-items: center; }
    .chip { position: relative; height: 58px; min-width: 134px; padding: 0 20px; border-radius: 29px; background: #fff; border: 2px solid var(--line); font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 26px; display: flex; align-items: center; justify-content: center; }
    #chip2 { position: absolute; }
    .dupl { display: flex; align-items: center; gap: 10px; font-size: 26px; font-weight: 600; }
    .dupl svg { width: 28px; height: 28px; }
    .skp { font-size: 26px; color: var(--muted); }
    #menu { position: absolute; left: 52px; top: 0; width: 360px; padding: 22px 22px 26px; border-radius: 20px; background: #fff; z-index: 20; transform-origin: 20% 0;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.08), 0 24px 50px rgb(32 32 36 / 0.18); }
    #menu .mh { font-size: 22px; font-weight: 600; color: var(--muted); margin-bottom: 14px; }
    #menu .pres { display: flex; gap: 10px; }
    #menu .pre { flex: 1; height: 56px; border-radius: 12px; background: var(--surface); font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 24px; display: flex; align-items: center; justify-content: center; }
    #p1 { background: #202024 !important; color: #fff; }
    /* Guide layer (screen px): ring on the target, the pointer, a label with the button's own words, step dots. */
    #ring { position: absolute; left: 0; top: 0; border-radius: 14px; pointer-events: none; opacity: 0;
      box-shadow: 0 0 0 3px rgb(183 140 231 / 0.95), 0 0 0 9px rgb(183 140 231 / 0.22), 0 0 30px rgb(234 98 166 / 0.25); }
    #ptr { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 90; }
    #ptr svg { position: absolute; left: -5px; top: -3px; width: 34px; height: 34px; transform-origin: 5px 3px; filter: drop-shadow(0 4px 6px rgb(32 32 36 / 0.3)); }
    #tip { position: absolute; left: 30px; top: 30px; height: 38px; padding: 0 16px; border-radius: 19px; background: #202024; color: #fff; font-size: 19px; font-weight: 600;
      display: flex; align-items: center; white-space: nowrap; box-shadow: 0 8px 20px rgb(32 32 36 / 0.25); transform-origin: 0 0; }
    #tip span { position: absolute; left: 16px; opacity: 0; }
    #tipw { position: relative; height: 38px; }
    #dots { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); display: flex; gap: 10px; padding: 10px 14px; border-radius: 16px;
      background: rgb(255 255 255 / 0.86); box-shadow: 0 4px 14px rgb(32 32 36 / 0.12); }
    .dot { width: 10px; height: 10px; border-radius: 5px; background: #cfcfd5; }
    #credit { position: absolute; right: 34px; bottom: 34px; font-size: 14px; color: #44444b; padding: 4px 10px; border-radius: 8px; background: rgb(255 255 255 / 0.8); }
  </style>

  <div id="root" data-composition-id="walk" data-width="1920" data-height="1080">
    <div id="win">
      <div id="tabs"><div class="light" style="left: 18px; background: #ff5f57"></div><div class="light" style="left: 38px; background: #febc2e"></div><div class="light" style="left: 58px; background: #28c840"></div>
        <div id="tab"><i></i>30 Minute Full Body Vinyasa Yoga Class - YouTube</div></div>
      <div id="tool">
        <svg class="nav" style="left: 18px" viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" fill="none" stroke="#5f6368" stroke-width="1.8"/></svg>
        <svg class="nav" style="left: 50px" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="#c0c0c4" stroke-width="1.8"/></svg>
        <svg class="nav" style="left: 82px" viewBox="0 0 16 16"><path d="M13 8a5 5 0 1 1-1.5-3.5M13 3v3h-3" fill="none" stroke="#5f6368" stroke-width="1.6"/></svg>
        <div id="addr">youtube.com/watch?v=Cy1oZLVK2vo</div>
        <img id="ext-fq" src="assets/flowq-icon.svg" alt="" />
        <svg id="ext-pz" viewBox="0 0 22 22"><path d="M8 3.5a2 2 0 0 1 4 0V5h4.5v4.5H18a2 2 0 0 1 0 4h-1.5V18H12v-1.5a2 2 0 0 0-4 0V18H3.5v-4.5H5a2 2 0 0 0 0-4H3.5V5H8z" fill="none" stroke="#5f6368" stroke-width="1.6" stroke-linejoin="round"/></svg>
        <div id="ext-me"></div>
      </div>
      <div id="view">
        <div id="cam">
          <div id="page">
            <video class="clip" id="pg-a" src="assets/footage.mp4" muted playsinline data-start="0" data-duration="__OPENV__" data-media-start="15.2" data-playback-rate="0.65" data-track-index="2" style="position: absolute; left: 0; top: 0; width: 1600px; height: 900px"></video>
            <video class="clip" id="pg-b" src="assets/footage.mp4" muted playsinline data-start="__OPENV__" data-duration="__RESTV__" data-media-start="40.0" data-track-index="2" style="position: absolute; left: 0; top: 0; width: 1600px; height: 900px"></video>
            <div id="sweep"></div>
            <div id="bar">
            __SEGS__
              <div id="bhead"></div>
            </div>
          </div>
          <div id="card">
            <img id="cover" src="assets/cover.jpg" alt="" />
            <div id="ttl">30 Minute…</div>
            <div id="by">Doron Yo…</div>
            <svg class="ico" style="left: 404px" viewBox="0 0 36 36"><path d="M10 22l8-8 8 8" fill="none" stroke="#202024" stroke-width="3"/></svg>
            <svg class="ico" style="left: 474px" viewBox="0 0 36 36"><circle cx="18" cy="18" r="5" fill="none" stroke="#202024" stroke-width="2.4"/><circle cx="18" cy="18" r="12" fill="none" stroke="#202024" stroke-width="2.4" stroke-dasharray="5 4"/></svg>
            <div id="sw"></div>
            <div id="x">×</div>
            <div class="wbtn" id="sched"><svg width="28" height="28" viewBox="0 0 28 28"><rect x="4" y="6" width="20" height="18" rx="3" fill="none" stroke="#202024" stroke-width="2.2"/><path d="M4 11h20M9 3v5M19 3v5" stroke="#202024" stroke-width="2.2"/></svg>Schedule this video</div>
            <div class="wbtn" id="lib"><svg width="24" height="28" viewBox="0 0 24 28"><path d="M5 4h14v20l-7-5-7 5z" fill="none" stroke="#202024" stroke-width="2.2" stroke-linejoin="round"/></svg>Save to Library</div>
            <div id="myweek">My Week →</div>
            <div id="reading"><b>Reading the video</b><span>Finding where each move starts…</span></div>
            <div id="mtitle"><span id="mt-intro">Intro and welcome</span><span id="mt-hip">Hip circles</span><span id="mt-llr">Low lunge right</span></div>
            <div id="mstat">Ready · the video waits for Start</div>
            <div id="tline"><div id="shimmer"></div></div>
            <div id="start">Start →</div>
            <div id="save">Save for next time</div>
            <div id="div"></div>
            <div id="editlink">Edit moves</div>
            <div id="edith">Edit moves</div>
            <div id="talk"><div class="fill"></div><span id="talk1">Skip the talking</span><span id="talk2">✓ Talking skipped</span></div>
            <div id="done">Done editing</div>
            <div id="list">
              __ROWS__
            </div>
            <div id="menu"><div class="mh">Speed</div><div class="pres"><div class="pre" id="p075">0.75×</div><div class="pre" id="p1">1×</div><div class="pre">1.25×</div></div></div>
          </div>
        </div>
      </div>
    </div>
    <div id="ring"></div>
    <div id="ptr">
      <svg viewBox="0 0 24 24"><path d="M4 2.5 L4 19.5 L8.6 15.4 L11.6 22 L14.6 20.7 L11.7 14.3 L18 14.3 Z" fill="#111114" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" /></svg>
      <div id="tip"><div id="tipw"></div></div>
    </div>
    <div id="dots"><div class="dot" id="d1"></div><div class="dot" id="d2"></div><div class="dot" id="d3"></div><div class="dot" id="d4"></div><div class="dot" id="d5"></div><div class="dot" id="d6"></div></div>
    <div id="credit">Class: Doron Yoga (CC BY)</div>
  </div>

  <script>
    const D = __DATA__;
    const T = D.t;
    const tl = gsap.timeline({ paused: true });
    const JELLY = "elastic.out(1, 0.5)";
    const R0 = __ROW0__, P = __PITCH__, CX = __CARDX__, CY = __CARDY__, WX = __WINX__, WY = __WINY__, BH = __BARH__;
    const cam = document.querySelector("#cam"), ptr = document.querySelector("#ptr"), ring = document.querySelector("#ring");
    const sample = (arr, t) => { const f = Math.max(0, Math.min(arr.length - 1.001, t * D.fps)); const i = Math.floor(f), k = f - i; return arr[i].map((v, j) => v + (arr[i + 1][j] - v) * k); };
    // Ring box -> screen px, given the camera of this frame.
    let ringBox = null;
    const boxToScreen = (b, c) => {
      const [s, ox, oy] = c;
      if (b[0] === "screen") return [b[1], b[2], b[3], b[4]];
      let x = b[1], y = b[2], w = b[3], h = b[4];
      if (b[0] === "card") { x = CX + x / 2; y = CY + y / 2; w /= 2; h /= 2; }
      return [WX + ox + s * x, WY + BH + oy + s * y, s * w, s * h];
    };
    const win = document.querySelector("#win");
    const WZO = D.wzo;
    const wzAt = (t) => sample(D.wz.map((z) => [z]), t)[0];
    function render(t) {
      const z = wzAt(t);
      win.style.transform = `translate(${WZO[0] - z * WZO[0] + (z - 1) * 0}px, ${WZO[1] - z * WZO[1]}px) scale(${z})`;
      win.style.transformOrigin = "0 0";
      const c = sample(D.cam, t);
      cam.style.transform = `translate(${c[1]}px, ${c[2]}px) scale(${c[0]})`;
      const p = sample(D.ptr, t);
      ptr.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
      const live = D.rings.filter((r) => r[0] <= t).pop();
      if (live) { let [x, y, w, h] = boxToScreen(live[1], c); x = WZO[0] + z * (x - WZO[0]); y = WZO[1] + z * (y - WZO[1]); w *= z; h *= z; ring.style.left = `${x - 4}px`; ring.style.top = `${y - 4}px`; ring.style.width = `${w + 8}px`; ring.style.height = `${h + 8}px`; }
    }
    const clock = { t: 0 };
    tl.to(clock, { t: __DUR__, duration: __DUR__, ease: "none", onUpdate: () => render(clock.t) }, 0);
    render(0);

    // Start state.
    tl.set("#card", { scale: 0.5, opacity: 0 }, 0);
    tl.set(["#mtitle", "#mstat", "#start", "#save", "#editlink", "#edith", "#talk", "#done", "#menu", "#r-copy", "#llr-tag", "#llr-t2", "#strip", "#chip2", "#talk2", "#talk .fill", "#tip"], { opacity: 0 }, 0);
    tl.set(".row", { opacity: 0 }, 0);
    tl.set(["#mt-hip", "#mt-llr"], { opacity: 0 }, 0);
    tl.set([".row .grip", ".row .more"], { opacity: 0, x: -10 }, 0);
    tl.set("#tline .played", { opacity: 0 }, 0);

    // Guide: ring, label (the button's own words), press.
    D.rings.forEach(([t0, box, label], i) => {
      tl.fromTo("#ring", { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" }, t0);
      const id = `tipt${i}`;
      const span = document.createElement("span"); span.id = id; span.textContent = label; document.querySelector("#tipw").appendChild(span);
      tl.set("#tip", { width: 32 + label.length * 10.2 }, t0);
      tl.fromTo("#tip", { opacity: 0, scale: 0.85, y: 6 }, { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(2)" }, t0 + 0.05);
      tl.fromTo(`#${id}`, { opacity: 0 }, { opacity: 1, duration: 0.15 }, t0 + 0.08);
      const off = D.unrings[i];
      tl.to(`#${id}`, { opacity: 0, duration: 0.15 }, off);
      tl.to("#tip", { opacity: 0, duration: 0.2, ease: "power2.in" }, off);
      tl.to("#ring", { opacity: 0, duration: 0.25, ease: "power2.in" }, off);
    });
    D.presses.forEach((t0) => {
      tl.to("#ptr svg", { scale: 0.86, duration: 0.08, ease: "power2.out" }, t0);
      tl.to("#ptr svg", { scale: 1, duration: 0.4, ease: "elastic.out(1, 0.5)" }, t0 + 0.12);
    });
    // Step dots.
    D.steps.forEach(([t0, n]) => {
      for (let k = 1; k <= 6; k++) tl.to(`#d${k}`, { width: k === n ? 28 : 10, backgroundColor: k < n ? "#8f8f97" : k === n ? "#202024" : "#cfcfd5", duration: 0.4, ease: "power3.out" }, t0);
    });

    // ---- Step 1: the icon opens the card; it reads the video, then the moves appear.
    tl.to("#ext-fq", { scale: 0.85, duration: 0.08 }, T.OPEN - 0.12);
    tl.to("#ext-fq", { scale: 1, duration: 0.4, ease: JELLY }, T.OPEN);
    tl.fromTo("#card", { opacity: 0, scale: 0.03, x: 1480 - CX, y: -60 }, { opacity: 1, scale: 0.5, x: 0, y: 0, duration: 1.0, ease: "power4.out" }, T.OPEN);
    tl.fromTo("#shimmer", { x: -220 }, { x: 652, duration: 0.9, ease: "power1.inOut", repeat: 1 }, T.OPEN + 0.3);
    // The video is read: a band of the timeline's colours crosses it, and a bar of moves breaks out along its foot.
    const SW = T.OPEN + 0.55;
    tl.fromTo("#sweep", { x: -420, opacity: 0 }, { x: 60, opacity: 1, duration: 0.3, ease: "power1.in" }, SW);
    tl.to("#sweep", { x: 760, duration: 0.8, ease: "none" }, SW + 0.3);
    tl.to("#sweep", { x: 1110, opacity: 0, duration: 0.25, ease: "power1.out" }, SW + 1.1);
    const SEGAT = {};
    D.seg.forEach((g) => {
      const at = SW + 0.2 + (g.x / __BARW__) * 0.95;
      SEGAT[g.id] = at;
      tl.set(`#s-${g.id}`, { x: g.x }, 0);
      tl.fromTo(`#s-${g.id}`, { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.38)" }, at);
    });
    tl.set("#s-copy", { opacity: 0 }, 0);
    tl.set("#bhead", { x: 96 }, 0);
    tl.fromTo("#bhead", { opacity: 0 }, { opacity: 1, duration: 0.3 }, SW + 0.3);
    const READY = SW + 1.25;
    tl.to("#reading", { opacity: 0, duration: 0.2 }, READY);
    tl.to("#shimmer", { opacity: 0, duration: 0.2 }, READY);
    [[18, 1], [62, 1], [96, 1], [120, 1], [174, 1], [212, 1], [258, 1], [300, 1], [330, 1], [366, 1], [398, 1], [446, 1], [492, 1], [536, 1], [574, 1], [612, 1], [640, 1]].forEach(([x], i) => {
      const tk = document.createElement("div"); tk.className = "tk"; tk.style.left = `${x}px`; tk.id = `tk${i}`; document.querySelector("#tline").appendChild(tk);
      tl.fromTo(`#tk${i}`, { scaleY: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.5, ease: JELLY }, READY + 0.03 * i);
    });
    const pl = document.createElement("div"); pl.className = "played"; document.querySelector("#tline").appendChild(pl);
    tl.fromTo("#tline .played", { opacity: 0 }, { opacity: 1, duration: 0.3 }, READY + 0.2);
    tl.fromTo(["#mtitle", "#mstat"], { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.06 }, READY + 0.05);
    tl.fromTo(["#start", "#save", "#editlink"], { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.05 }, READY + 0.2);
    ["intro", "hip", "dd", "rlf", "cues", "llr", "llf", "lll", "vf"].forEach((id) => {
      tl.fromTo(`#r-${id}`, { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.55, ease: "back.out(1.8)" }, SEGAT[id] + 0.08);
      tl.to(`#s-${id}`, { scaleY: 2.2, duration: 0.12, ease: "power2.out" }, SEGAT[id] + 0.7);
      tl.to(`#s-${id}`, { scaleY: 1, duration: 0.45, ease: JELLY }, SEGAT[id] + 0.82);
    });
    // The bar follows the list: lay the pieces out again in a new order and widths.
    const W = Object.fromEntries(D.seg.map((g) => [g.id, g.w]));
    const RESTIDS = D.seg.filter((g) => g.id.startsWith("rest")).map((g) => g.id);
    var relay = (order, at, d = 0.75) => { let x = 0; [...order, ...RESTIDS].forEach((id, k) => { tl.to(`#s-${id}`, { x, duration: d, ease: JELLY }, at + 0.02 * k); x += W[id] + D.gap; }); };
    var Wset = (id, w) => { W[id] = w; };

    // ---- Step 2: Edit moves.
    const place = (id, slot, at, d = 0.7, home, extra = 0) => tl.to(`#r-${id}`, { y: (slot - home) * P + extra, duration: d, ease: JELLY }, at);
    const HOME = { intro: 0, hip: 1, dd: 2, rlf: 3, cues: 4, llr: 5, copy: 0, llf: 6, lll: 7, vf: 8 };
    tl.to("#editlink", { opacity: 0, duration: 0.2 }, T.EDIT);
    tl.fromTo(["#edith", "#talk", "#done"], { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out", stagger: 0.05 }, T.EDIT + 0.05);
    tl.to(".row .grip", { opacity: 1, x: 0, duration: 0.45, ease: "power3.out", stagger: 0.02 }, T.EDIT + 0.1);
    tl.to(".row .more", { opacity: 1, x: 0, duration: 0.45, ease: "power3.out", stagger: 0.02 }, T.EDIT + 0.15);
    tl.to(".row .t1, .row .ptag", { x: -64, duration: 0.45, ease: "power3.out" }, T.EDIT + 0.1);
    tl.to(".row .name, .row .rtag", { x: 40, duration: 0.45, ease: "power3.out" }, T.EDIT + 0.1);
    tl.to("#r-llr .t2", { x: -64, duration: 0.01 }, T.EDIT + 0.1);
    // Skip the talking: the chip turns on; the two talk rows fold away; the rest close up.
    tl.to("#talk .fill", { opacity: 1, duration: 0.2 }, T.SKIP);
    tl.to("#talk1", { opacity: 0, duration: 0.12 }, T.SKIP);
    tl.to("#talk2", { opacity: 1, duration: 0.2 }, T.SKIP + 0.08);
    ["intro", "cues"].forEach((id) => {
      tl.to(`#r-${id}`, { scaleY: 0.5, opacity: 0, duration: 0.3, ease: "power3.in" }, T.SKIP + 0.1);
    });
    [["hip", 0], ["dd", 1], ["rlf", 2], ["llr", 3], ["llf", 4], ["lll", 5], ["vf", 6]].forEach(([id, s], k) => place(id, s, T.SKIP + 0.3 + 0.03 * k, 0.7, HOME[id]));
    ["intro", "cues"].forEach((id) => tl.to(`#s-${id}`, { y: 12, scaleY: 0.2, opacity: 0, duration: 0.35, ease: "power3.in" }, T.SKIP + 0.1));
    relay(["hip", "dd", "rlf", "llr", "llf", "lll", "vf"], T.SKIP + 0.35);
    tl.to("#mt-intro", { opacity: 0, y: -8, duration: 0.2 }, T.SKIP + 0.3);
    tl.fromTo("#mt-hip", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, T.SKIP + 0.4);
    // Drag Low lunge right to the top: it lifts with a little squash, leans as it moves, lands with a bounce.
    const L0 = D.drag;
    tl.to("#r-llr", { scaleY: 0.9, scaleX: 1.03, duration: 0.08 }, L0);
    tl.to("#r-llr", { scaleX: 1.04, scaleY: 1.04, duration: 0.4, ease: JELLY }, L0 + 0.08);
    tl.to("#r-llr .rbg", { boxShadow: "0 18px 40px rgba(32,32,36,0.20), 0 4px 10px rgba(32,32,36,0.10)", duration: 0.25 }, L0 + 0.05);
    tl.to("#r-llr", { y: (0 - HOME.llr) * P, duration: 1.1, ease: "power2.inOut" }, L0 + 0.12);
    tl.to("#r-llr", { rotation: -1.6, duration: 0.45, ease: "power2.out" }, L0 + 0.12);
    tl.to("#r-llr", { rotation: 0, duration: 0.6, ease: "elastic.out(1, 0.6)" }, L0 + 0.7);
    [["rlf", 3], ["dd", 2], ["hip", 1]].forEach(([id, s], k) => place(id, s, L0 + 0.3 + 0.27 * k, 0.6, HOME[id]));
    tl.to("#s-llr", { y: -9, scaleY: 1.8, duration: 0.3, ease: "power2.out" }, L0 + 0.05);
    relay(["llr", "hip", "dd", "rlf", "llf", "lll", "vf"], L0 + 0.2, 1.0);
    tl.to("#s-llr", { y: 0, scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.35)" }, T.DROP);
    tl.to("#r-llr", { scaleY: 0.9, scaleX: 1.04, duration: 0.09 }, T.DROP);
    tl.to("#r-llr", { scaleX: 1, scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.4)" }, T.DROP + 0.09);
    tl.to("#r-llr .rbg", { boxShadow: "0 0px 0px rgba(32,32,36,0)", duration: 0.3 }, T.DROP);
    tl.to("#mt-hip", { opacity: 0, y: -8, duration: 0.2 }, T.DROP);
    tl.fromTo("#mt-llr", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, T.DROP + 0.1);
    // ⋯ opens the row's tools in place; the rows below make room.
    const EX = 92;
    tl.fromTo("#r-llr .rbg", { height: 86, backgroundColor: "#ffffff" }, { height: 86 + EX, backgroundColor: "#fdf1f6", duration: 0.5, ease: JELLY }, T.EXPAND);
    tl.fromTo("#strip", { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, T.EXPAND + 0.08);
    [["hip", 1], ["dd", 2], ["rlf", 3], ["llf", 4], ["lll", 5], ["vf", 6]].forEach(([id, s], k) => place(id, s, T.EXPAND + 0.05 + 0.03 * k, 0.6, HOME[id], EX));
    // 1× ▾ opens the speed menu; 0.75× picks it; the row shows 0.75× and its new length.
    tl.set("#menu", { y: R0 + P + 82 }, 0);
    tl.fromTo("#menu", { opacity: 0, scale: 0.9, y: R0 + P + 72 }, { opacity: 1, scale: 1, y: R0 + P + 82, duration: 0.35, ease: "back.out(2)" }, T.SPEEDMENU);
    tl.to("#p075", { backgroundColor: "#202024", color: "#ffffff", duration: 0.12 }, T.SPEED - 0.05);
    tl.to("#p1", { backgroundColor: "#f3f3f4", color: "#202024", duration: 0.12 }, T.SPEED - 0.05);
    tl.to("#menu", { opacity: 0, scale: 0.94, duration: 0.2, ease: "power2.in" }, T.SPEED + 0.15);
    tl.to("#chip1", { opacity: 0, duration: 0.12 }, T.SPEED + 0.2);
    tl.to("#chip2", { opacity: 1, duration: 0.2 }, T.SPEED + 0.25);
    tl.fromTo("#llr-tag", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: JELLY }, T.SPEED + 0.25);
    tl.to("#s-llr", { width: W.llr / 0.75, duration: 0.9, ease: "elastic.out(1, 0.4)" }, T.SPEED + 0.25);
    Wset("llr", W.llr / 0.75); Wset("copy", W.llr);
    relay(["llr", "hip", "dd", "rlf", "llf", "lll", "vf"], T.SPEED + 0.25, 0.9);
    tl.to("#r-llr .t1", { opacity: 0, y: -8, duration: 0.18 }, T.SPEED + 0.25);
    tl.fromTo("#llr-t2", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, T.SPEED + 0.3);
    // Duplicate: a copy slides open under it.
    tl.set("#r-copy", { y: EX }, 0);
    tl.fromTo("#r-copy", { opacity: 0, y: EX + 20, scaleY: 0.6 }, { opacity: 1, y: P + EX, scaleY: 1, duration: 0.7, ease: JELLY }, T.DUP + 0.05);
    tl.fromTo("#r-copy .grip, #r-copy .more", { opacity: 1, x: 0 }, { opacity: 1, x: 0, duration: 0.01 }, T.DUP);
    tl.set("#r-copy .t1, #r-copy .ptag", { x: -64 }, T.DUP);
    tl.set("#r-copy .name", { x: 40 }, T.DUP);
    [["hip", 2], ["dd", 3], ["rlf", 4], ["llf", 5], ["lll", 6], ["vf", 7]].forEach(([id, s], k) => place(id, s, T.DUP + 0.08 + 0.03 * k, 0.6, HOME[id], EX));
    tl.set("#s-copy", { x: 0, opacity: 1 }, T.DUP + 0.05);
    tl.fromTo("#s-copy", { scaleY: 2.4 }, { scaleY: 1, duration: 0.7, ease: JELLY }, T.DUP + 0.08);
    relay(["llr", "copy", "hip", "dd", "rlf", "llf", "lll", "vf"], T.DUP + 0.05, 0.85);
    tl.fromTo("#r-copy .rbg", { backgroundColor: "#f6eefc" }, { backgroundColor: "#ffffff", duration: 1.2 }, T.DUP + 0.4);
    // Done editing: the tools fold away, the list settles into my order.
    tl.to("#strip", { opacity: 0, duration: 0.2 }, T.DONE);
    tl.to("#r-llr .rbg", { height: 86, backgroundColor: "#ffffff", duration: 0.45, ease: "power3.out" }, T.DONE);
    tl.to("#r-copy", { y: P, duration: 0.55, ease: JELLY }, T.DONE + 0.05);
    [["hip", 2], ["dd", 3], ["rlf", 4], ["llf", 5], ["lll", 6], ["vf", 7]].forEach(([id, s], k) => place(id, s, T.DONE + 0.05 + 0.02 * k, 0.55, HOME[id], 0));
    tl.to(["#edith", "#talk", "#done"], { opacity: 0, duration: 0.25 }, T.DONE + 0.05);
    tl.to("#editlink", { opacity: 1, duration: 0.3 }, T.DONE + 0.25);
    tl.to(".row .grip, .row .more", { opacity: 0, x: -10, duration: 0.3 }, T.DONE + 0.05);
    tl.to(".row .t1, .row .ptag, #r-llr .t2", { x: 0, duration: 0.4, ease: "power3.out" }, T.DONE + 0.1);
    tl.to(".row .name, .row .rtag", { x: 0, duration: 0.4, ease: "power3.out" }, T.DONE + 0.1);
    tl.add(() => {}, T.DONE + 0.2);

    window.__timelines["walk"] = tl;
  </script>
</template>
"""

if __name__ == "__main__":
    build()
