"""Builds the FitQ walkthrough (index.html + compositions/walk.html).

usage: python3 build.py
A calm, step-by-step walkthrough: a Chrome window stays on screen the whole time, the real YouTube page (recorded
footage) sits in it, and a drawn FitQ card (laid out after ref/card-*.jpg, screenshots of the live card on main)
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
ICON = ("screen", WIN_X + WIN_W - 118, WIN_Y + 61)  # the FitQ icon in the toolbar

# The moves on the card: FitQ's real cut of the HIIT class (ref/h-card-*.jpg).
ROWS = [
    ("jj", "Jumping jacks", "1:03", None),
    ("hk", "High knees, butt kicks", "1:01", None),
    ("spj", "Sumo pop jack", "1:01", None),
    ("sal", "Squat, alternating leg lift", "1:02", None),
    ("rip", "Run in place", "1:01", None),
    ("sak", "Squat and kick", "1:03", None),
    ("ibs", "Invisible ball slam", "0:59", None),
    ("jr", "Jump rope", "1:01", None),
    ("ss", "Scissor squat", "1:00", None),
]
ROW0, PITCH = 740, 98  # authored px (card at 2x)
SECS = {"jj": 63, "hk": 61, "spj": 61, "sal": 62, "rip": 61, "sak": 63, "ibs": 59, "jr": 61, "ss": 60}
REST = [63, 61, 61, 61, 62, 41, 20, 63, 59, 62, 60, 36, 25, 47]  # the moves after Scissor squat, as FitQ cut them
BAR_X, BAR_Y, BAR_W, GAP = 28, 676, 1088, 3  # the bar drawn on the player (page px)


# The comments under the video, drawn (ref/h-comments.jpg for the layout). The texts are real comments on this video,
# shortened; names and pictures are left out on purpose (grey bars, plain circles). hl = the four requests that light up.
COMMENTS = [
    ("She doesn’t know how much she’s changing ppl’s lives fr", "3K", False, "#c9b7a6", 120),
    ("This workout made me realize how much I hate jumping jacks!", "814", True, "#a9c1e6", 96),
    ("ts isnt for the weak. i only did 10 minutes of this and I’m dying.", "331", False, "#d8b3c5", 84),
    ("i cant rlly keep up w her", "2", True, "#b8d4c0", 110),
    ("had to stop at the 10:00 mark because I got a stitch", "36", True, "#e2c49f", 90),
    ("Doing 10 second breaks after 45 seconds of intensity seems to be a bit much.", "2", True, "#c3b6e2", 104),
    ("there is 1 set which we have to do twice.", "4", False, "#9fb7c9", 78),
]
CM_TOP, CM_PITCH = 150, 118
VARIANT = "vB"  # vA: the title in near-black; vB: the title in the FitQ gradient
ROOM = "gym-home.jpg"  # the room behind the phone
THUMB_UP = '<svg viewBox="0 0 20 20"><path d="M6 9v8H3V9zM6 9l3.5-6c1.2 0 2 1 1.7 2.2L10.6 8H16a1.5 1.5 0 0 1 1.5 1.8l-1.2 6A1.5 1.5 0 0 1 14.8 17H6" fill="none" stroke="#0f0f0f" stroke-width="1.4" stroke-linejoin="round"/></svg>'
THUMB_DN = '<svg viewBox="0 0 20 20" style="transform: rotate(180deg)"><path d="M6 9v8H3V9zM6 9l3.5-6c1.2 0 2 1 1.7 2.2L10.6 8H16a1.5 1.5 0 0 1 1.5 1.8l-1.2 6A1.5 1.5 0 0 1 14.8 17H6" fill="none" stroke="#0f0f0f" stroke-width="1.4" stroke-linejoin="round"/></svg>'


def comments_html():
    out, k = [], 0
    for i, (text, likes, hl, col, hw) in enumerate(COMMENTS):
        words = "".join(f'<span class="w">{w} </span>' for w in text.split(" "))
        puffs = ""
        if hl:
            puffs = ""
        cid = f' id="cm{k}"' if hl else ""
        out.append(f'<div class="cm{" hlc" if hl else ""}"{cid} style="top: {CM_TOP + i * CM_PITCH}px"><div class="hl" style="width: {round(len(text) * 10.4 + 110)}px"></div><div class="av" style="background: {col}"></div>'
                   f'<div class="hn" style="width: {hw}px"></div><div class="tx">{words}</div>{puffs}<div class="ac">{THUMB_UP}<span>{likes}</span>{THUMB_DN}<b style="font-weight: 600; color: #0f0f0f">Reply</b></div></div>')
        k += 1 if hl else 0
    return "\n              ".join(out)


SIDE = [("BfmvnEuUxek", "Get STRONG at Home | 15 Min Full Body Calisthenics (No Equipment)", "Lucie Braunschweig - Home Workout"),
        ("dSk7HIa7fYE", "Full Body Relaxing Stretch | 30 minute Relaxation Pilates Exercises", "Flow with Mira"),
        ("q-ERVK8SAYU", "Gentle Yoga Flow - 20 Minute Morning Yoga Sequence for All levels", "Yoga with Tracie"),
        ("uIg9irw39O0", "Pilates Lower Body Stretch Workout for Beginners: 20 minutes", "Flow with Mira"),
        ("TyC2QERXIZw", "20 Min Full Body Vinyasa Flow | Flexibility and Strength", "flowwithfafi"),
        ("QwrpxRJqdWE", "15 min Full Body Workout | Intermediate Pilates", "Flow with Mira")]
COMMENTS_HTML = comments_html()
SIDE_HTML = "\n              ".join(f'<div class="sd" style="top: {10 + i * 140}px"><img src="assets/thumbs/{v}.jpg" alt="" /><b>{t}</b><span>{c}</span></div>' for i, (v, t, c) in enumerate(SIDE))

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


def click(label, box, dwell=0.22, hold=0.0, drag_to=None, drag_dur=0.0, el=None, tip=False):
    """The target itself presses down and springs back (el, a selector); a small ripple at the pointer; a label with
    the button's own words only where the target is hard to read (tip). box = (space, x, y, w, h)."""
    global T
    BEATS.append(("ring", T, box, label, el, tip))
    T += dwell
    BEATS.append(("press", T, drag_to, drag_dur))
    if drag_to:
        BEATS.append(("ptr", T + 0.12, drag_dur, drag_to))
    T += 0.12 + drag_dur
    BEATS.append(("unring", T + 0.25))
    T += hold


# Step 1: the problem first: the comments under the video ask for changes only the creator could make.
at(0.0)
step(1)
START_PT = ("page", 1010, 640)
rest(0.35)
SCROLL1 = T  # the page scrolls down to the comments
move(("page", 820, 560), 1.0)
rest(0.15)
HL = []
for k in range(4):  # four requests pop out, one after another
    HL.append(round(T, 3))
    rest(0.5)
rest(0.6)
EVAP = T  # they drift up and away like steam
rest(1.25)
SCROLL2 = T  # back up to the video
rest(0.8)
ICONGO = T
move(ICON, 1.1)
click("FitQ", ("screen", ICON[1] - 20, ICON[2] - 20, 40, 40), hold=0.0)
OPEN = T  # the card appears
rest(0.4)
move(("page", 1050, 430), 1.0)
rest(2.3)
JUMPX = rowc(1, 200)
move(("page",) + JUMPX, 0.8)
click("High knees, butt kicks", ("card", 32, ROW0 + PITCH, 656, 98), el="#r-hk")
JUMP = T
rest(1.2)

# Step 2: edit the moves (the short's rhythm: one move, one tap).
step(2)
EDITLINK = card(640, 709)
move(("page",) + EDITLINK, 0.75)
click("Edit moves", ("card", 560, 682, 144, 52), el="#editlink")
EDIT = T
rest(0.6)
MOREJ = card(642, ROW0 + 49)
move(("page",) + MOREJ, 0.6)
click("⋯", ("card", 616, ROW0 + 22, 54, 54), el="#r-jj .more", tip=True)
EXPJ = T
rest(0.45)
SKJ = card(458, ROW0 + 137)
move(("page",) + SKJ, 0.5)
click("Skip", ("card", 424, ROW0 + 108, 72, 58), el="#skj")
SKIPJ = T
rest(0.6)
MORE = card(642, ROW0 + PITCH + 49)
move(("page",) + MORE, 0.6)
click("⋯", ("card", 616, ROW0 + PITCH + 22, 54, 54), el="#r-hk .more", tip=True)
EXPAND = T
rest(0.45)
CHIP = card(118, ROW0 + PITCH + 98 + 38)
move(("page",) + CHIP, 0.5)
click("1× ▾", ("card", 52, ROW0 + PITCH + 98 + 10, 134, 58), el="#chip")
SPEEDMENU = T
rest(0.3)
P075 = card(116, ROW0 + PITCH + 98 + 160)
move(("page",) + P075, 0.45)
click("0.75×", ("card", 64, ROW0 + PITCH + 98 + 132, 108, 56), el="#p075")
SPEED = T
rest(0.6)
DUPL = card(318, ROW0 + PITCH + 98 + 38)
move(("page",) + DUPL, 0.5)
click("Duplicate", ("card", 232, ROW0 + PITCH + 98 + 10, 176, 58), el="#dupl")
DUP = T
rest(0.6)
DONE = card(576, 695)
move(("page",) + DONE, 0.65)
click("Done editing", ("card", 466, 666, 220, 58), el="#done")
DONEAT = T
rest(0.4)
# The other playback settings, briefly: the list cascades in so it reads as many settings; Mirror video as the example.
GEARB = card(604, 80)
move(("page",) + GEARB, 0.55)
click("Playback settings", ("card", 578, 54, 52, 52), el="#gear")
SETS = T
rest(1.45)
MIRRORY = 358  # Mirror video's switch (card px)
move(("page",) + card(644, MIRRORY), 0.5)
click("Mirror video", ("card", 598, MIRRORY - 26, 92, 52), el="#tg1")
MIRROR = T
rest(1.1)
BACKB = card(84, 74)
move(("page",) + BACKB, 0.45)
click("‹ Back", ("card", 40, 50, 110, 48), el="#sets-back")
SETSBACK = T
rest(0.25)

# Step 3: Save for next time: my version, mirror included; then watch it big.
step(3)
SAVE = card(590, 576)
move(("page",) + SAVE, 0.7)
click("Save for next time", ("card", 448, 552, 244, 48), el="#save", tip=True)
SAVEAT = T
rest(1.1)
YTHOVER = T
move(("page", 1102, 671), 0.55)
click("Full screen", ("page", 1084, 655, 36, 32), tip=True)
FS = T
rest(2.3)
move(("screen", 1858, 1034), 0.45)
click("Exit full screen", ("screen", 1838, 1014, 40, 40))
FSOUT = T
rest(0.4)

# Step 4: My Week: import a playlist, then plan the week by dragging onto days.
step(4)
SCHB = card(204, 189)
move(("page",) + SCHB, 0.75)
click("Schedule this video", ("card", 32, 158, 344, 62), el="#sched")
SCH = T
rest(0.55)
SATB = card(632, 466)
move(("page",) + SATB, 0.6)
click("Sat 12", ("card", 591, 402, 82, 128), el="#pk-sat")
SATP = T
rest(0.8)
VIEWB = card(548, 314)
move(("page",) + VIEWB, 0.65)
click("View in My Week →", ("card", 426, 294, 244, 44), el="#confirm u")
WK = T
rest(0.2)
move(("page", 760, 520), 0.8)
rest(0.9)

# Step 5: take my version with me: Open on phone.
step(5)
move(("page", 926, 286), 0.8)
click("Intense HIIT workout to lose weight", ("page", 850, 214, 152, 144), el="#wk-card")
DETAILS = T
rest(0.6)
move(("page", 1284, 399), 0.7)
click("Open on phone", ("page", 1204, 384, 180, 32), el="#dt-phone")
QR = T
rest(0.7)
PHONE = T  # the phone slides in and scans
rest(1.2)
GYM = T  # the phone leaves the desk: the gym
rest(1.0)
SHEET = T  # a tap on "My version": what this version changes
rest(2.3)
CLOSE = T
rest(0.3)
TAPAT = T + 0.45  # a finger taps Start on the phone
rest(0.8)
PLAY = T
rest(1.1)
LAND = T  # the phone turns sideways: full-screen video, a small timer
rest(2.9)
OUTRO = T
rest(2.3)
DUR = round(T, 2)

# Camera targets: (time, zoom, focus x, focus y) in page px.
CAM = [
    (0.0, 1.0, 800, 450),
    (HL[0] - 0.5, 1.12, 600, 470),
    (SCROLL2 - 0.2, 1.0, 800, 450),
    (JUMP - 1.1, 1.3, 1130, 405),  # one steady close-up for all the card work: edit, settings, save, schedule
    (WK + 0.1, 1.0, 800, 450),
    (DETAILS, 1.12, 1000, 380),
    (OUTRO, 1.0, 800, 450),
]
CAM_W = 4.2
WZ0 = 1.18  # the opening: close on the toolbar corner, then the whole window
WZ_ORIGIN = (ICON[1] - 40, WIN_Y + 6)


