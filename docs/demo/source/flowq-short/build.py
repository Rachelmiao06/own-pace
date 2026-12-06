"""Builds the FlowQ short (index.html + compositions/short.html).

usage: python3 build.py
A designed animation, not a screen recording: the real class footage plays inside a drawn player, and a drawn FlowQ
card edits the same moves the player's bar shows. Markup is generated here (rows, segments); the motion is the
timeline in TIMELINE below. Change this file and run it again rather than editing the generated HTML.
"""
import json

DUR = 20.0

# The moves: id, name, seconds, talk?
MOVES = [
    ("intro", "Intro and welcome", 68, True),
    ("hip", "Hip circles", 69, False),
    ("dd", "Downward dog", 20, False),
    ("rlf", "Right leg flow", 27, False),
    ("cues", "Breathing cues", 42, True),
    ("llr", "Low lunge right", 50, False),
    ("llf", "Left leg flow", 31, False),
    ("lll", "Low lunge left", 41, False),
    ("vf", "Vinyasa flow", 97, False),
    ("liz", "Lizard pose, right side", 88, False),
]
REST = [60, 45, 80, 50, 70, 55]  # the rest of the class on the bar, unnamed
TRACK, GAP = 832, 3
PXS = (TRACK - GAP * (len(MOVES) + len(REST) - 1)) / (sum(m[2] for m in MOVES) + sum(REST))


def ramp(k):  # pink -> violet -> blue, k in 0..1
    stops = [(234, 98, 166), (183, 140, 231), (118, 149, 231)]
    a, b = (stops[0], stops[1]) if k < 0.5 else (stops[1], stops[2])
    u = k * 2 if k < 0.5 else k * 2 - 1
    return "#%02x%02x%02x" % tuple(round(a[i] + (b[i] - a[i]) * u) for i in range(3))


def colours():
    real = [m for m in MOVES if not m[3]]
    out = {}
    for i, m in enumerate(real):
        out[m[0]] = ramp(i / (len(real) - 1))
    for m in MOVES:
        if m[3]:
            out[m[0]] = "#c4c4cb"
    return out


def mmss(s):
    return f"{s // 60}:{s % 60:02d}"


def build():
    col = colours()
    segs, x, seg_data = [], 0.0, []
    for mid, name, secs, talk in MOVES:
        w = round(secs * PXS, 2)
        segs.append(f'<div class="seg" id="s-{mid}" style="width: {w}px; background: {col[mid]}"></div>')
        seg_data.append({"id": mid, "w": w, "x": round(x, 2)})
        x += w + GAP
    for i, secs in enumerate(REST):
        w = round(secs * PXS, 2)
        segs.append(f'<div class="seg rest" id="s-rest{i}" style="width: {w}px"></div>')
        seg_data.append({"id": f"rest{i}", "w": w, "x": round(x, 2)})
        x += w + GAP
    rows = []
    for slot, (mid, name, secs, talk) in enumerate(MOVES):
        tag = f'<div class="tag" style="left: {58 + len(name) * 11.6:.0f}px">Talk</div>' if talk else ""
        cls = "row talkrow" if talk else "row"
        if mid == "llr":
            rows.append(
                f'<div class="row" id="r-copy" style="top: 0px"><div class="grip"></div><div class="name">{name}</div>'
                f'<div class="ptag">0.75× Copy</div>'
                f'<div class="len" style="width: {round(secs * 2 / 0.75)}px; background: {col[mid]}"></div><div class="time">1:06</div><div class="more">···</div></div>'
            )
            rows.append(
                f'<div class="row" id="r-llr" style="top: {slot * 72}px"><div class="exp" id="exp">'
                '<div class="strip"><div class="chip" id="chip"><span class="v1">1× ▾</span><span class="v2">0.75× ▾</span></div>'
                '<div class="dupl" id="cp"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6.5" y="6.5" width="10" height="10" rx="2.5" fill="none" stroke="#202024" stroke-width="1.8"/><path d="M13.5 4.5 V4 a1.5 1.5 0 0 0 -1.5 -1.5 H5 A2.5 2.5 0 0 0 2.5 5 v7 a1.5 1.5 0 0 0 1.5 1.5 h0.5" fill="none" stroke="#202024" stroke-width="1.8"/></svg>Duplicate</div>'
                '<div class="skp">Skip</div></div></div>'
                f'<div class="glow"></div><div class="cur"></div><div class="grip"></div>'
                f'<div class="name">{name}</div><div class="len" id="llr-len" style="width: {secs * 2}px; background: {col[mid]}"></div>'
                f'<div class="ptag" id="llr-tag">0.75×</div>'
                f'<div class="time" id="llr-t1">{mmss(secs)}</div><div class="time" id="llr-t2">1:06</div><div class="more" id="llr-more">···</div></div>'
            )
            continue
        rows.append(
            f'<div class="{cls}" id="r-{mid}" style="top: {slot * 72}px"><div class="grip"></div>'
            f'<div class="name">{name}</div>{tag}'
            f'<div class="len" style="width: {secs * 2}px; background: {col[mid]}"></div>'
            f'<div class="time">{mmss(secs)}</div><div class="more">···</div></div>'
        )
    segs.append(f'<div class="seg" id="s-copy" style="width: {round(50 * PXS / 0.75, 2)}px; background: {col["llr"]}"></div>')
    html = TEMPLATE
    for k, v in {
        "__SEGS__": "\n              ".join(segs),
        "__ROWS__": "\n            ".join(rows),
        "__SEGDATA__": json.dumps(seg_data),
        "__ORDER__": json.dumps([m[0] for m in MOVES]),
        "__GAP__": str(GAP),
        "__DUR__": str(DUR),
        "__PLAYV__": "13.98",
    }.items():
        html = html.replace(k, v)
    open("compositions/short.html", "w").write(html)
    open("index.html", "w").write(INDEX.replace("__DUR__", str(DUR)))
    print("built", DUR, "s;", len(seg_data), "segments; px/s", round(PXS, 3))