def wz_at(t):
    a0, d0 = ICONGO, 1.0  # push in on the toolbar as the pointer heads for the icon
    a, d = OPEN + 0.1, 1.2  # and back out once the card is out
    if t <= a0:
        return 1.0
    if t < a0 + d0:
        return 1.0 + (WZ0 - 1.0) * ease((t - a0) / d0)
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
    start_pt = START_PT
    ptr = []
    wz = [wz_at(i / FPS) for i in range(n)]
    for i in range(n):
        t = i / FPS
        cam = camtrack[i]
        prev, cur = start_pt, start_pt
        pos = None
        for pb in [b for b in BEATS if b[0] == "path"]:
            pts = pb[2]
            if pts[0][0] <= t <= pts[-1][0]:
                j = max(k for k in range(len(pts)) if pts[k][0] <= t)
                a, b = pts[j], pts[min(j + 1, len(pts) - 1)]
                u = 0 if b[0] == a[0] else (t - a[0]) / (b[0] - a[0])
                pos = to_screen(("page", a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u), cam)
        for m in moves if pos is None else []:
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
        "hold": [], "hl": HL,
        "steps": STEP_AT,
        "t": {k: round(v, 3) for k, v in globals().items() if k in ("SCROLL1", "EVAP", "SCROLL2", "OPEN", "EDIT", "EXPJ", "SKIPJ", "EXPAND", "SPEEDMENU", "SPEED", "DUP", "SAVEAT", "SETS", "MIRROR", "SETSBACK", "YTHOVER", "FS", "FSOUT", "SCH", "SATP", "WK", "DETAILS", "QR", "PHONE", "GYM", "SHEET", "CLOSE", "TAPAT", "PLAY", "LAND", "JUMP", "OUTRO") or k == "DONEAT"},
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
    segs_html.append(f'<div class="seg" id="s-copy" style="width: {round(61 * pxs / 0.75, 2)}px; background: {colr["hk"]}"></div>')
    data["seg"] = segdata
    data["gap"] = GAP
    rows_html = []
    for slot, (rid, name, time, tag) in enumerate(ROWS):
        tg = f'<div class="rtag" style="left: {24 + len(name) * 14.6 + 18:.0f}px">{tag}</div>' if tag else ""
        extra = ""
        if rid == "jj":
            extra = ('<div class="skipped" id="jj-restore">Restore</div>'
                     '<div class="strip" id="strip-j"><div class="chip">1× ▾</div>'
                     '<div class="dupl"><svg viewBox="0 0 20 20"><rect x="6.5" y="6.5" width="10" height="10" rx="2.5" fill="none" stroke="#202024" stroke-width="1.8"/><path d="M13.5 4.5 V4 a1.5 1.5 0 0 0 -1.5 -1.5 H5 A2.5 2.5 0 0 0 2.5 5 v7 a1.5 1.5 0 0 0 1.5 1.5 h0.5" fill="none" stroke="#202024" stroke-width="1.8"/></svg>Duplicate</div>'
                     '<div class="skp" id="skj">Skip</div></div>')
        if rid == "hk":
            extra = ('<div class="ptag" id="hk-tag">0.75×</div><div class="time t2" id="hk-t2">1:21</div>'
                     '<div class="strip" id="strip"><div class="chip" id="chip"><span id="chip1">1× ▾</span><span id="chip2">0.75× ▾</span></div>'
                     '<div class="dupl" id="dupl"><svg viewBox="0 0 20 20"><rect x="6.5" y="6.5" width="10" height="10" rx="2.5" fill="none" stroke="#202024" stroke-width="1.8"/><path d="M13.5 4.5 V4 a1.5 1.5 0 0 0 -1.5 -1.5 H5 A2.5 2.5 0 0 0 2.5 5 v7 a1.5 1.5 0 0 0 1.5 1.5 h0.5" fill="none" stroke="#202024" stroke-width="1.8"/></svg>Duplicate</div>'
                     '<div class="skp">Skip</div></div>')
        rows_html.append(
            f'<div class="row" id="r-{rid}" style="top: {ROW0 + slot * PITCH}px"><div class="rbg"></div><div class="grip"></div>'
            f'<div class="name">{name}</div>{tg}<div class="time t1">{time}</div>{extra}<div class="more">⋯</div><div class="rule"></div></div>'
        )
    rows_html.insert(
        2,
        f'<div class="row" id="r-copy" style="top: {ROW0}px"><div class="rbg"></div><div class="grip"></div><div class="name">High knees, butt kicks</div>'
        f'<div class="ptag" style="opacity: 1">Copy</div><div class="time t1">1:21</div><div class="more">⋯</div><div class="rule"></div></div>',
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
        "__AD__": f"{JUMP + 0.12:.3f}",
        "__JV__": f"{JUMP + 0.12:.3f}", "__JD__": f"{WK + 0.6 - JUMP - 0.12:.3f}",
        "__VARIANT__": VARIANT, "__GYM__": ROOM, "__FSV__": f"{FS:.3f}", "__FSD__": f"{FSOUT + 0.6 - FS:.3f}", "__FSM__": f"{50.4 + FS - (JUMP + 0.12):.3f}", "__COMMENTS__": COMMENTS_HTML, "__SIDE__": SIDE_HTML, "__CMTOP__": str(CM_TOP), "__CMPITCH__": str(CM_PITCH),
        "__PLAYV__": f"{PLAY:.3f}", "__PLAYD__": f"{LAND + 0.8 - PLAY:.3f}",
        "__LANDV__": f"{LAND + 0.3:.3f}", "__LANDD__": f"{OUTRO + 0.6 - LAND - 0.3:.3f}",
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
    #gym { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; opacity: 0; overflow: hidden; }
    #gym::before { content: ""; position: absolute; inset: -60px; background: url("assets/__GYM__") center / cover no-repeat; filter: blur(18px) saturate(0.82) brightness(1.04); }
    #gym::after { content: ""; position: absolute; inset: 0; background:
      radial-gradient(70% 60% at 50% 46%, rgb(255 255 255 / 0.10) 0%, rgb(255 255 255 / 0) 60%),
      radial-gradient(120% 110% at 50% 45%, rgb(0 0 0 / 0) 55%, rgb(20 16 14 / 0.22) 100%),
      linear-gradient(180deg, rgb(255 255 255 / 0) 62%, rgb(255 255 255 / 0.55) 88%, rgb(255 255 255 / 0.7) 100%); }
    #fs { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; background: #000; z-index: 89; opacity: 0; overflow: hidden; transform-origin: 50% 50%; }
    #fs-vid { position: absolute; inset: 0; transform: scaleX(-1); }
    #fs-foot { position: absolute; left: -27.6px; top: -115.7px; width: 2762.6px; height: 1554px; }
    #fs-chip { position: absolute; right: 40px; top: 34px; height: 52px; padding: 0 18px 0 12px; border-radius: 26px; background: rgb(28 28 31 / 0.82); color: #fff; display: flex; align-items: center; gap: 12px; font-size: 20px; box-shadow: 0 6px 18px rgb(0 0 0 / 0.3); }
    #fs-chip img { width: 28px; height: 28px; } #fs-chip em { font-style: normal; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 24px; padding-left: 12px; border-left: 1px solid rgb(255 255 255 / 0.3); }
    #fs-ver { position: absolute; left: 0; right: 0; bottom: 0; height: 300px; padding: 150px 0 0 64px; background: linear-gradient(180deg, rgb(0 0 0 / 0), rgb(0 0 0 / 0.55)); opacity: 0; }
    #fs-vt { font-size: 60px; font-weight: 700; letter-spacing: -0.03em; background: linear-gradient(95deg, #ff6aa8 0%, #c98cf0 55%, #9aa8ff 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
    #fs-vs { display: block; margin-top: 8px; font-size: 24px; color: rgb(255 255 255 / 0.82); } #fs-vs s { color: rgb(255 255 255 / 0.55); } #fs-vs b { font-weight: 600; color: #fff; }
    #fs-exit { position: absolute; right: 44px; bottom: 30px; width: 34px; height: 34px; opacity: 0.85; }
    #phone-shadow { position: absolute; left: 0; top: 0; width: 520px; height: 60px; border-radius: 50%; background: radial-gradient(closest-side, rgb(20 16 14 / 0.38), rgb(20 16 14 / 0)); filter: blur(10px); opacity: 0; z-index: 91; }
    #win { transform-origin: 0 0; position: absolute; left: __WINX__px; top: __WINY__px; width: __WINW__px; height: calc(__BARH__px + __VIEWH__px); border-radius: 14px;
      overflow: hidden; background: #fff; box-shadow: 0 0 0 1px rgb(32 32 36 / 0.10), 0 30px 80px rgb(32 32 36 / 0.16), 0 6px 18px rgb(32 32 36 / 0.08); }
    #tabs { position: absolute; left: 0; top: 0; width: 100%; height: 40px; background: #dfe1e5; }
    .light { position: absolute; top: 14px; width: 12px; height: 12px; border-radius: 50%; }
    #tab { position: absolute; left: 88px; top: 6px; width: 290px; height: 34px; border-radius: 10px 10px 0 0; background: #fff; display: flex; align-items: center; gap: 9px; padding: 0 14px; font-size: 13px; white-space: nowrap; overflow: hidden; }
    #tab i { width: 18px; height: 13px; border-radius: 4px; background: #ff0033; position: relative; flex: none; }
    #tab i::after { content: ""; position: absolute; left: 7px; top: 3.5px; border-left: 5px solid #fff; border-top: 3px solid transparent; border-bottom: 3px solid transparent; }
    .tabx { position: absolute; top: 6px; width: 250px; height: 34px; border-radius: 10px 10px 0 0; display: flex; align-items: center; gap: 9px; padding: 0 14px; font-size: 13px; white-space: nowrap; opacity: 0; }
    #tab2 { left: 380px; } #tab3 { left: 632px; } .tabx img { width: 16px; height: 16px; }
    .tabx b { width: 16px; height: 16px; border-radius: 4px; background: #4a6ee0; }
    #addr span { position: absolute; left: 18px; } #ad2, #ad3 { opacity: 0; }
    #tool { position: absolute; left: 0; top: 40px; width: 100%; height: 44px; background: #fff; border-bottom: 1px solid #e3e3e6; }
    .nav { position: absolute; top: 14px; width: 16px; height: 16px; }
    #addr { position: absolute; left: 120px; top: 6px; width: 1300px; height: 32px; border-radius: 16px; background: #f1f3f4; font-size: 14px; color: #3c4043; display: flex; align-items: center; padding-left: 18px; }
    #ext-fq { position: absolute; right: 106px; top: 9px; width: 26px; height: 26px; }
    #ext-pz { position: absolute; right: 66px; top: 11px; width: 22px; height: 22px; }
    #ext-me { position: absolute; right: 22px; top: 9px; width: 26px; height: 26px; border-radius: 50%; background: #c7c7cc; }
    #view { position: absolute; left: 0; top: __BARH__px; width: 100%; height: __VIEWH__px; overflow: hidden; background: #fff; }
    #cam { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; transform-origin: 0 0; }
    #page { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; }
    #pg-jm-box { position: absolute; left: 16px; top: 67px; width: 1112px; height: 626px; overflow: hidden; opacity: 0; border-radius: 12px; }
    #pg-jm { position: absolute; left: -16px; top: -67px; width: 1600px; height: 900px; transform: scaleX(-1); transform-origin: 572px 50%; }
    #ytctl { position: absolute; left: 16px; top: 613px; width: 1112px; height: 80px; border-radius: 0 0 12px 12px; opacity: 0; background: linear-gradient(180deg, rgb(0 0 0 / 0), rgb(0 0 0 / 0.55)); }
    #ytctl svg { position: absolute; right: 26px; bottom: 16px; width: 30px; height: 30px; }
    #adcover { position: absolute; left: 1141px; top: 66px; width: 450px; height: 174px; background: #fff; }
    #adcover img { position: absolute; left: 0; top: 0; width: 220px; height: 124px; border-radius: 10px; object-fit: cover; }
    #adcover b, .sd b { position: absolute; left: 232px; top: 2px; width: 210px; font-size: 15px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; } #adcover span, .sd span { position: absolute; left: 232px; top: 50px; font-size: 13px; color: #606066; }
    #below { position: absolute; left: 0; top: 900px; width: 1600px; height: 1000px; background: #fff; font-family: Roboto, "Geist", sans-serif; }
    #cm-head { position: absolute; left: 22px; top: 18px; display: flex; gap: 40px; align-items: center; } #cm-head b { font-size: 26px; } #cm-head span { font-size: 17px; }
    #cm-add { position: absolute; left: 22px; top: 82px; width: 1090px; height: 44px; border-bottom: 1px solid #ccc; } #cm-add i { position: absolute; left: 0; top: 2px; width: 34px; height: 34px; border-radius: 50%; background: #b9c4e8; }
    #cm-add span { position: absolute; left: 52px; top: 8px; font-size: 17px; color: #606066; }
    .cm { position: absolute; left: 22px; width: 1090px; height: 110px; transform-origin: 0 40%; }
    .cm .hl { position: absolute; left: -18px; top: -14px; height: 108px; border-radius: 20px; background: #ffffff; opacity: 0; box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 10px 30px rgb(20 20 30 / 0.10); }
    .cm .av { position: absolute; left: 0; top: 2px; width: 44px; height: 44px; border-radius: 50%; }
    .cm .hn { position: absolute; left: 62px; top: 4px; height: 13px; border-radius: 7px; background: #e3e3e8; }
    .cm .tx { position: absolute; left: 62px; top: 25px; font-size: 21px; color: #0f0f0f; white-space: nowrap; }
    .cm .tx span { display: inline-block; white-space: pre; }
    .cm .ac { position: absolute; left: 62px; top: 62px; display: flex; gap: 14px; align-items: center; font-size: 14px; color: #606066; }
    .cm .ac svg { width: 20px; height: 20px; }
    .puff { position: absolute; width: 60px; height: 60px; border-radius: 50%; opacity: 0; background: radial-gradient(circle, rgb(255 255 255 / 0.95) 0%, rgb(253 226 238 / 0.7) 40%, rgb(253 226 238 / 0) 70%); filter: blur(4px); }
    .sd { position: absolute; left: 1141px; width: 450px; height: 140px; } .sd img { position: absolute; left: 0; top: 0; width: 220px; height: 124px; border-radius: 10px; object-fit: cover; }
    #week, #gcal { position: absolute; left: 0; top: 0; width: 1600px; height: 900px; background: #fff; opacity: 0; z-index: 3; }
    #wk-top { position: absolute; left: 24px; right: 24px; top: 0; height: 64px; border-bottom: 1px solid #ececef; display: flex; align-items: center; gap: 10px; font-size: 15px; }
    #wk-top img { width: 22px; height: 22px; } #wk-top b { font-size: 23px; font-weight: 700; margin-right: 18px; }
    .wk-tab { padding: 6px 12px; border-radius: 8px; font-weight: 600; color: #55555c; } .wk-tab.on { background: #fdeef5; color: #202024; }
    #wk-top em { margin-left: auto; font-style: normal; color: #55555c; text-decoration: underline; }
    #wk-bar { position: absolute; left: 24px; top: 80px; height: 38px; display: flex; align-items: center; gap: 14px; font-size: 15px; }
    .wk-nav { width: 28px; height: 28px; border-radius: 8px; border: 1px solid var(--line); display: flex; align-items: center; justify-content: center; }
    #wk-bar b { font-size: 16px; } #wk-bar u { color: #55555c; margin-right: 10px; }
    .wk-btn { height: 38px; padding: 0 14px; border-radius: 9px; border: 1px solid var(--line); display: flex; align-items: center; gap: 8px; font-weight: 600; }
    #wk-grid { position: absolute; left: 24px; top: 134px; width: 1148px; height: 698px; border-radius: 14px; border: 1px solid var(--line); overflow: hidden; }
    .wk-col { position: absolute; top: 0; width: 164px; height: 698px; border-left: 1px solid #ececef; padding: 20px 16px; font-size: 14px; }
    .wk-col b { display: block; font-size: 15px; } .wk-col span { color: #6b6b73; font-size: 13px; }
    .wk-col::after { content: ""; position: absolute; left: 0; right: 0; top: 73px; height: 1px; background: #ececef; }
    #wk-card { position: absolute; left: 826px; top: 80px; width: 152px; height: 144px; border-radius: 10px; background: #fff; border: 2px solid #ececef; padding: 8px; }
    #wk-card img { width: 48px; height: 48px; border-radius: 6px; object-fit: cover; }
    #wk-card i { position: absolute; right: 10px; top: 10px; width: 24px; height: 24px; border-radius: 50%; background: #202024; color: #fff; font-size: 9px; font-style: normal; display: flex; align-items: center; justify-content: center; }
    #wk-card b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 8px; font-size: 13px; line-height: 1.3; } #wk-card span { display: block; margin-top: 4px; font-size: 12px; color: #6b6b73; }
    #wk-lib, #wk-det { position: absolute; left: 1204px; top: 134px; width: 372px; height: 700px; background: #fff; }
    #wk-lib h3 { font-size: 26px; } #wk-lib h3 small { font-weight: 400; color: #8b8b93; }
    #wk-import { position: absolute; right: 0; top: 2px; height: 36px; padding: 0 16px; border-radius: 9px; background: #202024; color: #fff; font-size: 14px; font-weight: 600; display: flex; align-items: center; }
    #wk-filters { position: absolute; left: 0; right: 0; top: 52px; height: 30px; border-radius: 8px; background: #fbf3f6; display: flex; justify-content: space-around; align-items: center; font-size: 13px; color: #55555c; }
    #wk-filters .on { color: #202024; font-weight: 600; }
    #wk-item { position: absolute; left: 0; right: 0; top: 96px; height: 76px; border-radius: 10px; border: 2px solid #f4c6d9; background: #fdf3f7; }
    #wk-item img { position: absolute; left: 6px; top: 14px; width: 70px; height: 44px; border-radius: 6px; object-fit: cover; }
    #wk-item b { position: absolute; left: 84px; top: 8px; width: 180px; font-size: 13px; line-height: 1.3; } #wk-item span { position: absolute; left: 84px; top: 44px; font-size: 12px; color: #6b6b73; }
    #wk-item em { position: absolute; left: 88px; top: 59px; font-style: normal; font-size: 10px; font-weight: 600; } #wk-item u { position: absolute; right: 10px; top: 26px; font-size: 13px; text-decoration: none; padding: 4px 8px; border: 1px solid var(--line); border-radius: 6px; background: #fff; }
    #wk-det { opacity: 0; }
    .wk-row { position: absolute; left: 0; right: 0; height: 76px; border-radius: 10px; border: 1px solid var(--line); background: #fff; }
    .wk-row .ph { position: absolute; left: 6px; top: 14px; width: 70px; height: 44px; border-radius: 6px; object-fit: cover; }
    .wk-row b { width: 190px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st3 { position: relative; width: 74px; height: 46px; } .st3 img { position: absolute; width: 58px; height: 34px; border-radius: 5px; object-fit: cover; box-shadow: 0 0 0 2px #fff; }
    .st3 img:nth-child(1) { left: 0; top: 12px; } .st3 img:nth-child(2) { left: 8px; top: 6px; } .st3 img:nth-child(3) { left: 16px; top: 0; }
    .st3.r { position: absolute; left: 6px; top: 14px; }
    .wk-pc .pth { width: 72px; height: 44px; border-radius: 6px; object-fit: cover; display: block; }
    .wk-pc b { line-height: 1.3; max-height: 34px; overflow: hidden; }
    .wk-row b { position: absolute; left: 84px; top: 14px; font-size: 13px; } .wk-row span { position: absolute; left: 84px; top: 36px; font-size: 12px; color: #6b6b73; display: flex; align-items: center; gap: 5px; }
    .wk-row u { position: absolute; right: 10px; top: 24px; font-size: 13px; text-decoration: none; padding: 4px 8px; border: 1px solid var(--line); border-radius: 6px; background: #fff; }
    .plth.b i:nth-child(1) { background: #f3dcc9; } .plth.b i:nth-child(2) { background: #f1c4b0; } .plth.b i:nth-child(3) { background: #e9b29a; }
    .wk-pc { position: absolute; top: 80px; width: 152px; height: 120px; border-radius: 10px; background: #fff; border: 2px solid #ececef; padding: 8px; }
    .wk-pc .plth, .wk-pc .ph { position: static; display: flex; width: 72px; height: 44px; border-radius: 6px; } .wk-pc b { display: block; margin-top: 10px; font-size: 13px; } .wk-pc span { display: block; margin-top: 4px; font-size: 12px; color: #6b6b73; }
    .plth { position: absolute; left: 6px; top: 14px; width: 70px; height: 44px; border-radius: 6px; overflow: hidden; display: flex; }
    .plth i { flex: 1; } .plth i:nth-child(1) { background: #f1cdb8; } .plth i:nth-child(2) { background: #c8d3f1; } .plth i:nth-child(3) { background: #d9c3ec; }
    #imp { position: absolute; left: 0; right: 0; top: 52px; height: 640px; border-radius: 12px; border: 1px solid var(--line); background: #fff; opacity: 0; overflow: hidden; }
    #imp::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: linear-gradient(90deg, #ea62a6, #b78ce7, #7695e7); }
    .imp-h { position: absolute; left: 12px; top: 16px; font-size: 14px; } .imp-close { position: absolute; right: 12px; top: 16px; font-size: 13px; color: #55555c; }
    .imp-hint { position: absolute; left: 12px; right: 12px; top: 44px; font-size: 12.5px; line-height: 1.45; color: #55555c; }
    #imp-field { position: absolute; left: 12px; top: 80px; width: 234px; height: 84px; border-radius: 9px; border: 2px solid #c8c8ce; padding: 8px 10px; font-size: 13px; line-height: 1.45; overflow: hidden; }
    #imp-ph { position: absolute; left: 10px; top: 8px; color: #8b8b93; } #imp-link { position: absolute; left: 10px; top: 8px; right: 8px; word-break: break-all; color: #202024; opacity: 0; }
    #imp-prev { position: absolute; left: 258px; top: 92px; width: 92px; height: 40px; border-radius: 9px; background: #202024; color: #fff; font-size: 14px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
    #imp-list { position: absolute; left: 12px; right: 12px; top: 178px; height: 400px; border-radius: 10px; border: 1px solid var(--line); opacity: 0; }
    #imp-list > b { position: absolute; left: 10px; top: 12px; font-size: 14px; } #imp-list > span { position: absolute; left: 10px; top: 34px; font-size: 12px; color: #6b6b73; }
    .imp-all { position: absolute; left: 10px; top: 60px; font-size: 13px; display: flex; gap: 8px; align-items: center; }
    .imp-all i, .imp-it i { width: 16px; height: 16px; border-radius: 4px; background: #202024; color: #fff; font-style: normal; font-size: 11px; display: flex; align-items: center; justify-content: center; }
    .imp-it { position: absolute; left: 4px; right: 4px; height: 50px; border-radius: 8px; background: #fdf1f6; }
    .imp-it i { position: absolute; left: 8px; top: 17px; } .ith { position: absolute; left: 32px; top: 6px; width: 64px; height: 38px; border-radius: 6px; }
    .imp-it b { position: absolute; left: 106px; top: 9px; font-size: 13px; } .imp-it em { position: absolute; left: 106px; top: 28px; font-style: normal; font-size: 12px; color: #6b6b73; }
    #imp-add { position: absolute; left: 12px; top: 586px; width: 220px; height: 40px; border-radius: 9px; background: #202024; color: #fff; font-size: 14px; font-weight: 600; display: flex; align-items: center; justify-content: center; opacity: 0; }
    #imp-cancel { position: absolute; left: 244px; top: 586px; width: 104px; height: 40px; border-radius: 9px; border: 1px solid var(--line); font-size: 14px; display: flex; align-items: center; justify-content: center; opacity: 0; }
    #mq { left: 650px; top: 150px; width: 300px; height: 360px; }
    .mq-name { position: absolute; left: 0; right: 0; top: 62px; text-align: center; font-size: 12.5px; color: #55555c; }
    #mq-qr { position: absolute; left: 70px; top: 92px; width: 160px; height: 160px; }
    #mq-scan { position: absolute; left: 64px; top: 92px; width: 172px; height: 3px; border-radius: 2px; background: linear-gradient(90deg, rgb(234 98 166 / 0), #b78ce7, rgb(118 149 231 / 0)); box-shadow: 0 0 12px #b78ce7; opacity: 0; }
    .mq-note { position: absolute; left: 0; right: 0; top: 270px; text-align: center; font-size: 12.5px; color: #55555c; } .mq-copy { position: absolute; left: 0; right: 0; top: 296px; text-align: center; font-size: 12.5px; color: #55555c; }
    .dt-back { position: absolute; left: 0; top: 14px; font-size: 14px; color: #55555c; } .dt-x { position: absolute; right: 12px; top: 10px; font-size: 20px; }
    #wk-det img { position: absolute; left: 0; top: 52px; width: 132px; height: 82px; border-radius: 10px; object-fit: cover; }
    #wk-det h3 { position: absolute; left: 148px; top: 52px; width: 224px; font-size: 22px; line-height: 1.25; }
    .dt-meta { position: absolute; left: 148px; top: 114px; font-size: 13px; color: #6b6b73; } .dt-meta em { font-style: normal; color: #202024; font-weight: 600; background: #fdeef5; padding: 1px 5px; border-radius: 4px; margin-left: 4px; }
    .dt-rule { position: absolute; left: 0; right: 0; height: 1px; background: #ececef; }
    .dt-day { position: absolute; left: 6px; top: 172px; width: 360px; height: 40px; font-size: 14px; } .dt-day svg { position: absolute; left: 0; top: 2px; }
    .dt-day b { position: absolute; left: 28px; top: 0; } .dt-day u { position: absolute; left: 28px; top: 22px; color: #55555c; font-size: 13px; }
    .dt-act { position: absolute; left: 6px; height: 32px; display: flex; align-items: center; gap: 12px; font-size: 14px; }
    #wk-toast { position: absolute; left: 708px; top: 832px; height: 34px; padding: 0 16px; border-radius: 8px; background: #202024; color: #fff; font-size: 14px; display: flex; align-items: center; opacity: 0; }
    #dim { position: absolute; inset: 0; background: rgb(32 32 36 / 0.16); opacity: 0; }
    .modal { position: absolute; left: 530px; width: 540px; border-radius: 16px; background: #fff; opacity: 0; transform-origin: 50% 40%;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.06), 0 30px 70px rgb(32 32 36 / 0.22); }
    #m1 { top: 234px; height: 283px; } #m2 { top: 194px; height: 363px; }
    .modal h3 { position: absolute; left: 22px; top: 20px; font-size: 25px; } .modal h3 span { color: #55555c; margin-right: 14px; font-weight: 400; }
    .m-x { position: absolute; right: 30px; top: 22px; font-size: 22px; } .m-sub { position: absolute; left: 22px; top: 62px; font-size: 14px; color: #55555c; }
    .m-rule { position: absolute; left: 22px; right: 22px; height: 1px; background: #ececef; }
    .m-row { position: absolute; left: 22px; right: 22px; top: 112px; height: 48px; font-size: 14px; } .m-row i { position: absolute; left: 0; top: 10px; width: 20px; height: 20px; border-radius: 4px; background: #202024; color: #fff; font-style: normal; font-size: 13px; display: flex; align-items: center; justify-content: center; }
    .m-row b { position: absolute; left: 32px; top: 2px; } .m-row span { position: absolute; left: 32px; top: 24px; color: #55555c; } .m-row em { position: absolute; right: 0; top: 4px; font-style: normal; border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; }
    .m-sel { position: absolute; left: 22px; top: 202px; font-size: 13px; color: #55555c; }
    .m-go { position: absolute; right: 22px; top: 189px; height: 43px; padding: 0 20px; border-radius: 9px; background: #202024; color: #fff; font-size: 14px; font-weight: 600; display: flex; align-items: center; }
    .m-note { position: absolute; left: 22px; top: 244px; font-size: 13px; color: #55555c; }
    .m-opt { position: absolute; left: 22px; right: 22px; height: 69px; border-radius: 10px; border: 1px solid var(--line); padding: 14px 14px; font-size: 14px; }
    .m-opt b { display: block; font-size: 15px; } .m-opt span { display: block; margin-top: 4px; color: #55555c; }
    #gc-top { position: absolute; left: 0; right: 0; top: 0; height: 160px; border-bottom: 1px solid #ececef; }
    .gc-x { position: absolute; left: 36px; top: 30px; font-size: 26px; color: #55555c; }
    #gc-title { position: absolute; left: 90px; top: 92px; font-size: 28px; color: #202024; border-bottom: 2px solid #4a6ee0; padding-bottom: 8px; width: 820px; }
    #gc-save { position: absolute; left: 1090px; top: 100px; width: 82px; height: 40px; border-radius: 20px; background: #3f6ad8; color: #fff; font-size: 15px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
    #gc-when { position: absolute; left: 90px; top: 190px; font-size: 18px; }
    #gc-desc { position: absolute; left: 90px; top: 250px; width: 760px; padding: 20px 22px; border-radius: 10px; background: #f6f7f9; font-size: 16px; line-height: 1.7; }
    #gc-desc b { display: block; font-weight: 500; } #gc-desc u { display: block; color: #3f6ad8; margin-bottom: 10px; } #gc-desc span { display: block; color: #55555c; }
    #gc-saved { position: absolute; left: 90px; top: 830px; height: 40px; padding: 0 18px; border-radius: 8px; background: #202024; color: #fff; font-size: 15px; display: flex; align-items: center; opacity: 0; }
    #outro { position: absolute; inset: 0; background: #fbfbfa; opacity: 0; z-index: 95; }
    #outro div { position: absolute; left: 0; right: 0; top: 440px; display: flex; align-items: center; justify-content: center; gap: 20px; }
    #outro img { width: 84px; height: 84px; } #outro b { font-size: 72px; font-weight: 700; letter-spacing: -0.03em; }
    #outro span { position: absolute; left: 0; right: 0; top: 570px; text-align: center; font-size: 30px; color: #55555c; }
    #sweep { position: absolute; left: 16px; top: 68px; width: 420px; height: 625px; opacity: 0;
      background: linear-gradient(90deg, rgb(234 98 166 / 0) 0%, rgb(234 98 166 / 0.38) 30%, rgb(183 140 231 / 0.46) 52%, rgb(118 149 231 / 0.38) 74%, rgb(118 149 231 / 0) 100%); }
    #bar { position: absolute; left: __BARX__px; top: __BARY__px; width: __BARW__px; height: 7px; }
    .seg { position: absolute; left: 0; top: 0; height: 7px; border-radius: 4px; transform-origin: 50% 50%; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.5); }
    #bhead { position: absolute; left: -7px; top: -4px; width: 15px; height: 15px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.35); }
    /* The FitQ card, authored at 2x. */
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
    #sets { position: absolute; left: 0; top: 0; width: 720px; height: 1560px; background: #fff; z-index: 30; opacity: 0; }
    #st-sweep { position: absolute; left: 20px; right: 20px; top: 0; height: 130px; border-radius: 18px; opacity: 0;
      background: linear-gradient(90deg, rgb(234 98 166 / 0.10), rgb(183 140 231 / 0.16), rgb(118 149 231 / 0.10)); }
    #sets-back { position: absolute; left: 40px; top: 52px; font-size: 27px; color: #55555c; }
    .st-title { position: absolute; left: 0; right: 0; top: 50px; text-align: center; font-size: 29px; font-weight: 700; }
    .st-x { position: absolute; right: 40px; top: 42px; font-size: 40px; color: #55555c; }
    .st-rule { position: absolute; left: 36px; right: 36px; height: 2px; background: #ececef; }
    .st-row { position: absolute; left: 36px; right: 36px; height: 140px; }
    .st-row b { position: absolute; left: 0; top: 0; font-size: 28px; font-weight: 500; } .st-row span { position: absolute; left: 0; top: 44px; width: 520px; font-size: 24px; line-height: 1.45; color: #6e6e73; }
    .tg { position: absolute; right: 0; top: 22px; width: 92px; height: 52px; border-radius: 26px; background: #5f5f66; }
    .tg em { position: absolute; left: 6px; top: 6px; width: 40px; height: 40px; border-radius: 50%; background: #fff; }
    #seg { position: absolute; right: 36px; top: 626px; width: 390px; height: 56px; border-radius: 12px; border: 2px solid #e5e5e8; display: flex; font-size: 26px; overflow: hidden; display: none; }
    #seg span { flex: 1; display: flex; align-items: center; justify-content: center; border-left: 2px solid #e5e5e8; } #seg span:first-child { border-left: 0; }
    .st-cues { position: absolute; left: 36px; top: 700px; font-size: 26px; font-weight: 600; color: #6e6e73; }
    #lower { position: absolute; left: 0; top: 0; width: 720px; height: 1560px; }
    #flash { position: absolute; left: 16px; top: 68px; width: 1112px; height: 625px; background: #fff; opacity: 0; }
    #cnt { position: absolute; right: 36px; top: 330px; height: 50px; width: 220px; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 40px; text-align: right; }
    #cnt span { position: absolute; right: 74px; top: 0; }
    #cnt small { position: absolute; right: 0; top: 10px; font-size: 26px; color: var(--muted); }
    #upnext { position: absolute; left: 32px; top: 396px; font-size: 28px; color: var(--muted); white-space: nowrap; }
    #myver { position: absolute; right: 36px; top: 546px; height: 56px; padding: 0 22px; border-radius: 12px; background: var(--surface); font-size: 26px; font-weight: 600; display: flex; align-items: center; }
    #picker { position: absolute; left: 32px; top: 290px; width: 656px; height: 290px; border-radius: 16px; border: 2px solid var(--line); background: #fff; }
    .pk-h { position: absolute; left: 0; right: 0; top: 30px; text-align: center; font-size: 26px; font-weight: 700; }
    .pk-h span { position: absolute; top: 0; font-weight: 400; color: #8b8b93; }
    .pk-h span:first-child { left: 40px; } .pk-h span:last-child { right: 40px; color: #202024; }
    .pk-days { position: absolute; left: 16px; right: 16px; top: 112px; display: flex; gap: 10px; }
    .pk { flex: 1; height: 128px; border-radius: 14px; border: 2px solid var(--line); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
    .pk small { font-size: 24px; color: #55555c; } .pk b { font-size: 28px; } .pk b.today { color: #e0457f; }
    #pk-sat { position: relative; }
    #hdr2 { position: absolute; left: 0; top: 0; width: 720px; height: 400px; }
    #schedbar { position: absolute; left: 32px; top: 152px; width: 656px; height: 70px; border-radius: 14px; background: var(--surface); display: flex; align-items: center; gap: 16px; padding-left: 30px; font-size: 26px; font-weight: 600; }
    #schedbar span { position: absolute; right: 28px; font-weight: 400; text-decoration: underline; text-underline-offset: 5px; }
    #confirm { position: absolute; left: 32px; top: 222px; width: 656px; height: 128px; border-radius: 0 0 14px 14px; background: #fdeef5; font-size: 26px; font-weight: 600; padding: 26px 0 0 88px; }
    #confirm i { position: absolute; left: 30px; top: 22px; width: 40px; height: 40px; border-radius: 50%; background: #e0457f; color: #fff; font-style: normal; font-size: 22px; display: flex; align-items: center; justify-content: center; }
    #confirm u { position: absolute; right: 30px; top: 76px; font-weight: 400; text-underline-offset: 5px; }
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
    #talk { position: absolute; left: 32px; top: 680px; height: 58px; min-width: 236px; padding: 0 22px; border-radius: 29px; background: var(--surface); font-size: 24px; font-weight: 600; display: flex; align-items: center; white-space: nowrap; overflow: hidden; }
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
    #r-hk { z-index: 6; } #r-jj { z-index: 7; }
    .row .skipped { position: absolute; right: 20px; top: 32px; font-size: 26px; color: var(--muted); text-decoration: underline; text-underline-offset: 5px; opacity: 0; }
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
    #phone { position: absolute; left: 1330px; top: 120px; width: 400px; height: 820px; border-radius: 62px; background: #1c1c1f; padding: 14px; z-index: 92; opacity: 0;
      box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.16), inset 0 2px 1px rgb(255 255 255 / 0.10), 0 0 0 1.5px #2c2c31, 0 40px 90px rgb(20 16 14 / 0.38), 0 10px 24px rgb(20 16 14 / 0.22); }
    #ph-screen { position: relative; width: 372px; height: 792px; border-radius: 50px; background: #fff; overflow: hidden; }
    #ph-status { position: absolute; left: 34px; right: 30px; top: 16px; display: flex; justify-content: space-between; font-size: 15px; }
    #ph-status span { font-size: 11px; letter-spacing: 1px; }
    #ph-top { position: absolute; left: 18px; right: 14px; top: 56px; height: 48px; display: flex; align-items: center; justify-content: space-between; }
    #ph-top b { font-size: 16.5px; } #ph-top span { font-size: 15px; font-weight: 600; padding: 8px 14px; border-radius: 20px; border: 1px solid var(--line); }
    #ph-start-v img { position: absolute; left: 0; top: 112px; width: 372px; height: 209px; object-fit: cover; }
    #ph-start-v span { position: absolute; left: 16px; top: 342px; font-size: 19px; }
    #ph-startbtn { position: absolute; left: 16px; right: 16px; top: 386px; height: 50px; border-radius: 12px; background: #202024; color: #fff; font-size: 17px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
    #ph-play-v { position: absolute; inset: 0; opacity: 0; }
    #ph-video { position: absolute; left: 0; top: 112px; width: 372px; height: 209px; overflow: hidden; background: #111; }
    #ph-foot { position: absolute; left: -5.35px; top: -22.75px; width: 535.2px; height: 301px; }
    #ph-cur { position: absolute; left: 16px; top: 340px; } #ph-cur small, #ph-left small { display: block; font-size: 14px; color: #55555c; margin-bottom: 6px; }
    #ph-cur b { font-size: 20px; } #ph-left { position: absolute; right: 16px; top: 340px; width: 120px; height: 60px; text-align: right; }
    #ph-left span { position: absolute; right: 0; top: 24px; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 26px; }
    #ph-bar { position: absolute; left: 16px; right: 16px; top: 410px; height: 4px; display: flex; gap: 4px; } #ph-bar i { border-radius: 2px; background: #e3e3e7; }
    #ph-bar i:first-child { background: linear-gradient(90deg, #ea62a6 18%, #e3e3e7 18%); }
    #ph-land { position: absolute; left: -210px; top: 210px; width: 792px; height: 372px; transform: rotate(90deg); background: #1c1c1f; opacity: 0; }
    #pl-video { position: absolute; left: 0; top: 0; width: 792px; height: 372px; overflow: hidden; }
    #pl-foot { position: absolute; left: -11.4px; top: -84px; width: 1139.7px; height: 641px; }
    #pl-pill { position: absolute; left: 18px; top: 16px; height: 42px; padding: 0 14px; border-radius: 21px; background: rgb(28 28 31 / 0.82); border: 1px solid rgb(255 255 255 / 0.25); color: #fff; display: flex; align-items: center; gap: 10px; font-size: 15px; }
    #pl-pill i { font-style: normal; color: #aaa; } #pl-pill span { position: absolute; right: 14px; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 22px; }
    #pl-pill b { margin-right: 74px; border-right: 1px solid rgb(255 255 255 / 0.3); padding-right: 12px; }
    #pl-whole { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; color: #fff; font-size: 14px; opacity: 0.8; }
    #ph-dim { position: absolute; inset: 0; background: rgb(0 0 0 / 0.32); opacity: 0; }
    #ph-sheet { position: absolute; left: 0; right: 0; top: 412px; bottom: 0; background: #fff; border-radius: 22px 22px 0 0; padding: 30px 18px 0; transform: translateY(400px); }
    #ph-sheet .grab { position: absolute; left: 50%; top: 9px; width: 36px; height: 4px; margin-left: -18px; border-radius: 2px; background: #d4d4d8; }
    #ph-sheet h4 { margin: 0; font-size: 19px; font-weight: 600; } #ph-x { position: absolute; right: 22px; top: 26px; font-style: normal; font-size: 24px; line-height: 1; }
    #ph-sheet .sv { display: block; margin-top: 12px; font-size: 14.5px; } #ph-sheet small { display: block; margin-top: 4px; font-size: 13.5px; color: #55555c; }
    #ph-sheet .sr { margin: 0; height: 42px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #e6e6ea; font-size: 14.5px; }
    #ph-sheet .sr:first-of-type { margin-top: 10px; } #ph-sheet .sr span:last-child { color: #55555c; }
    #ph-tap { position: absolute; left: 0; top: 0; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; background: rgb(110 110 118 / 0.35); border: 2px solid rgb(255 255 255 / 0.85); opacity: 0; }
    #vbar { position: absolute; left: 0; top: 782px; width: 1920px; height: 200px; z-index: 93; opacity: 0; text-align: center; }
    #vbar::before { content: ""; position: absolute; left: 50%; top: -60px; width: 1100px; height: 300px; margin-left: -550px; z-index: -1; border-radius: 50%; background: radial-gradient(closest-side, rgb(255 255 255 / 0.92) 0%, rgb(255 255 255 / 0.78) 55%, rgb(255 255 255 / 0) 100%); filter: blur(10px); }
    #vb-ver { display: inline-block; font-size: 54px; font-weight: 700; letter-spacing: -0.03em; color: #1d1d1f; line-height: 1.1; }
    .vB #vb-ver { background: linear-gradient(95deg, #e0457f 0%, #b45ad6 55%, #7e6ee6 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
    #vb-sub { margin-top: 12px; font-size: 23px; color: #6e6e73; letter-spacing: -0.005em; }
    #vb-sub s { text-decoration-thickness: 1.5px; color: #98989d; } #vb-sub b { font-weight: 600; color: #3a3a3c; }
    #vb-row { position: relative; width: 640px; height: 6px; margin: 26px auto 0; display: flex; gap: 4px; }
    .vs { display: block; height: 6px; border-radius: 3px; background: rgb(60 60 67 / 0.16); }
    .vs-skip { background: rgb(60 60 67 / 0.10); }
    .vs-on { background: linear-gradient(90deg, #e0457f 0%, #9b6fe0 var(--p, 0%), rgb(224 69 127 / 0.28) var(--p, 0%)); } .vs-on2 { background: rgb(155 111 224 / 0.45); }
    #vb-head { position: absolute; left: 0; top: -5px; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 2px 6px rgb(0 0 0 / 0.25); }
    #ring { position: absolute; left: 0; top: 0; border-radius: 14px; pointer-events: none; opacity: 0;
      box-shadow: 0 0 0 3px rgb(183 140 231 / 0.95), 0 0 0 9px rgb(183 140 231 / 0.22), 0 0 30px rgb(234 98 166 / 0.25); }
    #ptr { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 90; }
    #ptr svg { position: absolute; left: -5px; top: -3px; width: 34px; height: 34px; transform-origin: 5px 3px; filter: drop-shadow(0 4px 6px rgb(32 32 36 / 0.3)); }
    #ghost { position: absolute; left: 16px; top: 14px; width: 150px; height: 46px; border-radius: 10px; background: #fff; display: flex; align-items: center; gap: 8px; padding: 0 8px; font-size: 13px; font-weight: 600; opacity: 0;
      box-shadow: 0 14px 30px rgb(32 32 36 / 0.22); }
    #ghost img { width: 44px; height: 30px; border-radius: 5px; object-fit: cover; }
    #ripple { position: absolute; left: -26px; top: -26px; width: 52px; height: 52px; border-radius: 50%; opacity: 0;
      background: radial-gradient(circle, rgb(183 140 231 / 0) 38%, rgb(183 140 231 / 0.55) 60%, rgb(118 149 231 / 0) 72%); }
    #tip { position: absolute; left: 30px; top: 30px; height: 38px; padding: 0 16px; border-radius: 19px; background: #202024; color: #fff; font-size: 19px; font-weight: 600;
      display: flex; align-items: center; white-space: nowrap; box-shadow: 0 8px 20px rgb(32 32 36 / 0.25); transform-origin: 0 0; }
    #tip span { position: absolute; left: 16px; opacity: 0; }
    #tipw { position: relative; height: 38px; }
    #dots { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); display: flex; gap: 10px; padding: 10px 14px; border-radius: 16px;
      background: rgb(255 255 255 / 0.86); box-shadow: 0 4px 14px rgb(32 32 36 / 0.12); }
    .dot { width: 10px; height: 10px; border-radius: 5px; background: #cfcfd5; }
    #cr2 { display: none; }
    #credit { position: absolute; right: 34px; bottom: 34px; font-size: 14px; color: #44444b; padding: 4px 10px; border-radius: 8px; background: rgb(255 255 255 / 0.8); }
  </style>

  <div id="root" data-composition-id="walk" data-width="1920" data-height="1080">
    <div id="win">
      <div id="tabs"><div class="light" style="left: 18px; background: #ff5f57"></div><div class="light" style="left: 38px; background: #febc2e"></div><div class="light" style="left: 58px; background: #28c840"></div>
        <div id="tab"><i></i>Intense HIIT workout to lose weight * 20 mins - YouTube</div>
        <div id="tab2" class="tabx"><img src="assets/flowq-icon.svg" alt="" />My Week · FitQ</div>
        <div id="tab3" class="tabx"><b></b>Google Calendar</div></div>
      <div id="tool">
        <svg class="nav" style="left: 18px" viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" fill="none" stroke="#5f6368" stroke-width="1.8"/></svg>
        <svg class="nav" style="left: 50px" viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="#c0c0c4" stroke-width="1.8"/></svg>
        <svg class="nav" style="left: 82px" viewBox="0 0 16 16"><path d="M13 8a5 5 0 1 1-1.5-3.5M13 3v3h-3" fill="none" stroke="#5f6368" stroke-width="1.6"/></svg>
        <div id="addr"><span id="ad1">youtube.com/watch?v=QsEMNOB95Ug</span><span id="ad2">FitQ · chrome-extension://…/week.html</span><span id="ad3">calendar.google.com/calendar/render?action=TEMPLATE…</span></div>
        <img id="ext-fq" src="assets/flowq-icon.svg" alt="" />
        <svg id="ext-pz" viewBox="0 0 22 22"><path d="M8 3.5a2 2 0 0 1 4 0V5h4.5v4.5H18a2 2 0 0 1 0 4h-1.5V18H12v-1.5a2 2 0 0 0-4 0V18H3.5v-4.5H5a2 2 0 0 0 0-4H3.5V5H8z" fill="none" stroke="#5f6368" stroke-width="1.6" stroke-linejoin="round"/></svg>
        <div id="ext-me"></div>
      </div>
      <div id="view">
        <div id="cam">
          <div id="page">
            <video class="clip" id="pg-a" src="assets/footage.mp4" muted playsinline data-start="0" data-duration="__AD__" data-media-start="1.5" data-track-index="2" style="position: absolute; left: 0; top: 0; width: 1600px; height: 900px"></video>
            <video class="clip" id="pg-j" src="assets/footage.mp4" muted playsinline data-start="__JV__" data-duration="__JD__" data-media-start="50.4" data-track-index="2" style="position: absolute; left: 0; top: 0; width: 1600px; height: 900px"></video>
            <div id="pg-jm-box"><video class="clip" id="pg-jm" src="assets/footage.mp4" muted playsinline data-start="__JV__" data-duration="__JD__" data-media-start="50.4" data-track-index="2"></video></div>
            <div id="ytctl"><svg viewBox="0 0 24 24"><path d="M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg></div>
            <div id="adcover"><img src="assets/thumbs/QwrpxRJqdWE.jpg" alt="" /><b>15 min Full Body Workout | Intermediate Pilates</b><span>Flow with Mira</span></div>
            <div id="below"><div id="cm-head"><b>1,165 Comments</b><span>☰ Sort by</span></div><div id="cm-add"><i></i><span>Add a comment...</span></div>
              __COMMENTS__
              __SIDE__
            </div>
            <div id="flash"></div>
            <div id="sweep"></div>
            <div id="bar">
            __SEGS__
              <div id="bhead"></div>
            </div>
          </div>
          <div id="week">
            <div id="wk-top"><img src="assets/flowq-icon.svg" alt="" /><b>FitQ</b><span class="wk-tab on">My Week</span><span class="wk-tab">Library</span><em>Home · Settings</em></div>
            <div id="wk-bar"><span class="wk-nav">‹</span><b>Dec 7 – Dec 13</b><span class="wk-nav">›</span><u>This week</u>
              <span class="wk-btn"><svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="#202024" stroke-width="1.5"/><path d="M2 6h12M5 1.5v3M11 1.5v3" stroke="#202024" stroke-width="1.5"/></svg>Add to calendar</span><span class="wk-btn">Hide Library</span></div>
            <div id="wk-grid"><div class="wk-col" style="left: 0px"><b>Mon</b><span>Dec 7</span></div><div class="wk-col" style="left: 164px"><b>Tue</b><span>Dec 8</span></div><div class="wk-col" style="left: 328px"><b>Wed</b><span>Dec 9</span></div><div class="wk-col" style="left: 492px"><b>Thu</b><span>Dec 10</span></div><div class="wk-col" style="left: 656px"><b>Fri</b><span>Dec 11</span></div><div class="wk-col" style="left: 820px"><b>Sat</b><span>Dec 12</span></div><div class="wk-col" style="left: 984px"><b>Sun</b><span>Dec 13</span></div>
              <div id="wk-card"><img src="assets/cover-hiit.jpg" alt="" /><i>▶</i><b>Intense HIIT workout to lose weight * 20 mins</b><span>22 min · All day · My version</span></div>
<div class="wk-pc" style="left: 6px"><div class="st3"><img src="assets/thumbs/q-ERVK8SAYU.jpg" alt="" /><img src="assets/thumbs/uIg9irw39O0.jpg" alt="" /><img src="assets/thumbs/TyC2QERXIZw.jpg" alt="" /></div><b>Morning routine</b><span>65 min · 3 videos</span></div>
              <div class="wk-pc" style="left: 334px"><img class="pth" src="assets/thumbs/QwrpxRJqdWE.jpg" alt="" /><b>15 min Full Body Workout | Intermediate Pilates</b><span>17 min · 7:00 am</span></div>
              <div class="wk-pc" style="left: 662px"><img class="pth" src="assets/thumbs/BfmvnEuUxek.jpg" alt="" /><b>Get STRONG at Home | 15 Min Full Body Calisthenics</b><span>15 min · All day</span></div>
            </div>
            <div id="wk-lib"><h3>Library <small>6</small></h3><span id="wk-import">▶ Import</span>
              <div id="wk-filters"><span class="on">All</span><span>Playlists</span><span>Routines</span><span>My versions</span></div>
              <div id="wk-item"><img src="assets/cover-hiit.jpg" alt="" /><b>Intense HIIT workout to lose weight * 20 mins</b><span>Daisy Yerger</span><em>My version</em><u>Schedule</u></div>
              <div class="wk-row" style="top: 182px"><div class="st3 r"><img src="assets/thumbs/q-ERVK8SAYU.jpg" alt="" /><img src="assets/thumbs/uIg9irw39O0.jpg" alt="" /><img src="assets/thumbs/TyC2QERXIZw.jpg" alt="" /></div><b>Morning routine</b><span>Routine · 3 videos · 65 min</span><u>Schedule</u></div>
              <div class="wk-row" style="top: 266px"><img class="ph" src="assets/thumbs/QwrpxRJqdWE.jpg" alt="" /><b>15 min Full Body Workout | Intermediate Pilates</b><span>Flow with Mira</span><u>Schedule</u></div>
              <div class="wk-row" style="top: 350px"><img class="ph" src="assets/thumbs/BfmvnEuUxek.jpg" alt="" /><b>Get STRONG at Home | 15 Min Full Body…</b><span>Lucie Braunschweig - Home Workout</span><u>Schedule</u></div>
              <div class="wk-row" style="top: 434px"><img class="ph" src="assets/thumbs/dSk7HIa7fYE.jpg" alt="" /><b>Full Body Relaxing Stretch | 30 minute…</b><span>Flow with Mira</span><u>Schedule</u></div>
              <div class="wk-row" style="top: 518px"><img class="ph" src="assets/thumbs/q-ERVK8SAYU.jpg" alt="" /><b>Gentle Yoga Flow - 20 Minute Morning Yoga…</b><span>Yoga with Tracie</span><u>Schedule</u></div>
              <div id="imp"><b class="imp-h">Import from YouTube</b><u class="imp-close">Close</u>
                <span class="imp-hint">Paste a video or playlist link (or several video links, one per line) to preview it.</span>
                <div id="imp-field"><span id="imp-ph">youtube.com/watch?v=… or a playlist link</span><span id="imp-link">https://www.youtube.com/playlist?list=PL…morning</span></div>
                <div id="imp-prev">Preview</div>
                <div id="imp-list"><b>Morning yoga week</b><span>4 videos</span><div class="imp-all"><i>✓</i>Select all</div>
                  <div class="imp-it" style="top: 96px"><i>✓</i><div class="ith" style="background: linear-gradient(135deg,#f6d7c3,#e9b9a0)"></div><b>Morning stretch</b><em>15:12</em></div>
                  <div class="imp-it" style="top: 150px"><i>✓</i><div class="ith" style="background: linear-gradient(135deg,#dfe6f7,#b9c8ef)"></div><b>Gentle hips and twists</b><em>18:40</em></div>
                  <div class="imp-it" style="top: 204px"><i>✓</i><div class="ith" style="background: linear-gradient(135deg,#efe1f6,#d4b8ea)"></div><b>Core and balance flow</b><em>12:05</em></div>
                  <div class="imp-it" style="top: 258px"><i>✓</i><div class="ith" style="background: linear-gradient(135deg,#e2f1e6,#b9dcc4)"></div><b>Evening wind-down</b><em>16:30</em></div></div>
                <div id="imp-add">Add 4 videos to Library</div><div id="imp-cancel">Cancel</div></div></div>
            <div id="wk-det"><div class="dt-back">‹ Library</div><div class="dt-x">×</div><img src="assets/cover-hiit.jpg" alt="" /><h3>Intense HIIT workout to lose weight</h3><span class="dt-meta">22 min <em>My version</em></span>
              <div class="dt-rule" style="top: 128px"></div>
              <div class="dt-day"><svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="#202024" stroke-width="1.5"/><path d="M2 6h12M5 1.5v3M11 1.5v3" stroke="#202024" stroke-width="1.5"/></svg><b>Sat, Dec 12 · All day</b><u>Change date or time</u><u style="left: 172px">Remove from My Week</u></div>
              <div class="dt-rule" style="top: 222px"></div>
              <div class="dt-act" id="dt-phone" style="top: 242px"><svg width="16" height="16" viewBox="0 0 16 16"><rect x="4" y="1.5" width="8" height="13" rx="2" fill="none" stroke="#202024" stroke-width="1.5"/></svg>Open on phone</div>
              <div class="dt-act" id="dt-cal" style="top: 286px"><svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="#202024" stroke-width="1.5"/><path d="M2 6h12M5 1.5v3M11 1.5v3" stroke="#202024" stroke-width="1.5"/></svg>Add to calendar</div></div>
            <div id="wk-toast">Scheduled for Sat, Dec 12</div>
            <div id="dim"></div>
            <div id="m1" class="modal"><h3>Add to calendar</h3><div class="m-x">×</div><span class="m-sub">Dec 7 – Dec 13</span><div class="m-rule" style="top: 98px"></div>
              <div class="m-row"><i>✓</i><b>30 Minute Full Body Vinyasa Yoga Class</b><span>Sat, Dec 12 · 27 min</span><em>All day ⌄</em></div><div class="m-rule" style="top: 168px"></div>
              <span class="m-sel">1 selected</span><div class="m-go">Choose calendar</div><span class="m-note">Changes you make later in FitQ won't update these events.</span></div>
            <div id="mq" class="modal"><h3 style="left: 0; right: 0; text-align: center">Open on phone</h3><div class="m-x">×</div><span class="mq-name">Intense HIIT workout to lose weight * 20 mins</span><img id="mq-qr" src="assets/qr.png" alt="" /><div id="mq-scan"></div><span class="mq-note">Scan with your phone's camera.</span><u class="mq-copy">Copy link</u></div>
            <div id="m2" class="modal"><h3><span>‹</span>Choose calendar</h3><div class="m-x">×</div><span class="m-sub" style="top: 64px">1 selected</span>
              <div class="m-opt" style="top: 98px"><b>Google Calendar</b><span>Opens Google Calendar with the event filled in</span></div>
              <div class="m-opt" style="top: 185px"><b>Apple Calendar</b><span>Downloads one calendar file to add</span></div>
              <div class="m-opt" style="top: 272px"><b>Outlook</b><span>Opens Outlook with the event filled in</span></div></div>
          </div>
          <div id="gcal">
            <div id="gc-top"><span class="gc-x">×</span><div id="gc-title">30 Minute Full Body Vinyasa Yoga Class · FitQ</div><div id="gc-save">Save</div></div>
            <div id="gc-when">Saturday, December 12 · All day</div>
            <div id="gc-desc"><b>📱 Play on your phone (your saved version):</b><u>fitq.app/play/#…</u><b>▶ Start on your laptop (Chrome with FitQ):</b><u>youtube.com/watch?v=Cy1oZLVK2vo</u><span>1 video · 27 min</span><span>1. 30 Minute Full Body Vinyasa Yoga Class</span></div>
            <div id="gc-saved">Event saved</div>
          </div>
          <div id="card">
            <img id="cover" src="assets/cover-hiit.jpg" alt="" />
            <div id="ttl">Intense HIIT…</div>
            <div id="by">Daisy Yer…</div>
            <svg class="ico" style="left: 516px" viewBox="0 0 36 36"><path d="M10 22l8-8 8 8" fill="none" stroke="#202024" stroke-width="3"/></svg>
            <svg class="ico" id="gear" style="left: 586px" viewBox="0 0 36 36"><circle cx="18" cy="18" r="5" fill="none" stroke="#202024" stroke-width="2.4"/><circle cx="18" cy="18" r="12" fill="none" stroke="#202024" stroke-width="2.4" stroke-dasharray="5 4"/></svg>
            <div id="x">×</div>
            <div class="wbtn" id="sched"><svg width="28" height="28" viewBox="0 0 28 28"><rect x="4" y="6" width="20" height="18" rx="3" fill="none" stroke="#202024" stroke-width="2.2"/><path d="M4 11h20M9 3v5M19 3v5" stroke="#202024" stroke-width="2.2"/></svg>Schedule this video</div>
            <div class="wbtn" id="lib"><svg width="24" height="28" viewBox="0 0 24 28"><path d="M5 4h14v20l-7-5-7 5z" fill="none" stroke="#202024" stroke-width="2.2" stroke-linejoin="round"/></svg>Save to Library</div>
            <div id="myweek">My Week →</div>
            <div id="hdr2"><div id="schedbar"><svg width="28" height="28" viewBox="0 0 28 28"><rect x="4" y="6" width="20" height="18" rx="3" fill="none" stroke="#202024" stroke-width="2.2"/><path d="M4 11h20M9 3v5M19 3v5" stroke="#202024" stroke-width="2.2"/></svg>Scheduled for Sat, Dec 12<span>My Week ↗</span></div>
              <div id="confirm"><i>✓</i>Scheduled for Sat, Dec 12<u>View in My Week →</u></div></div>
            <div id="picker"><div class="pk-h"><span>‹</span>Dec 6 – Dec 12<span>›</span></div>
              <div class="pk-days"><div class="pk"><small>Sun</small><b class="today">6</b></div><div class="pk"><small>Mon</small><b>7</b></div><div class="pk"><small>Tue</small><b>8</b></div><div class="pk"><small>Wed</small><b>9</b></div><div class="pk"><small>Thu</small><b>10</b></div><div class="pk"><small>Fri</small><b>11</b></div><div class="pk" id="pk-sat"><small>Sat</small><b>12</b></div></div></div>
            <div id="sets"><div id="sets-back">‹ Back</div><b class="st-title">Playback settings</b><div class="st-x">×</div><div class="st-rule" style="top: 128px"></div><div id="st-sweep"></div><div class="st-row" style="top: 160px"><b>Pause after each move</b><span>The video stops when a move ends and waits until you press Next</span><i class="tg" id="tg0"><em></em></i></div><div class="st-row" style="top: 310px"><b>Mirror video</b><span>Flips the video left to right, so it moves like your mirror</span><i class="tg" id="tg1"><em></em></i></div><div class="st-row" style="top: 460px"><b>Music instead of the video's sound</b><span>Mutes the video and plays calm, chill or upbeat music. The chime still marks each new move.</span><i class="tg" id="tg2"><em></em></i></div><div class="st-row" style="top: 740px"><b>On-screen timer</b><span>Which move you're on and how much time is left, even in fullscreen</span><i class="tg" id="tg3"><em></em></i></div><div class="st-row" style="top: 890px"><b>Chime</b><span>A soft ding before the next move</span><i class="tg" id="tg4"><em></em></i></div><div id="seg"><span>Calm</span><span id="seg-chill">Chill</span><span>Upbeat</span></div><div class="st-cues">Cues</div></div>
            <div id="lower">
            <div id="reading"><b>Reading the video</b><span>Finding where each move starts…</span></div>
            <div id="mtitle"><span id="mt-jj">Jumping jacks</span><span id="mt-hk">High knees, butt kicks</span></div>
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
            <div id="cnt"><span id="c0">1:21</span><span id="c1">1:20</span><span id="c2">1:19</span><span id="c3">1:18</span><small>left</small></div>
            <div id="upnext">Up next: Sumo pop jack</div>
            <div id="myver">My version</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div id="gym"></div>
    <div id="fs"><div id="fs-vid"><video class="clip" id="fs-foot" src="assets/footage.mp4" muted playsinline data-start="__FSV__" data-duration="__FSD__" data-media-start="__FSM__" data-track-index="2"></video></div>
      <div id="fs-chip"><img src="assets/flowq-icon.svg" alt="" /><b>High knees, butt kicks</b><em>1:18</em></div>
      <div id="fs-ver"><div class="vB"><span id="fs-vt">My version</span></div><span id="fs-vs"><s>Jumping jacks</s> &nbsp;·&nbsp; <b>High knees, butt kicks</b> at 0.75×, twice &nbsp;·&nbsp; mirrored</span></div>
      <svg id="fs-exit" viewBox="0 0 24 24"><path d="M9 5v4H5M15 5v4h4M15 19v-4h4M9 19v-4H5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg></div>
    <div id="phone-shadow"></div>
    <div id="phone">
      <div id="ph-screen">
        <div id="ph-status"><b>9:41</b><span>●●● ◔ ▮</span></div>
        <div id="ph-top"><b>Intense HIIT workout to lose…</b><span>My version ⌄</span></div>
        <div id="ph-start-v"><img src="assets/cover-hiit.jpg" alt="" /><span>About 22 min · 23 moves</span><div id="ph-startbtn">Start</div></div>
        <div id="ph-play-v"><div id="ph-video"><video class="clip" id="ph-foot" src="assets/footage.mp4" muted playsinline data-start="__PLAYV__" data-duration="__PLAYD__" data-media-start="52.1" data-playback-rate="0.75" data-track-index="2"></video></div>
          <div id="ph-cur"><small>Current move</small><b>High knees, butt kicks</b></div><div id="ph-left"><small>Time left</small><span id="pc0">1:21</span><span id="pc1">1:20</span><span id="pc2">1:19</span><span id="pc3">1:18</span></div>
          <div id="ph-bar"><i style="flex: 6.7"></i><i style="flex: 6.7"></i><i style="flex: 6.9"></i><i style="flex: 2"></i><i style="flex: 2.7"></i><i style="flex: 3.1"></i><i style="flex: 4.1"></i><i style="flex: 9.7"></i></div></div>
        <div id="ph-land"><div id="pl-video"><video class="clip" id="pl-foot" src="assets/footage.mp4" muted playsinline data-start="__LANDV__" data-duration="__LANDD__" data-media-start="57.0" data-playback-rate="0.75" data-track-index="2"></video></div>
          <div id="pl-pill"><i>⠿</i><b>High knees, butt kicks</b><span id="lc0">0:59</span><span id="lc1">0:58</span><span id="lc2">0:57</span><span id="lc3">0:56</span></div><div id="pl-whole">Show whole video</div></div>
        <div id="ph-dim"></div>
        <div id="ph-sheet"><i class="grab"></i><h4>My version</h4><em id="ph-x">×</em><b class="sv">Intense HIIT workout to lose weight * 20 mins</b><small>Changes to this video</small><p class="sr"><span>Jumping jacks</span><span>Skipped</span></p><p class="sr"><span>High knees, butt kicks</span><span>0.75×</span></p><p class="sr"><span>High knees, butt kicks</span><span>Plays 2 times</span></p></div>
        <div id="ph-tap"></div>
      </div>
    </div>
    <div id="vbar" class="__VARIANT__"><div id="vb-ver">My version</div><div id="vb-sub"><s>Jumping jacks</s> &nbsp;·&nbsp; <b>High knees, butt kicks</b> at 0.75×, twice</div>
      <div id="vb-row"><i class="vs vs-skip" id="vs-jj" style="flex: 63"></i><i class="vs vs-on" id="vs-hk" style="flex: 81"></i><i class="vs vs-on2" id="vs-hk2" style="flex: 81"></i><i class="vs vs-n" id="vs-spj" style="flex: 61"></i><i class="vs vs-n" id="vs-sal" style="flex: 62"></i><i class="vs vs-n" id="vs-rip" style="flex: 61"></i><i class="vs vs-n" id="vs-sak" style="flex: 63"></i><i class="vs vs-n" id="vs-ibs" style="flex: 59"></i><i class="vs vs-n" id="vs-jr" style="flex: 61"></i><i class="vs vs-n" id="vs-ss" style="flex: 60"></i><i class="vs vs-n" id="vs-u1" style="flex: 63"></i><i class="vs vs-n" id="vs-u2" style="flex: 61"></i><i class="vs vs-n" id="vs-u3" style="flex: 61"></i><i class="vs vs-n" id="vs-u4" style="flex: 61"></i><b id="vb-head"></b></div></div>
    <div id="ring"></div>
    <div id="ptr">
      <div id="ripple"></div>
      <svg viewBox="0 0 24 24"><path d="M4 2.5 L4 19.5 L8.6 15.4 L11.6 22 L14.6 20.7 L11.7 14.3 L18 14.3 Z" fill="#111114" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" /></svg>
      <div id="tip"><div id="tipw"></div></div>
      <div id="ghost"><img src="assets/cover-hiit.jpg" alt="" /><b>Drop on a day</b></div>
    </div>
    <div id="dots"><div class="dot" id="d1"></div><div class="dot" id="d2"></div><div class="dot" id="d3"></div><div class="dot" id="d4"></div><div class="dot" id="d5"></div></div>
    <div id="credit"><span id="cr1">Class: Daisy Yerger (CC BY)</span><span id="cr2">Videos (CC BY): Daisy Yerger, Flow with Mira, Lucie Braunschweig, Yoga with Tracie, flowwithfafi</span></div>
    <div id="outro"><div><img src="assets/flowq-icon.svg" alt="" /><b>FitQ</b></div><span>Your favorite workout, your way.</span></div>
  </div>

  <script>
    const D = __DATA__;
    const T = D.t;
    T.DONE = T.DONEAT; T.SAVE = T.SAVEAT; T.START = T.STARTAT; T.PICK = T.PICK; T.SAT = T.SATAT; T.WEEK = T.WEEKAT;
    T.CHOOSE = T.CHOOSEAT; T.GCAL = T.GCALAT; T.GSAVE = T.GSAVEAT;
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
    tl.set(["#mtitle", "#mstat", "#start", "#save", "#editlink", "#edith", "#talk", "#done", "#menu", "#r-copy", "#hk-tag", "#hk-t2", "#strip", "#strip-j", "#chip2", "#talk2", "#talk .fill", "#tip"], { opacity: 0 }, 0);
    tl.set(".row", { opacity: 0 }, 0);
    tl.set(["#mt-hk"], { opacity: 0 }, 0);
    tl.set([".row .grip", ".row .more"], { opacity: 0, x: -10 }, 0);
    tl.set("#tline .played", { opacity: 0 }, 0);

    // Guide: the clicked thing itself presses and springs back; a ripple under the pointer; a label only where needed.
    D.rings.forEach(([t0, box, label, el, tip], i) => {
      const press = D.presses[i];
      if (el) {
        tl.to(el, { scale: 0.9, duration: 0.09, ease: "power2.out" }, press - 0.02);
        tl.to(el, { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.45)" }, press + 0.08);
      }
      if (tip) {
        const id = `tipt${i}`;
        const span = document.createElement("span"); span.id = id; span.textContent = label; document.querySelector("#tipw").appendChild(span);
        tl.set("#tip", { width: 32 + label.length * 10.2 }, t0);
        tl.fromTo("#tip", { opacity: 0, scale: 0.85, y: 6 }, { opacity: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(2)" }, t0 - 0.25);
        tl.fromTo(`#${id}`, { opacity: 0 }, { opacity: 1, duration: 0.15 }, t0 - 0.22);
        tl.to(`#${id}`, { opacity: 0, duration: 0.15 }, D.unrings[i]);
        tl.to("#tip", { opacity: 0, duration: 0.2, ease: "power2.in" }, D.unrings[i]);
      }
    });
    if (D.hold.length === 2) {
      tl.to("#ptr svg", { scale: 0.86, duration: 0.08 }, D.hold[0]);
      tl.fromTo("#ripple", { opacity: 0.75, scale: 0.35 }, { opacity: 0, scale: 1.25, duration: 0.5, ease: "power2.out" }, D.hold[0]);
      tl.to("#ptr svg", { scale: 1, duration: 0.4, ease: "elastic.out(1, 0.5)" }, D.hold[1]);
    }
    D.presses.forEach((t0) => {
      tl.to("#ptr svg", { scale: 0.86, duration: 0.08, ease: "power2.out" }, t0);
      tl.to("#ptr svg", { scale: 1, duration: 0.4, ease: "elastic.out(1, 0.5)" }, t0 + 0.12);
      tl.fromTo("#ripple", { opacity: 0.75, scale: 0.35 }, { opacity: 0, scale: 1.25, duration: 0.5, ease: "power2.out" }, t0);
    });
    // Step dots.
    D.steps.forEach(([t0, n]) => {
      for (let k = 1; k <= 5; k++) tl.to(`#d${k}`, { width: k === n ? 28 : 10, backgroundColor: k < n ? "#8f8f97" : k === n ? "#202024" : "#cfcfd5", duration: 0.4, ease: "power3.out" }, t0);
    });

    // ---- Step 1: the page scrolls to the comments; four requests light up and grow, then drift away like steam.
    tl.to("#page", { y: -870, duration: 1.0, ease: "power3.inOut" }, T.SCROLL1);
    tl.to(".cm:not(.hlc), .sd, #cm-head, #cm-add", { opacity: 0.22, filter: "blur(2px)", duration: 0.45 }, D.hl[0] - 0.2);
    tl.to("#below", { backgroundColor: "#f5f5f7", duration: 0.45 }, D.hl[0] - 0.2);
    D.hl.forEach((t0, k) => {
      tl.fromTo(`#cm${k} .hl`, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.14, ease: "power2.out" }, t0);
      tl.fromTo(`#cm${k}`, { scale: 1, x: 0, y: 0 }, { scale: 1.2, x: 10, y: -4, duration: 0.42, ease: "back.out(2.4)" }, t0);
      tl.to(`#cm${k} .hl`, { boxShadow: "0 2px 6px rgba(0,0,0,0.05), 0 24px 60px rgba(20,20,30,0.16)", duration: 0.35 }, t0 + 0.04);
    });
    // The requests go to FitQ: each card shrinks and flies up into the toolbar icon; the icon answers with a pulse.
    const HLI = [1, 3, 4, 5];  // their rows in the list
    D.hl.forEach((t0, k) => {
      const at = T.EVAP + k * 0.12;
      const y0 = 900 + __CMTOP__ + HLI[k] * __CMPITCH__ - 870;
      tl.to(`#cm${k} .ac, #cm${k} .hn`, { opacity: 0, duration: 0.15 }, at);
      tl.to(`#cm${k}`, { x: 1300, y: -y0 - 70, scale: 0.12, duration: 0.7, ease: "power3.in" }, at);
      tl.to(`#cm${k}`, { opacity: 0, duration: 0.2, ease: "power1.in" }, at + 0.52);
    });
    const LAND_AT = T.EVAP + 0.36 + 0.7;
    [0, 1, 2, 3].forEach((k) => {
      tl.to("#ext-fq", { scale: 1.28, duration: 0.09, ease: "power2.out" }, T.EVAP + k * 0.12 + 0.68);
      tl.to("#ext-fq", { scale: 1, duration: 0.35, ease: JELLY }, T.EVAP + k * 0.12 + 0.77);
    });
    tl.fromTo("#ext-fq", { filter: "drop-shadow(0 0 0 rgba(183,140,231,0))" }, { filter: "drop-shadow(0 0 8px rgba(183,140,231,0.9))", duration: 0.3 }, T.EVAP + 0.7);
    tl.to("#ext-fq", { filter: "drop-shadow(0 0 0 rgba(183,140,231,0))", duration: 0.8 }, LAND_AT + 0.2);
    tl.to(".cm:not(.hlc), .sd, #cm-head, #cm-add", { opacity: 1, filter: "blur(0px)", duration: 0.4 }, T.EVAP + 0.8);
    tl.to("#below", { backgroundColor: "#ffffff", duration: 0.4 }, T.EVAP + 0.8);
    tl.to("#page", { y: 0, duration: 0.8, ease: "power3.inOut" }, T.SCROLL2);

    // ---- The icon opens the card; it reads the video, then the moves appear.
    tl.to("#ext-fq", { scale: 0.85, duration: 0.08 }, T.OPEN - 0.12);
    tl.to("#ext-fq", { scale: 1, duration: 0.4, ease: JELLY }, T.OPEN);
    tl.fromTo("#card", { opacity: 0, scale: 0.03, x: 1480 - CX, y: -60 }, { opacity: 1, scale: 0.5, x: 0, y: 0, duration: 1.0, ease: "power4.out" }, T.OPEN);
    tl.fromTo("#shimmer", { x: -220 }, { x: 652, duration: 1.1, ease: "power1.inOut", repeat: 2 }, T.OPEN + 0.3);
    // The video is read: a band of the timeline's colours crosses it, and a bar of moves breaks out along its foot.
    const SW = T.OPEN + 1.25;  // after the window settles and the camera is down by the bar
    tl.fromTo("#sweep", { x: -420, opacity: 0 }, { x: 60, opacity: 1, duration: 0.4, ease: "power1.in" }, SW);
    tl.to("#sweep", { x: 760, duration: 1.4, ease: "none" }, SW + 0.4);
    tl.to("#sweep", { x: 1110, opacity: 0, duration: 0.35, ease: "power1.out" }, SW + 1.8);
    const SEGAT = {};
    D.seg.forEach((g) => {
      const at = SW + 0.3 + (g.x / __BARW__) * 1.6;
      SEGAT[g.id] = at;
      tl.set(`#s-${g.id}`, { x: g.x }, 0);
      tl.fromTo(`#s-${g.id}`, { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.38)" }, at);
    });
    tl.set("#s-copy", { opacity: 0 }, 0);
    tl.set("#bhead", { x: 96 }, 0);
    tl.fromTo("#bhead", { opacity: 0 }, { opacity: 1, duration: 0.3 }, SW + 0.3);
    const READY = SW + 2.1;
    tl.to("#reading", { opacity: 0, duration: 0.2 }, READY);
    tl.to("#shimmer", { opacity: 0, duration: 0.2 }, READY);
    [[18, 1], [62, 1], [96, 1], [120, 1], [174, 1], [212, 1], [258, 1], [300, 1], [330, 1], [366, 1], [398, 1], [446, 1], [492, 1], [536, 1], [574, 1], [612, 1], [640, 1]].forEach(([x], i) => {
      const tk = document.createElement("div"); tk.className = "tk"; tk.style.left = `${x}px`; tk.id = `tk${i}`; document.querySelector("#tline").appendChild(tk);
      tl.fromTo(`#tk${i}`, { scaleY: 0, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.5, ease: JELLY }, READY + 0.03 * i);
    });
    const pl = document.createElement("div"); pl.className = "played"; document.querySelector("#tline").appendChild(pl);
    tl.fromTo("#tline .played", { opacity: 0 }, { opacity: 1, duration: 0.3 }, READY + 0.2);
    tl.fromTo(["#mtitle", "#mstat"], { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.06 }, READY + 0.05);
    tl.fromTo(["#start", "#save", "#talk", "#editlink"], { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.05 }, READY + 0.2);
    ["jj", "hk", "spj", "sal", "rip", "sak", "ibs", "jr", "ss"].forEach((id) => {
      tl.fromTo(`#r-${id}`, { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.55, ease: "back.out(1.8)" }, SEGAT[id] + 0.08);
      tl.to(`#s-${id}`, { scaleY: 2.2, duration: 0.12, ease: "power2.out" }, SEGAT[id] + 0.7);
      tl.to(`#s-${id}`, { scaleY: 1, duration: 0.45, ease: JELLY }, SEGAT[id] + 0.82);
    });
    // The bar follows the list: lay the pieces out again in a new order and widths.
    const W = Object.fromEntries(D.seg.map((g) => [g.id, g.w]));
    const RESTIDS = D.seg.filter((g) => g.id.startsWith("rest")).map((g) => g.id);
    var relay = (order, at, d = 0.75) => { let x = 0; [...order, ...RESTIDS].forEach((id, k) => { tl.to(`#s-${id}`, { x, duration: d, ease: JELLY }, at + 0.02 * k); x += W[id] + D.gap; }); };
    var Wset = (id, w) => { W[id] = w; };

    // The jump: a click on the move that was being hunted for; the title changes, the playhead springs there, the video jumps.
    tl.to("#mt-jj", { opacity: 0, y: -8, duration: 0.18 }, T.JUMP);
    tl.fromTo("#mt-hk", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, T.JUMP + 0.08);
    tl.to("#r-hk .rbg", { backgroundColor: "#fdeef5", duration: 0.3 }, T.JUMP + 0.05);
    tl.to("#mstat", { opacity: 0, duration: 0.2 }, T.JUMP);
    tl.fromTo("#upnext", { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, T.JUMP + 0.12);
    tl.to("#start", { opacity: 0, duration: 0.2 }, T.JUMP);
    tl.to("#tline .played", { width: 40, duration: 0.6, ease: "elastic.out(1, 0.55)" }, T.JUMP);
    tl.fromTo("#flash", { opacity: 0 }, { opacity: 0.7, duration: 0.1 }, T.JUMP + 0.02);
    tl.to("#flash", { opacity: 0, duration: 0.4, ease: "power2.out" }, T.JUMP + 0.12);
    tl.to("#bhead", { x: 56, duration: 0.7, ease: "elastic.out(1, 0.55)" }, T.JUMP);
    tl.to("#bhead", { x: 80, duration: 20, ease: "none" }, T.JUMP + 0.7);

    // ---- Step 2: Edit moves.
    const place = (id, slot, at, d = 0.7, home, extra = 0) => tl.to(`#r-${id}`, { y: (slot - home) * P + extra, duration: d, ease: JELLY }, at);
    const HOME = { jj: 0, hk: 1, copy: 0, spj: 2, sal: 3, rip: 4, sak: 5, ibs: 6, jr: 7, ss: 8 };
    const UNDER_J = ["hk", "spj", "sal", "rip", "sak", "ibs", "jr", "ss"], UNDER_H = ["spj", "sal", "rip", "sak", "ibs", "jr", "ss"];
    const ORDER = ["jj", "hk", "spj", "sal", "rip", "sak", "ibs", "jr", "ss"];
    tl.to(["#editlink", "#talk"], { opacity: 0, duration: 0.2 }, T.EDIT);
    tl.fromTo(["#edith", "#done"], { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out", stagger: 0.05 }, T.EDIT + 0.05);
    tl.to(".row .grip", { opacity: 1, x: 0, duration: 0.45, ease: "power3.out", stagger: 0.02 }, T.EDIT + 0.1);
    tl.to(".row .more", { opacity: 1, x: 0, duration: 0.45, ease: "power3.out", stagger: 0.02 }, T.EDIT + 0.15);
    tl.to(".row .t1, .row .ptag", { x: -64, duration: 0.45, ease: "power3.out" }, T.EDIT + 0.1);
    tl.to(".row .name, .row .rtag", { x: 40, duration: 0.45, ease: "power3.out" }, T.EDIT + 0.1);
    tl.to("#r-hk .t2, #jj-restore", { x: -64, duration: 0.01 }, T.EDIT + 0.1);
    const EX = 92;
    // "I hate jumping jacks": its ⋯ opens the row's tools; Skip leaves it out (it stays in the list, greyed, with Restore).
    tl.fromTo("#r-jj .rbg", { height: 86, backgroundColor: "#ffffff" }, { height: 86 + EX, backgroundColor: "#fdf1f6", duration: 0.5, ease: JELLY }, T.EXPJ);
    tl.fromTo("#strip-j", { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, T.EXPJ + 0.08);
    UNDER_J.forEach((id, k) => place(id, HOME[id], T.EXPJ + 0.05 + 0.03 * k, 0.6, HOME[id], EX));
    tl.to("#strip-j", { opacity: 0, duration: 0.15 }, T.SKIPJ);
    tl.to("#r-jj .rbg", { height: 86, backgroundColor: "#ffffff", duration: 0.4, ease: "power3.out" }, T.SKIPJ + 0.05);
    tl.to("#r-jj .name", { opacity: 0.35, duration: 0.3 }, T.SKIPJ + 0.05);
    tl.to("#r-jj .t1, #r-jj .more, #r-jj .grip", { opacity: 0, duration: 0.2 }, T.SKIPJ + 0.05);
    tl.fromTo("#jj-restore", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: JELLY }, T.SKIPJ + 0.15);
    UNDER_J.forEach((id, k) => place(id, HOME[id], T.SKIPJ + 0.1 + 0.03 * k, 0.6, HOME[id], 0));
    tl.to("#s-jj", { backgroundColor: "#d6d6dc", scaleY: 0.45, duration: 0.5, ease: JELLY }, T.SKIPJ + 0.1);
    // "I can't keep up with her": High knees' ⋯ → 1× ▾ → 0.75×.
    tl.fromTo("#r-hk .rbg", { height: 86 }, { height: 86 + EX, backgroundColor: "#fdf1f6", duration: 0.5, ease: JELLY }, T.EXPAND);
    tl.fromTo("#strip", { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, T.EXPAND + 0.08);
    UNDER_H.forEach((id, k) => place(id, HOME[id], T.EXPAND + 0.05 + 0.03 * k, 0.6, HOME[id], EX));
    tl.set("#menu", { y: R0 + 2 * P + 82 }, 0);
    tl.fromTo("#menu", { opacity: 0, scale: 0.9, y: R0 + 2 * P + 72 }, { opacity: 1, scale: 1, y: R0 + 2 * P + 82, duration: 0.35, ease: "back.out(2)" }, T.SPEEDMENU);
    tl.to("#p075", { backgroundColor: "#202024", color: "#ffffff", duration: 0.12 }, T.SPEED - 0.05);
    tl.to("#p1", { backgroundColor: "#f3f3f4", color: "#202024", duration: 0.12 }, T.SPEED - 0.05);
    tl.to("#menu", { opacity: 0, scale: 0.94, duration: 0.2, ease: "power2.in" }, T.SPEED + 0.15);
    tl.to("#chip1", { opacity: 0, duration: 0.12 }, T.SPEED + 0.2);
    tl.to("#chip2", { opacity: 1, duration: 0.2 }, T.SPEED + 0.25);
    tl.fromTo("#hk-tag", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: JELLY }, T.SPEED + 0.25);
    tl.to("#s-hk", { width: W.hk / 0.75, duration: 0.9, ease: "elastic.out(1, 0.4)" }, T.SPEED + 0.25);
    Wset("hk", W.hk / 0.75); Wset("copy", W.hk);
    relay(ORDER, T.SPEED + 0.25, 0.9);
    tl.to("#r-hk .t1", { opacity: 0, y: -8, duration: 0.18 }, T.SPEED + 0.25);
    tl.fromTo("#hk-t2", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, T.SPEED + 0.3);
    // "There is 1 set we have to do twice": Duplicate; a copy slides open under it.
    tl.set("#r-copy", { y: P + EX }, 0);
    tl.fromTo("#r-copy", { opacity: 0, y: P + EX + 20, scaleY: 0.6 }, { opacity: 1, y: 2 * P + EX, scaleY: 1, duration: 0.7, ease: JELLY }, T.DUP + 0.05);
    tl.fromTo("#r-copy .grip, #r-copy .more", { opacity: 1, x: 0 }, { opacity: 1, x: 0, duration: 0.01 }, T.DUP);
    tl.set("#r-copy .t1, #r-copy .ptag", { x: -64 }, T.DUP);
    tl.set("#r-copy .name", { x: 40 }, T.DUP);
    UNDER_H.forEach((id, k) => place(id, HOME[id] + 1, T.DUP + 0.08 + 0.03 * k, 0.6, HOME[id], EX));
    tl.set("#s-copy", { x: 0, opacity: 1 }, T.DUP + 0.05);
    tl.fromTo("#s-copy", { scaleY: 2.4 }, { scaleY: 1, duration: 0.7, ease: JELLY }, T.DUP + 0.08);
    relay(["jj", "hk", "copy", "spj", "sal", "rip", "sak", "ibs", "jr", "ss"], T.DUP + 0.05, 0.85);
    tl.fromTo("#r-copy .rbg", { backgroundColor: "#f6eefc" }, { backgroundColor: "#ffffff", duration: 1.2 }, T.DUP + 0.4);
    // Done editing: the tools fold away, the list settles into my version.
    tl.to("#strip", { opacity: 0, duration: 0.2 }, T.DONE);
    tl.to("#r-hk .rbg", { height: 86, backgroundColor: "#ffffff", duration: 0.45, ease: "power3.out" }, T.DONE);
    tl.to("#r-copy", { y: 2 * P, duration: 0.55, ease: JELLY }, T.DONE + 0.05);
    UNDER_H.forEach((id, k) => place(id, HOME[id] + 1, T.DONE + 0.05 + 0.02 * k, 0.55, HOME[id], 0));
    tl.to(["#edith", "#done"], { opacity: 0, duration: 0.25 }, T.DONE + 0.05);
    tl.to(["#editlink", "#talk"], { opacity: 1, duration: 0.3 }, T.DONE + 0.25);
    tl.to(".row .grip, .row .more", { opacity: 0, x: -10, duration: 0.3 }, T.DONE + 0.05);
    tl.to(".row .t1, .row .ptag, #r-hk .t2, #jj-restore", { x: 0, duration: 0.4, ease: "power3.out" }, T.DONE + 0.1);
    tl.to(".row .name, .row .rtag", { x: 0, duration: 0.4, ease: "power3.out" }, T.DONE + 0.1);
    tl.set(["#cnt", "#upnext", "#myver", "#c1", "#c2", "#c3", "#picker", "#hdr2", "#week", "#gcal", "#wk-det", "#m1", "#m2"], { opacity: 0 }, 0);
    if (T.START !== undefined) {
    // ---- Step 3: Start. The card shows the move and its time left; the video jumps to that move and plays.
    tl.set(["#cnt", "#upnext", "#myver", "#c1", "#c2", "#c3", "#picker", "#hdr2", "#week", "#gcal", "#wk-det", "#m1", "#m2"], { opacity: 0 }, 0);
    tl.to(["#start", "#mstat"], { opacity: 0, duration: 0.2 }, T.START);
    tl.fromTo(["#cnt", "#upnext"], { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out", stagger: 0.05 }, T.START + 0.1);
    tl.set("#c0", { opacity: 1 }, T.START);
    tl.fromTo("#flash", { opacity: 0 }, { opacity: 0.8, duration: 0.12 }, T.START + 0.12);
    tl.to("#flash", { opacity: 0, duration: 0.45, ease: "power2.out" }, T.START + 0.26);
    tl.to("#bhead", { x: 0, duration: 0.6, ease: JELLY }, T.START + 0.15);
    tl.to("#bhead", { x: 30, duration: 6, ease: "none" }, T.START + 0.8);
    tl.to("#r-hk .rbg", { backgroundColor: "#fdeef5", duration: 0.3 }, T.START + 0.2);
    [1, 2, 3].forEach((k) => {
      const at = T.START + 0.3 + k * 1.333;
      tl.to(`#c${k - 1}`, { opacity: 0, y: -10, duration: 0.15 }, at);
      tl.fromTo(`#c${k}`, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25, ease: "power3.out" }, at + 0.06);
    });
    }
    // ---- Step 4: Save for next time → My version.
    tl.to("#save", { opacity: 0, scale: 0.9, duration: 0.18 }, T.SAVE);
    tl.fromTo("#myver", { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.5, ease: JELLY }, T.SAVE + 0.1);
    // What was saved: the edited rows flash once, then the badge glows.
    ["#r-jj", "#r-hk", "#r-copy"].forEach((id, k) => {
      tl.to(`${id} .rbg`, { backgroundColor: "#fbe1ee", duration: 0.18 }, T.SAVE + 0.15 + 0.1 * k);
      tl.to(`${id} .rbg`, { backgroundColor: id === "#r-hk" ? "#fdeef5" : "#ffffff", duration: 0.5 }, T.SAVE + 0.45 + 0.1 * k);
    });
    tl.fromTo("#myver", { boxShadow: "0 0 0 0 rgba(183,140,231,0)" }, { boxShadow: "0 0 0 10px rgba(183,140,231,0.30)", duration: 0.35, ease: "power2.out" }, T.SAVE + 0.55);
    tl.to("#myver", { boxShadow: "0 0 0 0 rgba(183,140,231,0)", duration: 0.7, ease: "power2.in" }, T.SAVE + 1.0);
    if (T.WEEK !== undefined) {
    // ---- Step 5: Schedule this video → the week opens in the card → Sat → scheduled.
    tl.to("#lower", { y: 300, duration: 0.55, ease: "power3.out" }, T.PICK);
    tl.fromTo("#picker", { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: 0.45, ease: "back.out(1.6)" }, T.PICK + 0.08);
    tl.to("#pk-sat", { backgroundColor: "#202024", color: "#ffffff", borderColor: "#202024", duration: 0.15 }, T.SAT - 0.04);
    tl.to("#picker", { opacity: 0, duration: 0.2 }, T.SAT + 0.15);
    tl.to(["#sched", "#lib", "#myweek"], { opacity: 0, duration: 0.2 }, T.SAT + 0.15);
    tl.to("#hdr2", { opacity: 1, duration: 0.3 }, T.SAT + 0.25);
    tl.fromTo("#confirm", { scaleY: 0.6, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.45, ease: JELLY }, T.SAT + 0.3);
    tl.to("#lower", { y: 190, duration: 0.5, ease: "power3.out" }, T.SAT + 0.2);
    // View in My Week → a new tab opens on My Week, Saturday ringed.
    tl.to("#tab", { backgroundColor: "#e8e9ec", duration: 0.2 }, T.WEEK + 0.05);
    tl.fromTo("#tab2", { opacity: 0, y: 6 }, { opacity: 1, y: 0, backgroundColor: "#ffffff", duration: 0.3, ease: "power3.out" }, T.WEEK + 0.05);
    tl.to("#ad1", { opacity: 0, duration: 0.15 }, T.WEEK + 0.05);
    tl.to("#ad2", { opacity: 1, duration: 0.2 }, T.WEEK + 0.15);
    tl.to("#card", { opacity: 0, duration: 0.25 }, T.WEEK + 0.1);
    tl.to("#bar", { opacity: 0, duration: 0.25 }, T.WEEK + 0.1);
    tl.to("#week", { opacity: 1, duration: 0.35 }, T.WEEK + 0.15);
    tl.fromTo("#wk-card", { opacity: 0, y: -24, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: JELLY }, T.WEEK + 0.5);
    tl.to("#wk-card", { borderColor: "#e0457f", backgroundColor: "#fdf3f7", duration: 0.3 }, T.WEEK + 0.8);
    tl.fromTo("#wk-toast", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 }, T.WEEK + 0.6);
    tl.to("#wk-toast", { opacity: 0, duration: 0.3 }, T.WEEK + 2.6);
    // ---- Step 6: the card's Details → Add to calendar → Choose calendar → Google Calendar → Save.
    tl.to("#wk-lib", { opacity: 0, x: 20, duration: 0.25 }, T.DETAILS);
    tl.fromTo("#wk-det", { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.4, ease: "power3.out" }, T.DETAILS + 0.1);
    tl.to("#dim", { opacity: 1, duration: 0.3 }, T.MODAL);
    tl.fromTo("#m1", { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.6)" }, T.MODAL + 0.05);
    tl.to("#m1", { opacity: 0, x: -30, duration: 0.25 }, T.CHOOSE);
    tl.fromTo("#m2", { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }, T.CHOOSE + 0.1);
    tl.to("#tab2", { backgroundColor: "#e8e9ec", duration: 0.2 }, T.GCAL + 0.05);
    tl.fromTo("#tab3", { opacity: 0, y: 6 }, { opacity: 1, y: 0, backgroundColor: "#ffffff", duration: 0.3, ease: "power3.out" }, T.GCAL + 0.05);
    tl.to("#ad2", { opacity: 0, duration: 0.15 }, T.GCAL + 0.05);
    tl.to("#ad3", { opacity: 1, duration: 0.2 }, T.GCAL + 0.15);
    tl.to("#gcal", { opacity: 1, duration: 0.35 }, T.GCAL + 0.15);
    tl.fromTo("#gc-desc", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, T.GCAL + 0.45);
    tl.fromTo("#gc-saved", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: "back.out(2)" }, T.GSAVE + 0.15);
    }
    if (T.WK !== undefined) {
    // ---- The other settings: the gear opens Playback settings; each switch shows its effect on the video.
    tl.fromTo("#sets", { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }, T.SETS);
    const STR = [...document.querySelectorAll("#sets .st-row")]; STR.splice(3, 0, document.querySelector("#sets .st-cues"));
    tl.fromTo(STR,
      { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.45, ease: "back.out(1.7)", stagger: 0.13 }, T.SETS + 0.2);
    tl.fromTo("#st-sweep", { opacity: 0, y: 140 }, { opacity: 1, y: 160, duration: 0.15 }, T.SETS + 0.55);
    tl.to("#st-sweep", { y: 1010, duration: 1.0, ease: "power1.inOut" }, T.SETS + 0.6);
    tl.to("#st-sweep", { opacity: 0, duration: 0.2 }, T.SETS + 1.55);
    [0, 1, 2, 3, 4].forEach((k) => {
      const at = T.SETS + 0.62 + [0, 0.14, 0.29, 0.62, 0.79][k];
      tl.fromTo(`#tg${k}`, { boxShadow: "0 0 0 0 rgba(183,140,231,0)" }, { boxShadow: "0 0 0 8px rgba(183,140,231,0.35)", duration: 0.18, ease: "power2.out" }, at);
      tl.to(`#tg${k}`, { boxShadow: "0 0 0 0 rgba(183,140,231,0)", duration: 0.4, ease: "power2.in" }, at + 0.2);
    });
    tl.to("#tg1", { backgroundColor: "#202024", duration: 0.15 }, T.MIRROR - 0.05);
    tl.to("#tg1 em", { x: 40, duration: 0.3, ease: JELLY }, T.MIRROR - 0.05);
    // Mirror video: the picture turns over like a card and comes back flipped (the page around it does not).
    tl.set("#pg-jm-box", { transformPerspective: 1800, transformOrigin: "50% 50%" }, 0);
    tl.fromTo("#pg-jm-box", { opacity: 1, rotationY: -90, scale: 0.96 }, { rotationY: 0, scale: 1, duration: 0.7, ease: "back.out(1.4)" }, T.MIRROR + 0.05);
    tl.set("#pg-jm-box", { opacity: 0 }, 0);
    tl.to("#sets", { opacity: 0, x: 40, duration: 0.3, ease: "power2.in" }, T.SETSBACK);
    // Full screen: YouTube's controls show on hover; the mirrored video grows out of the player to fill the screen.
    tl.to("#ytctl", { opacity: 1, duration: 0.25 }, T.YTHOVER + 0.3);
    tl.to("#ytctl", { opacity: 0, duration: 0.2 }, T.FS + 0.1);
    tl.set("#fs", { opacity: 0 }, 0);
    tl.fromTo("#fs", { opacity: 1, scale: 0.813, x: -580, y: 7, borderRadius: 16 }, { scale: 1, x: 0, y: 0, borderRadius: 0, duration: 0.7, ease: "power3.inOut" }, T.FS);
    tl.fromTo("#fs-chip", { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, T.FS + 0.55);
    tl.fromTo("#fs-ver", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.out" }, T.FS + 0.6);
    tl.fromTo("#fs-vt", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, T.FS + 0.65);
    tl.fromTo("#fs-vs", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, T.FS + 0.85);
    tl.to("#fs-ver", { opacity: 0, duration: 0.25 }, T.FSOUT - 0.1);
    tl.to("#dots", { opacity: 0, duration: 0.2 }, T.FS);
    tl.to("#fs", { scale: 0.813, x: -580, y: 7, borderRadius: 16, duration: 0.55, ease: "power3.inOut" }, T.FSOUT);
    tl.to("#fs", { opacity: 0, duration: 0.15 }, T.FSOUT + 0.5);
    tl.to("#dots", { opacity: 1, duration: 0.3 }, T.FSOUT + 0.5);

    // ---- Step 4: Schedule this video → the week opens in the card → Sat 12 → View in My Week (a new tab).
    tl.to("#lower", { y: 300, duration: 0.55, ease: "power3.out" }, T.SCH);
    tl.fromTo("#picker", { opacity: 0, y: -14 }, { opacity: 1, y: 0, duration: 0.45, ease: "back.out(1.6)" }, T.SCH + 0.08);
    tl.to("#pk-sat", { backgroundColor: "#202024", color: "#ffffff", borderColor: "#202024", duration: 0.15 }, T.SATP - 0.04);
    tl.to("#picker", { opacity: 0, duration: 0.2 }, T.SATP + 0.15);
    tl.to(["#sched", "#lib", "#myweek"], { opacity: 0, duration: 0.2 }, T.SATP + 0.15);
    tl.to("#hdr2", { opacity: 1, duration: 0.3 }, T.SATP + 0.25);
    tl.fromTo("#confirm", { scaleY: 0.6, opacity: 0 }, { scaleY: 1, opacity: 1, duration: 0.45, ease: JELLY }, T.SATP + 0.3);
    tl.to("#lower", { y: 190, duration: 0.5, ease: "power3.out" }, T.SATP + 0.2);
    tl.set(["#wk-card", "#imp", "#mq", "#phone", "#ph-play-v", "#pc1", "#pc2", "#pc3"], { opacity: 0 }, 0);
    tl.to("#tab", { backgroundColor: "#e8e9ec", duration: 0.2 }, T.WK + 0.05);
    tl.fromTo("#tab2", { opacity: 0, y: 6 }, { opacity: 1, y: 0, backgroundColor: "#ffffff", duration: 0.3, ease: "power3.out" }, T.WK + 0.05);
    tl.to("#ad1", { opacity: 0, duration: 0.15 }, T.WK + 0.05);
    tl.to("#ad2", { opacity: 1, duration: 0.2 }, T.WK + 0.15);
    tl.to(["#card", "#bar"], { opacity: 0, duration: 0.25 }, T.WK + 0.1);
    tl.to("#week", { opacity: 1, duration: 0.35 }, T.WK + 0.15);
    tl.fromTo("#wk-card", { opacity: 0, scale: 0.85, y: -16 }, { opacity: 1, scale: 1, y: 0, duration: 0.6, ease: "elastic.out(1, 0.55)" }, T.WK + 0.55);
    tl.to("#wk-card", { borderColor: "#e0457f", backgroundColor: "#fdf3f7", duration: 0.3 }, T.WK + 0.8);
    tl.fromTo("#wk-toast", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3 }, T.WK + 0.6);
    tl.to("#wk-toast", { opacity: 0, duration: 0.3 }, T.WK + 2.4);
    tl.set("#cr1", { display: "none" }, T.WK + 0.2);
    tl.set("#cr2", { display: "inline" }, T.WK + 0.2);
    tl.set("#cr2", { display: "none" }, T.PHONE);
    tl.set("#cr1", { display: "inline" }, T.PHONE);
    // ---- Step 5: the Saturday card → Open on phone.
    tl.to("#wk-lib", { opacity: 0, x: 20, duration: 0.25 }, T.DETAILS);
    tl.fromTo("#wk-det", { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.4, ease: "power3.out" }, T.DETAILS + 0.1);
    tl.to("#dim", { opacity: 1, duration: 0.3 }, T.QR);
    tl.fromTo("#mq", { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.6)" }, T.QR + 0.05);
    tl.fromTo("#phone", { opacity: 0, x: 260, y: 120, rotation: 8 }, { opacity: 1, x: 0, y: 0, rotation: -3, duration: 1.0, ease: "power3.out" }, T.PHONE - 0.3);
    tl.to("#phone", { rotation: 0, duration: 0.6, ease: "power2.inOut" }, T.PHONE + 0.7);
    tl.fromTo("#mq-scan", { opacity: 0, y: 0 }, { opacity: 1, y: 156, duration: 0.8, ease: "power1.inOut" }, T.PHONE + 0.1);
    tl.to("#mq-scan", { opacity: 0, duration: 0.2 }, T.PHONE + 0.9);
    tl.fromTo("#ph-start-v", { opacity: 0 }, { opacity: 1, duration: 0.3 }, T.PHONE + 0.6);
    // "My version" came along: it glows once on the phone.
    tl.fromTo("#ph-top span", { boxShadow: "0 0 0 0 rgba(183,140,231,0)" }, { boxShadow: "0 0 0 6px rgba(183,140,231,0.35)", duration: 0.35, ease: "power2.out" }, T.PHONE + 0.9);
    tl.to("#ph-top span", { boxShadow: "0 0 0 0 rgba(183,140,231,0)", duration: 0.6, ease: "power2.in" }, T.PHONE + 1.35);
    tl.fromTo("#ph-top span", { scale: 1 }, { scale: 1.08, duration: 0.2, yoyo: true, repeat: 1, ease: "power2.out" }, T.PHONE + 0.9);
    tl.fromTo("#ph-tap", { x: 186, y: 411, opacity: 0, scale: 1.3 }, { x: 186, y: 411, opacity: 1, scale: 1, duration: 0.25, immediateRender: false, ease: "power2.out" }, T.TAPAT - 0.3);
    tl.to("#ph-tap", { scale: 0.8, duration: 0.1 }, T.TAPAT);
    tl.to("#ph-tap", { opacity: 0, scale: 1.2, duration: 0.3 }, T.TAPAT + 0.12);
    tl.to("#ph-startbtn", { scale: 0.94, duration: 0.08 }, T.TAPAT);
    tl.to("#ph-startbtn", { scale: 1, duration: 0.4, ease: "elastic.out(1, 0.5)" }, T.TAPAT + 0.1);
    tl.to("#ph-start-v", { opacity: 0, duration: 0.25 }, T.PLAY - 0.1);
    tl.to("#ph-play-v", { opacity: 1, duration: 0.3 }, T.PLAY);
    tl.set("#pc0", { opacity: 1 }, 0);
    [1, 2, 3].forEach((k) => {
      const at = T.PLAY + 0.3 + k * 1.0;
      tl.to(`#pc${k - 1}`, { opacity: 0, y: -8, duration: 0.15 }, at);
      tl.fromTo(`#pc${k}`, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.25, ease: "power3.out" }, at + 0.06);
    });
    // The phone leaves the desk: the Chrome window gives way to the gym; the phone comes to the middle, larger.
    tl.to("#phone", { x: -570, y: -10, scale: 1.12, duration: 1.2, ease: "power3.inOut" }, T.GYM);
    // A soft contact shadow under the phone, as if it floats just above the floor.
    tl.set("#phone-shadow", { x: 700, y: 1000, scale: 0.8 }, 0);
    tl.to("#phone-shadow", { opacity: 1, x: 700, y: 1000, scale: 0.8, duration: 1.2, ease: "power3.inOut" }, T.GYM + 0.2);
    tl.to("#phone-shadow", { x: 700, y: 990, scale: 1.05, duration: 0.9, ease: "power3.inOut" }, T.SHEET + 0.2);
    tl.to("#phone-shadow", { x: 700, y: 1000, scale: 0.8, duration: 0.8, ease: "power3.inOut" }, T.CLOSE + 0.2);
    tl.to("#phone-shadow", { x: 460, y: 760, scaleX: 2.0, scaleY: 0.9, duration: 0.9, ease: "power3.inOut" }, T.LAND);
    tl.to("#phone-shadow", { opacity: 0, duration: 0.4 }, T.OUTRO - 0.1);
    tl.fromTo("#gym", { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 1.4, ease: "power2.out" }, T.GYM);
    tl.to("#win", { opacity: 0, duration: 0.9 }, T.GYM + 0.1);
    tl.to(["#ptr", "#dots"], { opacity: 0, duration: 0.3 }, T.GYM);
    // Why scan and not just open YouTube: a tap on "My version" shows what this version changes (the page's own sheet).
    tl.fromTo("#ph-tap", { x: 312, y: 80, opacity: 0, scale: 1.3 }, { x: 312, y: 80, opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" }, T.SHEET - 0.3);
    tl.to("#ph-tap", { scale: 0.8, duration: 0.1 }, T.SHEET);
    tl.to("#ph-tap", { opacity: 0, scale: 1.2, duration: 0.3 }, T.SHEET + 0.12);
    tl.to("#ph-top span", { scale: 0.94, duration: 0.08 }, T.SHEET);
    tl.to("#ph-top span", { scale: 1, duration: 0.4, ease: JELLY }, T.SHEET + 0.1);
    tl.to("#ph-dim", { opacity: 1, duration: 0.3 }, T.SHEET + 0.1);
    tl.to("#ph-sheet", { y: 0, duration: 0.55, ease: "power3.out" }, T.SHEET + 0.1);
    tl.fromTo("#ph-sheet .sr", { opacity: 0, x: 14 }, { opacity: 1, x: 0, duration: 0.3, stagger: 0.16, ease: "power3.out" }, T.SHEET + 0.45);
    tl.to("#phone", { scale: 1.18, y: -6, duration: 0.9, ease: "power3.inOut" }, T.SHEET + 0.2);
    tl.fromTo("#ph-tap", { x: 340, y: 451, opacity: 0, scale: 1.3 }, { x: 340, y: 451, opacity: 1, scale: 1, duration: 0.25, immediateRender: false, ease: "power2.out" }, T.CLOSE - 0.3);
    tl.to("#ph-tap", { scale: 0.8, duration: 0.1 }, T.CLOSE);
    tl.to("#ph-tap", { opacity: 0, scale: 1.2, duration: 0.3 }, T.CLOSE + 0.12);
    tl.to("#ph-sheet", { y: 400, duration: 0.4, ease: "power3.in" }, T.CLOSE + 0.08);
    tl.to("#ph-dim", { opacity: 0, duration: 0.3 }, T.CLOSE + 0.15);
    tl.to("#phone", { scale: 1.12, y: -10, duration: 0.8, ease: "power3.inOut" }, T.CLOSE + 0.2);
    // Under the sideways phone: my version as a bar. Jumping jacks drops out; High knees at 0.75× plays, and again.
    tl.set("#vbar", { opacity: 1 }, T.LAND + 0.5);
    tl.fromTo("#vb-ver", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, T.LAND + 0.55);
    tl.fromTo("#vb-sub", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, T.LAND + 0.75);
    tl.fromTo("#vb-row", { opacity: 0, scaleX: 0.92 }, { opacity: 1, scaleX: 1, duration: 0.6, ease: "power3.out" }, T.LAND + 0.9);
    tl.set("#vbar", { opacity: 0 }, 0);
    tl.to("#vs-jj", { flexGrow: 0.0001, opacity: 0, duration: 0.6, ease: "power3.inOut" }, T.LAND + 1.2);
    tl.fromTo("#vs-hk", { "--p": "0%" }, { "--p": "62%", duration: 2.6, ease: "none" }, T.LAND + 1.2);
    tl.set("#vb-head", { left: 0 }, 0);
    tl.fromTo("#vb-head", { opacity: 0 }, { opacity: 1, duration: 0.3 }, T.LAND + 1.1);
    tl.to("#vb-head", { left: 40, duration: 2.6, ease: "none" }, T.LAND + 1.8);
    tl.to("#vbar", { opacity: 0, duration: 0.4 }, T.OUTRO - 0.1);
    // On the mat: the phone turns sideways; the video fills the screen; a small timer sits in the corner.
    tl.to("#phone", { rotation: -90, x: -570, y: -10, scale: 1.12, duration: 0.9, ease: "power3.inOut" }, T.LAND);
    tl.to("#ph-play-v", { opacity: 0, duration: 0.25 }, T.LAND + 0.35);
    tl.to("#ph-status", { opacity: 0, duration: 0.2 }, T.LAND + 0.3);
    tl.to("#ph-top", { opacity: 0, duration: 0.2 }, T.LAND + 0.3);
    tl.fromTo("#ph-land", { opacity: 0 }, { opacity: 1, duration: 0.35 }, T.LAND + 0.45);
    tl.set("#lc0", { opacity: 1 }, 0);
    [1, 2, 3].forEach((k) => {
      const at = T.LAND + 0.6 + k * 0.9;
      tl.to(`#lc${k - 1}`, { opacity: 0, y: -6, duration: 0.12 }, at);
      tl.fromTo(`#lc${k}`, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.22, ease: "power3.out" }, at + 0.05);
    });
    }
    if (T.OUTRO !== undefined) {
    // ---- Outro.
    tl.to("#outro", { opacity: 1, duration: 0.6, ease: "power2.inOut" }, T.OUTRO);
    tl.fromTo("#outro div", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, ease: "back.out(1.6)" }, T.OUTRO + 0.3);
    tl.fromTo("#outro span", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, T.OUTRO + 0.55);
    tl.to(["#ptr", "#dots"], { opacity: 0, duration: 0.3 }, T.OUTRO);
    }

    window.__timelines["walk"] = tl;
  </script>
</template>
"""

if __name__ == "__main__":
    build()