INDEX = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=2160, height=2160" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 2160px; height: 2160px; overflow: hidden; background: #f2f2f0; }
      #root { position: relative; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="__DUR__" data-width="2160" data-height="2160">
      <div id="short" data-composition-id="short" data-composition-src="compositions/short.html"
        data-start="0" data-duration="__DUR__" data-track-index="1" data-track-kind="graphics" data-width="2160" data-height="2160"></div>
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
    #root {
      position: absolute; inset: 0; overflow: hidden; font-family: "Geist", sans-serif; color: #202024;
      --line: #e5e5e8; --surface: #f3f3f4; --muted: #6b6b73;
      --grad: linear-gradient(90deg, #ea62a6, #b78ce7, #7695e7);
    }
    /* Designed at 1080 and drawn at 2x. */
    #stage { position: absolute; left: 0; top: 0; width: 1080px; height: 1080px; transform: scale(2); transform-origin: 0 0; }
    #bg { position: absolute; left: -60px; top: -60px; width: 1200px; height: 1200px; object-fit: cover; }
    #veil { position: absolute; inset: 0; background: radial-gradient(90% 90% at 50% 40%, rgb(250 250 249 / 0.50) 0%, rgb(240 240 238 / 0.74) 100%); }
    #space { position: absolute; inset: 0; perspective: 1500px; perspective-origin: 50% 42%; }
    #rig { position: absolute; inset: 0; transform-style: preserve-3d; }
    .bob { position: absolute; left: 0; top: 0; transform-style: preserve-3d; }

    /* The browser window around the player (it melts away once the card is out). */
    #browser { position: absolute; left: 50px; top: 190px; width: 980px; height: 660px; border-radius: 20px; background: #ffffff; overflow: hidden;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.06), 0 46px 110px rgb(32 32 36 / 0.20), 0 12px 30px rgb(32 32 36 / 0.08); }
    #tabs { position: absolute; left: 0; top: 0; width: 980px; height: 44px; background: #e7e7ea; }
    .light { position: absolute; top: 16px; width: 12px; height: 12px; border-radius: 50%; background: #c9c9cf; }
    #tab { position: absolute; left: 86px; top: 8px; width: 300px; height: 36px; border-radius: 12px 12px 0 0; background: #ffffff; display: flex; align-items: center; gap: 9px; padding: 0 14px; font-size: 14px; white-space: nowrap; overflow: hidden; }
    #tab i { width: 18px; height: 13px; border-radius: 4px; background: #e5383b; position: relative; flex: none; }
    #tab i::after { content: ""; position: absolute; left: 7px; top: 3.5px; border-left: 5px solid #fff; border-top: 3px solid transparent; border-bottom: 3px solid transparent; }
    #bar { position: absolute; left: 0; top: 44px; width: 980px; height: 52px; background: #ffffff; border-bottom: 1px solid var(--line); }
    .nav { position: absolute; top: 18px; width: 16px; height: 16px; border-radius: 50%; border: 2px solid #b9b9bf; }
    #addr { position: absolute; left: 118px; top: 9px; width: 610px; height: 34px; border-radius: 17px; background: var(--surface); font-size: 15px; color: #4a4a52; display: flex; align-items: center; padding-left: 18px; }
    #ext-hit { position: absolute; left: 836px; top: 5px; width: 42px; height: 42px; border-radius: 50%; background: rgb(32 32 36 / 0.09); opacity: 0; }
    #ext-fq { position: absolute; left: 843px; top: 12px; width: 28px; height: 28px; }
    #ext-pz { position: absolute; left: 892px; top: 15px; width: 22px; height: 22px; }
    #ext-me { position: absolute; left: 932px; top: 13px; width: 26px; height: 26px; border-radius: 50%; background: #d4d4d8; }
    #yt-title { position: absolute; left: 24px; top: 520px; font-size: 22px; font-weight: 700; letter-spacing: -0.01em; }
    #yt-by { position: absolute; left: 24px; top: 554px; font-size: 16px; color: var(--muted); }

    .rec { position: absolute; left: 664px; width: 292px; height: 74px; }
    .rec::before { content: ""; position: absolute; left: 0; top: 0; width: 124px; height: 70px; border-radius: 10px; background: #ececef; }
    .rec::after { content: ""; position: absolute; left: 138px; top: 8px; width: 140px; height: 12px; border-radius: 6px; background: #ececef; box-shadow: 0 22px 0 #f1f1f3, -30px 44px 0 -1px #f4f4f6; }

    /* The player. */
    #player {
      position: absolute; left: 74px; top: 308px; width: 880px; height: 550px; border-radius: 18px; background: #ffffff;
      transform-origin: 0 0; overflow: hidden;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.05), 0 46px 110px rgb(32 32 36 / 0.22), 0 12px 30px rgb(32 32 36 / 0.10);
    }
    #screen { position: absolute; left: 0; top: 0; width: 880px; height: 494px; overflow: hidden; background: #1c1c1f; }
    .foot { position: absolute; left: -12.66px; top: -55.4px; width: 1266.2px; height: 712.2px; }
    #sweep { position: absolute; top: 0; left: 0; width: 320px; height: 494px; opacity: 0;
      background: linear-gradient(90deg, rgb(234 98 166 / 0) 0%, rgb(234 98 166 / 0.42) 30%, rgb(183 140 231 / 0.5) 52%, rgb(118 149 231 / 0.42) 74%, rgb(118 149 231 / 0) 100%); }
    #track { position: absolute; left: 24px; top: 518px; width: 832px; height: 8px; }
    #plain { position: absolute; inset: 0; border-radius: 4px; background: #dcdce0; }
    #plain-played { position: absolute; left: 0; top: 0; height: 8px; width: 122px; border-radius: 4px; background: #8b8b93; }
    .seg { position: absolute; left: 0; top: 0; height: 8px; border-radius: 4px; transform-origin: 50% 50%; }
    .seg.rest { background: #cfd8f3; }
    #head { position: absolute; left: -8px; top: -4px; width: 16px; height: 16px; border-radius: 50%; background: #202024; box-shadow: 0 0 0 3px #fff; }

    /* The card (660 x 840, drawn at 0.8). */
    #card {
      position: absolute; left: 276px; top: 380px; width: 660px; height: 840px; border-radius: 28px; background: #ffffff;
      transform-origin: 0 0; transform-style: preserve-3d;
      box-shadow: 0 0 0 1px rgb(32 32 36 / 0.05), 0 50px 120px rgb(32 32 36 / 0.22), 0 14px 34px rgb(32 32 36 / 0.10);
    }
    #cover { position: absolute; left: 30px; top: 30px; width: 148px; height: 84px; border-radius: 12px; object-fit: cover; }
    #ttl { position: absolute; left: 198px; top: 36px; font-size: 22px; font-weight: 600; width: 330px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sub { position: absolute; left: 198px; top: 68px; font-size: 18px; color: var(--muted); }
    #total { position: absolute; left: 198px; top: 94px; height: 30px; width: 220px; overflow: hidden; }
    .tot { position: absolute; left: 0; top: 0; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 20px; white-space: nowrap; opacity: 0; }
    .tot b { font-weight: 500; color: var(--muted); font-family: "Geist", sans-serif; font-size: 17px; margin-left: 6px; }
    #sw { position: absolute; left: 556px; top: 50px; width: 74px; height: 40px; border-radius: 20px; background: #202024; }
    #sw::after { content: ""; position: absolute; right: 5px; top: 5px; width: 30px; height: 30px; border-radius: 50%; background: #fff; }
    #hr { position: absolute; left: 30px; right: 30px; top: 200px; height: 1px; background: var(--line); }
    #edit-h { position: absolute; left: 30px; top: 222px; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
    #talk { position: absolute; left: 180px; top: 138px; height: 46px; padding: 0 18px; border-radius: 23px; background: var(--surface);
      font-size: 18px; font-weight: 600; display: flex; align-items: center; gap: 8px; overflow: hidden; }
    #talk .fill { position: absolute; inset: 0; background: #202024; opacity: 0; border-radius: 23px; }
    #talk span, #talk svg { position: relative; }
    #done { position: absolute; right: 30px; top: 214px; height: 44px; padding: 0 18px; border-radius: 12px; border: 1.5px solid #202024; font-size: 18px; font-weight: 600; display: flex; align-items: center; }
    #play { position: absolute; left: 30px; top: 138px; height: 46px; padding: 0 24px; border-radius: 12px; background: #202024; color: #fff; font-size: 18px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
    #list { position: absolute; left: 18px; right: 18px; top: 272px; height: 556px; overflow: hidden; border-radius: 16px;
      -webkit-mask-image: linear-gradient(180deg, #000 86%, transparent 100%); mask-image: linear-gradient(180deg, #000 86%, transparent 100%); }
    .row { position: absolute; left: 0; width: 624px; height: 64px; border-radius: 16px; background: #ffffff; transform-origin: 50% 50%; }
    .row .grip { position: absolute; left: 16px; top: 22px; width: 12px; height: 20px; background: radial-gradient(circle, #9a9aa2 1.6px, transparent 2px) 0 0 / 6px 7px; }
    .row .name { position: absolute; left: 46px; top: 9px; font-size: 22px; font-weight: 600; white-space: nowrap; }
    .row .tag { position: absolute; top: 12px; height: 26px; padding: 0 11px; border-radius: 13px; font-size: 15px; font-weight: 600; display: flex; align-items: center; background: var(--surface); color: #4a4a52; }
    .row .len { position: absolute; left: 46px; top: 44px; height: 6px; border-radius: 3px; transform-origin: 0 50%; }
    .row .time { position: absolute; right: 66px; top: 19px; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 20px; }
    .talkrow .name { color: #6b6b73; }
    .row .glow { position: absolute; inset: -2px; border-radius: 18px; padding: 2px; opacity: 0; background: var(--grad);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
    .row .cur { position: absolute; inset: 0; border-radius: 16px; background: #fdeef5; opacity: 0; }
    .row .more { position: absolute; right: 12px; top: 14px; width: 36px; height: 36px; border-radius: 10px; font-size: 20px; letter-spacing: 1px; color: #6b6b73; display: flex; align-items: center; justify-content: center; }
    .row .ptag { position: absolute; right: 136px; top: 21px; font-size: 18px; color: var(--muted); white-space: nowrap; }
    .row::after { content: ""; position: absolute; left: 8px; right: 8px; bottom: -4.5px; height: 1px; background: var(--line); }
    .exp { position: absolute; left: 0; top: 0; width: 624px; height: 118px; border-radius: 16px; background: linear-gradient(90deg, #fdf1f6 0%, #f3f2fb 100%); transform-origin: 50% 0; }
    .strip { position: absolute; left: 44px; top: 66px; display: flex; gap: 22px; align-items: center; }
    .chip { position: relative; height: 40px; min-width: 86px; padding: 0 16px; border-radius: 20px; background: #ffffff; border: 1px solid var(--line); font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 18px; display: flex; align-items: center; justify-content: center; }
    .chip .v2 { position: absolute; }
    .dupl { display: flex; align-items: center; gap: 8px; font-size: 19px; font-weight: 600; height: 40px; padding: 0 6px; border-radius: 10px; }
    .dupl svg { width: 20px; height: 20px; }
    .skp { font-size: 19px; color: var(--muted); }
    #r-llr { z-index: 6; }
    #r-copy { z-index: 5; }
    #talk .on { position: absolute; left: 18px; white-space: nowrap; }
    #now { position: absolute; left: 30px; right: 30px; top: 130px; height: 56px; }
    #now-name { position: absolute; left: 0; top: 8px; font-size: 30px; font-weight: 700; letter-spacing: -0.02em; }
    .cnt { position: absolute; right: 0; top: 14px; font-family: "IBM Plex Mono", monospace; font-weight: 500; font-size: 24px; white-space: nowrap; }
    .cnt small { font-family: "Geist", sans-serif; font-size: 17px; color: var(--muted); margin-left: 6px; }
    #flash { position: absolute; inset: 0; background: #ffffff; opacity: 0; }
    #endveil { position: absolute; inset: 0; background: #fbfbfa; opacity: 0; }
    #endmark { position: absolute; left: 0; right: 0; top: 400px; display: flex; align-items: center; justify-content: center; gap: 22px; }
    #endmark img { width: 104px; height: 104px; }
    #endmark div { font-size: 88px; font-weight: 700; letter-spacing: -0.03em; }
    #endline { position: absolute; left: 0; right: 0; top: 560px; text-align: center; font-size: 34px; color: #55555c; }

    #ptr { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 40; }
    #ptr svg { position: absolute; left: -6px; top: -3px; width: 40px; height: 40px; transform-origin: 6px 3px; filter: drop-shadow(0 6px 8px rgb(32 32 36 / 0.28)); }
    #ripple { position: absolute; left: -34px; top: -34px; width: 68px; height: 68px; border-radius: 50%; opacity: 0;
      background: radial-gradient(circle, rgb(183 140 231 / 0) 40%, rgb(183 140 231 / 0.5) 62%, rgb(118 149 231 / 0) 72%); }
    #credit { position: absolute; right: 28px; bottom: 22px; font-size: 13px; color: #3f3f46; z-index: 5; }
  </style>

  <div id="root" data-composition-id="short" data-width="2160" data-height="2160">
    <div id="stage" data-layout-allow-overflow>
      <img id="bg" src="assets/coach.jpg" alt="" data-color-grading='{"preset":null,"intensity":1,"effects":{"blur":0.8}}' />
      <div id="veil"></div>
      <div id="space">
        <div id="rig">
          <div class="bob" id="pbob">
            <div id="browser">
              <div id="tabs"><div class="light" style="left: 18px"></div><div class="light" style="left: 38px"></div><div class="light" style="left: 58px"></div>
                <div id="tab"><i></i>30 Minute Full Body Vinyasa Yoga Class - YouTube</div></div>
              <div id="bar"><div class="nav" style="left: 22px"></div><div class="nav" style="left: 54px"></div><div class="nav" style="left: 86px"></div>
                <div id="addr">youtube.com/watch?v=Cy1oZLVK2vo</div>
                <div id="ext-hit"></div>
                <img id="ext-fq" src="assets/flowq-icon.svg" alt="" />
                <svg id="ext-pz" viewBox="0 0 22 22" aria-hidden="true"><path d="M8 3.5a2 2 0 0 1 4 0V5h4.5v4.5H18a2 2 0 0 1 0 4h-1.5V18H12v-1.5a2 2 0 0 0-4 0V18H3.5v-4.5H5a2 2 0 0 0 0-4H3.5V5H8z" fill="none" stroke="#8b8b93" stroke-width="1.7" stroke-linejoin="round"/></svg>
                <div id="ext-me"></div></div>
              <div class="rec" style="top: 118px"></div><div class="rec" style="top: 204px"></div><div class="rec" style="top: 290px"></div><div class="rec" style="top: 376px"></div><div class="rec" style="top: 462px"></div>
              <div id="yt-title">30 Minute Full Body Vinyasa Yoga Class</div>
              <div id="yt-by">Doron Yoga</div>
            </div>
            <div id="player">
              <div id="screen">
                <img class="foot" id="hold" src="assets/hold.jpg" alt="" />
                <video class="foot clip" id="vid-a" src="assets/footage.mp4" muted playsinline data-start="0" data-duration="3.85" data-media-start="26.35" data-track-index="2"></video>
                <video class="foot clip" id="vid-b" src="assets/footage.mp4" muted playsinline data-start="__PLAYV__" data-duration="4.3" data-media-start="69.3" data-track-index="2"></video>
                <div id="flash"></div>
                <div id="sweep"></div>
              </div>
              <div id="track">
                <div id="plain"><div id="plain-played"></div></div>
              __SEGS__
                <div id="head"></div>
              </div>
            </div>
          </div>
          <div class="bob" id="cbob">
            <div id="card">
              <img id="cover" src="assets/cover.jpg" alt="" />
              <div id="ttl">30 Minute Full Body Vinyasa Yoga Class</div>
              <div id="sub">Doron Yoga</div>
              <div id="total"><div class="tot" id="t0">27:25<b>total</b></div><div class="tot" id="t1">25:35<b>total</b></div><div class="tot" id="t2">25:51<b>total</b></div><div class="tot" id="t3">26:57<b>total</b></div></div>
              <div id="sw"></div>
              <div id="hr"></div>
              <div id="edit-h">Edit moves</div>
              <div id="talk"><div class="fill"></div>
                <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 6h12M4 10h8M4 14h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M13 12l4 4M17 12l-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                <span class="off">Skip the talking</span><span class="on">✓ Talking skipped</span></div>
              <div id="play">Start <span>→</span></div>
              <div id="done">Done editing</div>
              <div id="now"><div id="now-name">Low lunge right</div><div class="cnt" id="c0">1:06<small>left</small></div><div class="cnt" id="c1">1:05<small>left</small></div><div class="cnt" id="c2">1:04<small>left</small></div><div class="cnt" id="c3">1:03<small>left</small></div></div>
              <div id="list">
            __ROWS__
              </div>
            </div>
          </div>
          <div id="ptr">
            <div id="ripple"></div>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.5 L4 19.5 L8.6 15.4 L11.6 22 L14.6 20.7 L11.7 14.3 L18 14.3 Z" fill="#111114" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" /></svg>
          </div>
        </div>
      </div>
      <div id="endveil"></div>
      <div id="endmark"><img src="assets/flowq-icon.svg" alt="" /><div>FlowQ</div></div>
      <div id="endline">Your favorite workout, your way.</div>
      <div id="credit">Class: Doron Yoga (CC BY)</div>
    </div>
  </div>

  <script>
    const tl = gsap.timeline({ paused: true });
    const SEG = __SEGDATA__;
    const ORDER = __ORDER__;
    const DUR = __DUR__;
    const JELLY = "elastic.out(1, 0.45)";
    const SOFT = "elastic.out(1, 0.7)";

    // Everything floats: a slow bob on each object, the background drifting the other way.
    tl.fromTo("#bg", { scale: 1.04, x: 14, y: 6 }, { scale: 1.1, x: -14, y: -6, duration: DUR, ease: "none" }, 0);
    tl.fromTo("#pbob", { y: -5 }, { y: 5, duration: 2.4, ease: "sine.inOut", repeat: Math.ceil(DUR / 2.4), yoyo: true }, 0);
    tl.fromTo("#cbob", { y: 4 }, { y: -4, duration: 2.9, ease: "sine.inOut", repeat: Math.ceil(DUR / 2.9), yoyo: true }, 0);
    tl.fromTo("#rig", { rotationY: -3, rotationX: 2 }, { rotationY: -7, rotationX: 5, duration: 4.4, ease: "sine.inOut" }, 0);

    // Start: the plain bar, no segments, no card.
    SEG.forEach((s) => tl.set(`#s-${s.id}`, { x: s.x, scaleY: 0, opacity: 0 }, 0));
    tl.set("#head", { x: 122 }, 0);
    tl.set("#list .row", { opacity: 0 }, 0);
    tl.set(["#s-copy", "#exp", "#llr-tag", "#llr-t2", "#chip .v2", "#talk .on", "#now", ".cnt", "#endmark", "#endline"], { opacity: 0 }, 0);
    tl.fromTo("#space", { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power2.out" }, 0);

    // Pointer (stage px).
    const ptrTo = (x, y, at, d = 0.7, ease = "sine.inOut") => tl.to("#ptr", { x, y, duration: d, ease }, at);
    const press = (at, target) => {
      tl.to("#ptr svg", { scale: 0.88, duration: 0.08, ease: "power2.out" }, at);
      tl.to("#ptr svg", { scale: 1, duration: 0.45, ease: "elastic.out(1, 0.5)" }, at + 0.1);
      tl.fromTo("#ripple", { opacity: 0.7, scale: 0.4 }, { opacity: 0, scale: 1.3, duration: 0.55, ease: "power2.out" }, at);
      if (target) {
        tl.to(target, { scale: 0.86, duration: 0.08, ease: "power2.out" }, at);
        tl.to(target, { scale: 1, duration: 0.55, ease: JELLY }, at + 0.09);
      }
    };

    // 1. A browser, YouTube in a tab, FlowQ pinned in the toolbar. We start close on that corner; the pointer taps the icon.
    const FQ = { x: 50 + 843 + 14, y: 190 + 44 + 12 + 14 };
    tl.set("#player", { scale: 0.7 }, 0);
    tl.set("#rig", { transformOrigin: `${FQ.x - 20}px ${FQ.y - 10}px` }, 0);
    tl.fromTo("#rig", { scale: 1.36 }, { scale: 1.36, duration: 0.01 }, 0);
    tl.fromTo("#ptr", { x: 660, y: 470, opacity: 0 }, { x: FQ.x + 5, y: FQ.y + 7, opacity: 1, duration: 0.95, ease: "power3.inOut" }, 0.2);
    tl.to("#ext-hit", { opacity: 1, duration: 0.2 }, 0.95);
    const TAP = 1.3;
    press(TAP, "#ext-fq");
    tl.to("#rig", { scale: 1, duration: 1.15, ease: "power3.inOut" }, TAP + 0.2);

    // 2. The card grows out of the icon and lands where it lives: beside the video.
    const IN = TAP + 0.25;
    const S0 = 0.05, SB = 0.44;
    tl.set("#card", { scale: S0, x: FQ.x - 276 - 660 * S0, y: FQ.y + 12 - 380, opacity: 0 }, 0.02);
    tl.to("#card", { opacity: 1, duration: 0.12 }, IN);
    tl.to("#card", { scale: SB, x: 714 - 276, y: 308 - 380, duration: 0.9, ease: "power4.out" }, IN);
    tl.to("#ext-hit", { opacity: 0, duration: 0.4 }, IN + 0.7);
    tl.fromTo("#t0", { opacity: 0 }, { opacity: 1, duration: 0.4 }, IN + 0.5);

    // 3. It reads the video: a band of the timeline's colours crosses it; the bar breaks into moves, and each
    //    move drops into the card's list as its piece of the bar appears.
    const RD = IN + 0.55;
    tl.fromTo("#sweep", { x: -320, opacity: 0 }, { x: 120, opacity: 1, duration: 0.3, ease: "power1.in" }, RD);
    tl.to("#sweep", { x: 760, duration: 0.7, ease: "none" }, RD + 0.3);
    tl.to("#sweep", { x: 900, opacity: 0, duration: 0.2, ease: "power1.out" }, RD + 1.0);
    tl.to("#plain", { opacity: 0, duration: 0.5, ease: "power2.out" }, RD + 0.25);
    SEG.forEach((s) => {
      const at = RD + 0.2 + (s.x / 832) * 0.85; // each appears as the band passes over it
      tl.to(`#s-${s.id}`, { opacity: 1, duration: 0.1 }, at);
      tl.fromTo(`#s-${s.id}`, { scaleY: 0 }, { scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.38)" }, at);
      if (ORDER.includes(s.id)) {
        tl.fromTo(`#r-${s.id}`, { opacity: 0, y: -26, scaleY: 0.7 }, { opacity: 1, y: 0, scaleY: 1, duration: 0.7, ease: JELLY }, at + 0.08);
        tl.fromTo(`#r-${s.id} .len`, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "power3.out" }, at + 0.18);
      }
    });
    ptrTo(FQ.x - 60, FQ.y + 250, TAP + 0.5, 1.1);

    // 4. Close-up for editing: the browser falls away; the player rises, the card comes forward under it.
    const UN = RD + 1.75;
    tl.to("#browser", { opacity: 0, scale: 1.03, duration: 0.6, ease: "power2.inOut" }, UN);
    tl.to("#player", { x: 276 - 74, y: 30 - 308, scale: 0.6, borderRadius: 24, duration: 1.15, ease: "power3.inOut" }, UN);
    tl.to("#card", { scale: 0.8, x: 0, y: 0, duration: 1.15, ease: "power3.inOut" }, UN + 0.05);
    ORDER.forEach((id, i) => {
      const at = UN + 0.75 + i * 0.05;
      tl.to(`#s-${id}`, { scaleY: 2.2, duration: 0.12, ease: "power2.out" }, at);
      tl.to(`#s-${id}`, { scaleY: 1, duration: 0.5, ease: JELLY }, at + 0.12);
      tl.fromTo(`#r-${id} .len`, { scaleY: 1 }, { scaleY: 1.9, duration: 0.12, ease: "power2.out" }, at);
      tl.to(`#r-${id} .len`, { scaleY: 1, duration: 0.5, ease: JELLY }, at + 0.12);
    });
    ptrTo(620, 720, UN + 0.1, 1.1);

    // ---------- Editing, in close-up. Card px -> stage px: (276 + 0.8x, 380 + 0.8y). ----------
    const C = (x, y) => [276 + 0.8 * x, 380 + 0.8 * y];
    const R = 72, LT = 272, LX = 18, GAP = __GAP__, EX = 54;
    const rowY = (slot) => LT + slot * R + 32;
    const home = { intro: 0, hip: 1, dd: 2, rlf: 3, cues: 4, llr: 5, llf: 6, lll: 7, vf: 8, liz: 9, copy: 0 };
    const place = (id, slot, at, d = 0.75, ease = JELLY, extra = 0) => tl.to(`#r-${id}`, { y: (slot - home[id]) * R + extra, duration: d, ease }, at);
    const cptr = (cx, cy, at, d = 0.7, ease = "sine.inOut") => { const [x, y] = C(cx, cy); return ptrTo(x, y, at, d, ease); };
    // The bar: lay the segments out again in a new order (and widths), each springing to its place.
    const W = Object.fromEntries(SEG.map((s) => [s.id, s.w]));
    const RESTIDS = SEG.filter((s) => s.id.startsWith("rest")).map((s) => s.id);
    const relay = (order, at, d = 0.75) => {
      let x = 0;
      [...order, ...RESTIDS].forEach((id, k) => { tl.to(`#s-${id}`, { x, duration: d, ease: JELLY }, at + 0.02 * k); x += W[id] + GAP; });
    };
    let tot = 0;
    const total = (at) => {
      const a = `#t${tot}`, b = `#t${++tot}`;
      tl.to(a, { opacity: 0, y: -18, duration: 0.22, ease: "power2.in" }, at);
      tl.fromTo(b, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, at + 0.12);
    };

    // E1. Skip the talking: one tap; the talk rows squeeze out, their grey pieces drop off the bar.
    const TK = UN + 1.75;
    cptr(272, 164, UN + 1.0, 0.7);
    press(TK, "#talk");
    tl.to("#talk .fill", { opacity: 1, duration: 0.2 }, TK + 0.05);
    tl.to("#talk", { color: "#ffffff", width: 204, duration: 0.3, ease: "power2.out" }, TK + 0.05);
    tl.to(["#talk .off", "#talk svg"], { opacity: 0, duration: 0.12 }, TK + 0.05);
    tl.to("#talk .on", { opacity: 1, duration: 0.2 }, TK + 0.14);
    ["intro", "cues"].forEach((id) => {
      tl.to(`#r-${id}`, { scaleY: 0.6, scaleX: 0.96, opacity: 0.5, duration: 0.14, ease: "power2.in" }, TK + 0.15);
      tl.to(`#r-${id}`, { scaleY: 0, opacity: 0, duration: 0.25, ease: "power3.in" }, TK + 0.29);
      tl.to(`#s-${id}`, { y: 14, scaleY: 0.2, opacity: 0, duration: 0.35, ease: "power3.in" }, TK + 0.15);
    });
    let order = ["hip", "dd", "rlf", "llr", "llf", "lll", "vf", "liz"];
    order.forEach((id, k) => place(id, k, TK + 0.4 + 0.035 * k));
    relay(order, TK + 0.42);
    total(TK + 0.45);

    // E2. Drag Low lunge right to the top: it squashes, lifts, leans; rows spring aside; its piece of the bar goes first.
    const LIFT = TK + 1.35;
    cptr(LX + 34, rowY(3), TK + 0.55, 0.75);
    press(LIFT);
    tl.to("#r-llr", { scaleY: 0.86, scaleX: 1.05, duration: 0.1, ease: "power2.out" }, LIFT);
    tl.to("#r-llr", { scaleX: 1.06, scaleY: 1.06, duration: 0.55, ease: JELLY }, LIFT + 0.1);
    tl.to("#r-llr", { boxShadow: "0 24px 50px rgba(32,32,36,0.22), 0 6px 14px rgba(32,32,36,0.10)", duration: 0.3 }, LIFT + 0.05);
    tl.to("#s-llr", { y: -9, scaleY: 1.8, duration: 0.3, ease: "power2.out" }, LIFT + 0.05);
    const D0 = LIFT + 0.3, DD = 0.95;
    place("llr", 0, D0, DD, "power2.inOut");
    cptr(LX + 34, rowY(0), D0, DD, "power2.inOut");
    tl.to("#r-llr", { rotation: -2.5, duration: DD * 0.45, ease: "power2.out" }, D0);
    tl.to("#r-llr", { rotation: 0, duration: 0.6, ease: SOFT }, D0 + DD * 0.55);
    [["rlf", 3], ["dd", 2], ["hip", 1]].forEach(([id, sl], k) => place(id, sl, D0 + DD * (0.18 + 0.27 * k), 0.7));
    order = ["llr", "hip", "dd", "rlf", "llf", "lll", "vf", "liz"];
    relay(order, D0 + 0.1, 0.95);
    const DROP = D0 + DD + 0.08;
    tl.to("#r-llr", { scaleY: 0.84, scaleX: 1.08, duration: 0.11, ease: "power3.in" }, DROP);
    tl.to("#r-llr", { scaleX: 1, scaleY: 1, duration: 0.8, ease: "elastic.out(1, 0.35)" }, DROP + 0.11);
    tl.to("#r-llr", { boxShadow: "0 0px 0px rgba(32,32,36,0)", duration: 0.3 }, DROP + 0.05);
    tl.to("#s-llr", { y: 0, scaleY: 1, duration: 0.7, ease: "elastic.out(1, 0.35)" }, DROP);
    tl.fromTo("#r-llr .glow", { opacity: 0 }, { opacity: 1, duration: 0.2 }, DROP + 0.05);
    tl.to("#r-llr .glow", { opacity: 0, duration: 0.7, ease: "power2.inOut" }, DROP + 0.5);

    // E3. The row's ⋯ opens its tools in place (as the card does): speed, Duplicate, Skip.
    const MORE = DROP + 0.85;
    cptr(LX + 624 - 30, rowY(0), DROP + 0.2, 0.6);
    press(MORE, "#llr-more");
    tl.fromTo("#exp", { opacity: 0, scaleY: 0.55 }, { opacity: 1, scaleY: 1, duration: 0.6, ease: JELLY }, MORE + 0.06);
    tl.fromTo("#exp .strip > *", { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.45, ease: "back.out(2)", stagger: 0.05 }, MORE + 0.12);
    const below1 = [["hip", 1], ["dd", 2], ["rlf", 3], ["llf", 4], ["lll", 5], ["vf", 6], ["liz", 7]];
    below1.forEach(([id, sl], k) => place(id, sl, MORE + 0.08 + 0.03 * k, 0.7, JELLY, EX));

    // One tap on the speed: 1× → 0.75×. The row's bar and its piece of the player's bar stretch; time and total roll.
    const CHIP = { x: LX + 44 + 43, y: rowY(0) + 54 };
    const SP = MORE + 0.85;
    cptr(CHIP.x, CHIP.y, MORE + 0.2, 0.55);
    press(SP, "#chip");
    tl.to("#chip .v1", { opacity: 0, y: -12, duration: 0.16, ease: "power2.in" }, SP + 0.05);
    tl.fromTo("#chip .v2", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.35, ease: "back.out(2)" }, SP + 0.1);
    tl.fromTo("#chip", { minWidth: 86 }, { minWidth: 108, duration: 0.6, ease: JELLY }, SP + 0.08);
    tl.fromTo("#llr-tag", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.55, ease: JELLY }, SP + 0.15);
    tl.fromTo("#llr-len", { scaleX: 1 }, { scaleX: 1.333, duration: 0.9, ease: "elastic.out(1, 0.4)" }, SP + 0.12);
    tl.to("#s-llr", { width: W.llr / 0.75, duration: 0.9, ease: "elastic.out(1, 0.4)" }, SP + 0.12);
    W.llr = W.llr / 0.75; W.copy = W.llr;
    relay(order, SP + 0.12, 0.9);
    tl.to("#llr-t1", { opacity: 0, y: -10, duration: 0.2 }, SP + 0.12);
    tl.fromTo("#llr-t2", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, SP + 0.18);
    total(SP + 0.2);

    // E4. One tap on Duplicate: a twin row springs in below; a twin piece splits off on the bar.
    const CP = { x: LX + 44 + 108 + 22 + 66, y: rowY(0) + 54 };
    const DUP = SP + 0.95;
    cptr(CP.x, CP.y, SP + 0.3, 0.5);
    press(DUP, "#cp");
    tl.fromTo("#r-copy", { opacity: 1, y: EX * 0.4, scaleY: 0.6 }, { y: R + EX, scaleY: 1, duration: 0.85, ease: JELLY }, DUP + 0.08);
    const below2 = [["hip", 2], ["dd", 3], ["rlf", 4], ["llf", 5], ["lll", 6], ["vf", 7], ["liz", 8]];
    below2.forEach(([id, sl], k) => place(id, sl, DUP + 0.12 + 0.04 * k, 0.75, JELLY, EX));
    tl.set("#s-copy", { x: 0, opacity: 1, scaleY: 1 }, DUP + 0.08);
    order = ["llr", "copy", "hip", "dd", "rlf", "llf", "lll", "vf", "liz"];
    relay(order, DUP + 0.08, 0.85);
    tl.fromTo("#s-copy", { scaleY: 2.4 }, { scaleY: 1, duration: 0.7, ease: JELLY }, DUP + 0.1);
    total(DUP + 0.2);
    // the row closes again
    const CL = DUP + 0.95;
    tl.to("#exp", { opacity: 0, scaleY: 0.6, duration: 0.3, ease: "power2.in" }, CL);
    tl.to("#r-copy", { y: R, duration: 0.7, ease: JELLY }, CL + 0.05);
    below2.forEach(([id, sl], k) => place(id, sl, CL + 0.05 + 0.03 * k, 0.7, JELLY, 0));

    // ---------- Start: back to the full browser. YouTube plays my version, from my first move. ----------
    const ST = CL + 0.85;
    cptr(30 + 62, 162, CL + 0.1, 0.7);
    press(ST, "#play");
    const BK = ST + 0.25;
    tl.to("#browser", { opacity: 1, scale: 1, duration: 0.7, ease: "power2.inOut" }, BK + 0.15);
    tl.to("#player", { x: 0, y: 0, scale: 0.7, borderRadius: 18, duration: 1.1, ease: "power3.inOut" }, BK);
    tl.to("#card", { scale: 0.44, x: 714 - 276, y: 308 - 380, duration: 1.1, ease: "power3.inOut" }, BK);
    tl.to(["#talk", "#play"], { opacity: 0, duration: 0.25 }, BK);
    tl.fromTo("#now", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, BK + 0.2);
    tl.to("#c0", { opacity: 1, duration: 0.2 }, BK + 0.25);
    tl.to("#r-llr .cur", { opacity: 1, duration: 0.3 }, BK + 0.3);
    // the video jumps to that move: a soft flash, the playhead springs to the front of the bar
    const PV = BK + 1.0;
    tl.fromTo("#flash", { opacity: 0 }, { opacity: 0.85, duration: 0.14, ease: "power2.out" }, PV - 0.14);
    tl.to("#flash", { opacity: 0, duration: 0.45, ease: "power2.out" }, PV);
    tl.to("#head", { x: 2, duration: 0.8, ease: JELLY }, PV - 0.1);
    tl.to("#head", { x: 6.5, duration: 4.2, ease: "none" }, PV + 0.7);
    [1, 2, 3].forEach((k) => {
      const at = PV + 0.35 + k * 1.333 - 1.0; // the class runs at 0.75×: a second of it takes 1.33 s
      tl.to(`#c${k - 1}`, { opacity: 0, y: -10, duration: 0.15 }, at);
      tl.fromTo(`#c${k}`, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.25, ease: "power3.out" }, at + 0.08);
    });
    ptrTo(430, 640, BK + 0.1, 1.2);
    tl.to("#ptr", { opacity: 0, duration: 0.4 }, BK + 1.4);

    // ---------- Close: the mark and the promise; then out, ready to loop. ----------
    const EN = PV + 3.6;
    tl.to("#space", { opacity: 0, scale: 0.97, duration: 0.6, ease: "power2.inOut" }, EN);
    tl.to("#endveil", { opacity: 0.8, duration: 0.6, ease: "power2.inOut" }, EN);
    tl.fromTo("#endmark", { opacity: 0, y: 20, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: "back.out(1.6)" }, EN + 0.35);
    tl.fromTo("#endline", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, EN + 0.6);
    tl.to(["#endmark", "#endline"], { opacity: 0, duration: 0.3, ease: "power2.in" }, DUR - 0.4);
    tl.to("#endveil", { opacity: 0, duration: 0.3, ease: "power2.in" }, DUR - 0.35);

    window.__timelines["short"] = tl;
  </script>
</template>
"""

if __name__ == "__main__":
    build()
