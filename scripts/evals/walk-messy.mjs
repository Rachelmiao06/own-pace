// Messy, realistic journeys through My Week (2026-12-05). Twelve personas who double-click, change their mind, press
// Esc halfway, open two things at once, reload, resize and use two tabs. See docs/evals/2026-12-05-messy/PLAN.md.
//
// Needs headless, muted Chrome from start.sh with dist/ loaded. Use your own port (never 9371 or 9381):
//   CDP_PORT=9491 bash scripts/evals/start.sh <workdir> 1440 900 &
//   CDP_PORT=9491 EXT_DIR=<workdir>/ext node scripts/evals/walk-messy.mjs [outDir] [M01 M05 ...]
// Each step records action, expected, observed, ok, a screenshot, console errors since the last step, and the UI
// state (open menu, open dialogs, focus, scroll, sideways overflow). Every journey ends with a "left clean" check.
// The live feed on unrush-play.vercel.app is used by M05, M06 and M08; every feed they make is deleted at the end
// (keys stay inside the page and are never printed or written).
import { writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/evals/2026-12-05-messy/traces";
const only = new Set(process.argv.slice(3));
await mkdir(`${OUT}/shots`, { recursive: true });

const today = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };
/** Monday-based weekday of today: 0 = Monday … 6 = Sunday. Some journeys need a day later in this same week. */
const dow = (today.getDay() + 6) % 7;
const laterThisWeek = Math.min(6 - dow, 2);

const src = (id, title, secs, channel = "Teacher") => ({ videoId: id, title, channel, durationSeconds: secs, thumbnailUrl: "", cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const V = {
  warm: src("aaaaaaaaaa1", "Morning Warm-up for Stiff Hips", 480),
  flow: src("bbbbbbbbbb2", "Hip Mobility Flow", 1560),
  cool: src("cccccccccc3", "Gentle Cool-down Stretch", 480),
  core: src("dddddddddd4", "Core in 15", 900),
  zh: src("eeeeeeeeee5", "二十四式太极拳 完整教学 慢动作 适合初学者 跟练版 Tai Chi 24 Forms Full Tutorial Slow Motion for Beginners", 1800),
  long: src("ffffffffff6", "Yoga for Complete Beginners — 20 Minute Home Yoga Workout with Adriene, Full Body Stretch and Breath", 1380),
  raw: src("gggggggggg7", "Uncut HIIT 30", 1800),
};
const all = Object.values(V);
const weekWith = (sessions, occurrences, unscheduled = []) => {
  const sources = {};
  for (const s of Object.values(sessions)) for (const id of s.sourceIds) sources[id] = all.find((v) => v.videoId === id);
  for (const id of unscheduled) sources[id] = all.find((v) => v.videoId === id);
  return { format: 1, sources, unscheduled, playlists: {}, goals: {}, sessions, occurrences };
};
const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });
const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
const mv = (name, start) => ({ name, start, end: start + 30 });
/** Every video but the uncut one has moves, so phone links can be made. */
const cuts = Object.fromEntries(all.filter((v) => v !== V.raw).map((v) => [`ownPace.cut.${v.videoId}`, cut([mv("Neck rolls", 10), mv("Cat cow", 40)])]));

let extId = "";
async function findExt() {
  for (const s of (await targets()).filter((t) => t.type === "service_worker")) {
    const x = s.url.split("/")[2];
    const r = await newTab(`chrome-extension://${x}/week.html`);
    await sleep(700);
    const p = await attach((t) => t.id === r.id);
    const ok = await p.ev(`!!document.getElementById("my-week")`).catch(() => false);
    p.close(); await closeTab(r.id);
    if (ok) return x;
  }
  // The service worker sleeps after 30 s idle and drops off the list: an unpacked extension's id is the SHA-256 of
  // its folder's path, first 32 hex digits written a–p. EXT_DIR is start.sh's <workdir>/ext.
  if (process.env.EXT_DIR) {
    const { createHash } = await import("node:crypto");
    const { realpathSync } = await import("node:fs");
    return [...createHash("sha256").update(realpathSync(process.env.EXT_DIR)).digest("hex").slice(0, 32)].map((h) => String.fromCharCode(97 + parseInt(h, 16))).join("");
  }
  throw new Error("extension not found (its service worker is asleep: set EXT_DIR=<workdir>/ext)");
}

/** The page's state that a person would notice is "stuck": open menu, open dialogs, focus, scroll, sideways overflow. */
const UI = `(() => {
  const m = document.getElementById("mw-menu");
  const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
  const a = document.activeElement;
  const name = (e) => !e || e === document.body ? "body" : (e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\\s+/).join(".") : "") + (e.textContent?.trim() ? ' "' + e.textContent.trim().replace(/\\s+/g, " ").slice(0, 30) + '"' : ""));
  const mb = vis(m) ? m.getBoundingClientRect() : null;
  return {
    menu: vis(m) ? (m.classList.contains("is-panel") ? "panel" : m.classList.contains("is-list") ? "list" : "days") : "",
    menuBox: mb ? { t: Math.round(mb.top), b: Math.round(mb.bottom), l: Math.round(mb.left), r: Math.round(mb.right) } : null,
    dialogs: [...document.querySelectorAll("dialog[open]")].map((d) => d.className),
    details: !document.getElementById("mw-editor").hidden,
    focus: name(a),
    focusInDom: !!a && document.contains(a),
    scroll: [Math.round(scrollX), Math.round(scrollY)],
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    toast: vis(document.getElementById("mw-toast")) ? document.getElementById("mw-toast-text").textContent : "",
    vw: innerWidth, vh: innerHeight,
  };
})()`;

/** Opens a tab on My Week. seed=false keeps what storage holds (a second tab of the same browser). */
async function open(week, { width = 1440, height = 900, touch = false, extra = {}, seed = true } = {}) {
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  const errors = [];
  p.on((m) => {
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split("\n")[0]);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200));
    // Failed requests come from the Network domain: the made-up video ids have no YouTube thumbnails (404s that Chrome's
    // log pins on week.js after a reload), so i.ytimg.com is left out; anything else that fails (the feed) counts.
    if (m.method === "Network.responseReceived" && m.params.response.status >= 400 && !/i\.ytimg\.com|favicon/.test(m.params.response.url)) errors.push(`http ${m.params.response.status}: ${m.params.response.url.replace(/key=[^&]+/, "key=…").slice(0, 120)}`);
    if (m.method === "Network.loadingFailed" && !m.params.canceled && m.params.type !== "Image") errors.push(`request failed: ${m.params.errorText}`);
  });
  await p.send("Network.enable");
  await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  if (touch) {
    await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await p.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }] });
  }
  await p.send("Page.enable");
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
  await sleep(900);
  if (seed) {
    await p.ev(`localStorage.clear(); chrome.storage.local.clear().then(() => chrome.storage.local.set({"unrush.week": ${JSON.stringify(week)}, ...${JSON.stringify({ ...cuts, ...extra })}}))`);
    await p.send("Page.reload");
    await sleep(1300);
  }
  const stub = async () => p.ev(`(() => {
    window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); };
    window.__files = []; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__files.push({ name: this.download, href: this.href }); };
    // Feed calls: count the distinct keys sent, keep them in the page only, for the clean-up at the end.
    window.__keys = window.__keys || [];
    if (!window.__fetchWrapped) { const f = window.fetch.bind(window); window.fetch = (u, o) => { try { if (String(u).includes("/api/feed") && o?.method === "POST") { const k = JSON.parse(o.body).key; if (!window.__keys.includes(k)) window.__keys.push(k); } } catch {} return f(u, o); }; window.__fetchWrapped = true; }
    return true; })()`);
  await stub();
  const rect = (sel) => p.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:"nearest", inline:"nearest"}); const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, r: b.right, t: b.y, b: b.bottom } : null; })()`);
  const tapAt = async (x, y) => {
    if (touch) {
      await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await sleep(60);
      await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else await p.click(x, y);
  };
  const tap = async (sel, wait = 450) => { const b = await rect(sel); if (!b) return false; await tapAt(b.x, b.y); await sleep(wait); return true; };
  /** n quick clicks on the same spot, as a real double or triple click (clickCount 1, 2, 3; ~70 ms apart). */
  const multi = async (sel, n, gap = 70) => {
    const b = await rect(sel);
    if (!b) return false;
    await p.move(b.x, b.y); await sleep(60);
    for (let i = 1; i <= n; i++) {
      if (touch) { await tapAt(b.x, b.y); } else {
        await p.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: i });
        await p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: i });
      }
      await sleep(gap);
    }
    await sleep(500);
    return true;
  };
  const text = (sel) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length).map(e => e.textContent.trim().replace(/\\s+/g, " "))`);
  const stored = () => p.ev(`chrome.storage.local.get("unrush.week").then(s => s["unrush.week"])`);
  const feedOn = () => p.ev(`chrome.storage.local.get("fitq.feed").then(s => !!s["fitq.feed"]?.on)`);
  const ui = () => p.ev(UI);
  const esc = () => p.key("Escape", "Escape", 27);
  const tab = (shift = false) => p.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 }).then(() => p.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 }));
  const enter = () => p.key("Enter", "Enter", 13, "\r");
  const typeKeys = async (s) => { for (const ch of s) { const d = /\d/.test(ch); await p.key(ch, d ? `Digit${ch}` : `Key${ch.toUpperCase()}`, d ? 48 + Number(ch) : ch.toUpperCase().charCodeAt(0), ch); await sleep(60); } };
  const clickIn = (sel, label) => p.ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.includes(${JSON.stringify(label)}) && x.getClientRects().length); if (!b) return "missing"; if (b.disabled) return "disabled"; b.click(); return "clicked"; })()`);
  const urls = () => p.ev("window.__urls");
  /** Deletes every feed this tab sent, and turns sync off in storage. */
  const cleanFeeds = () => p.ev(`Promise.all((window.__keys || []).map((k) => fetch("https://unrush-play.vercel.app/api/feed", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: k }) }).then((r) => r.status))).then((s) => s.join(","))`);
  const resize = async (w, h) => { await p.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(500); };
  return { p, r, errors, rect, tap, tapAt, multi, text, stored, feedOn, ui, esc, tab, enter, typeKeys, clickIn, urls, cleanFeeds, resize, stub, touch };
}

const results = [];
async function journey(id, persona, dims, story, fn) {
  if (only.size && !only.has(id)) return;
  const steps = [];
  const ctxs = [];
  let seen = new Map();
  const step = async (action, expected, check, { tags = [] } = {}) => {
    let observed = "", ok = false, ui = null;
    try { const v = await check(); observed = v.observed; ok = v.ok; } catch (e) { observed = "error: " + e.message.slice(0, 300); }
    const n = steps.length + 1;
    const c = ctxs[ctxs.length - 1];
    const shot = `${OUT}/shots/${id}-${String(n).padStart(2, "0")}.jpg`;
    const errors = [];
    for (const x of ctxs) { const from = seen.get(x) ?? 0; errors.push(...x.errors.slice(from)); seen.set(x, x.errors.length); }
    if (c) { ui = await c.ui().catch(() => null); await c.p.shot(shot, null, 900).catch(() => undefined); }
    // Feed addresses are capability links: keep them out of the traces (they are deleted at the end anyway).
    const hide = (x) => (typeof x === "string" ? x.replace(/feed\/[0-9a-f]{32}/g, "feed/<id>").replace(/cid=[^ &"|;]+/g, "cid=<feed>") : x);
    observed = hide(observed);
    if (ui) ui.toast = hide(ui.toast);
    steps.push({ n, action, expected, observed, ok, tags, ui, errors: errors.map(hide), shot: shot.split("/").slice(-2).join("/") });
    console.log(`  ${id}.${n} ${ok ? "ok  " : "FAIL"} ${action.slice(0, 70)}${ok ? "" : " → " + observed.slice(0, 160)}`);
    return ok;
  };
  const use = (c) => (ctxs.push(c), c);
  try {
    await fn(use, step);
    const c = ctxs[ctxs.length - 1];
    if (c) {
      await step("Leave the page as the journey ends", "no menu or dialog left open, focus on something on the page, no sideways scroll, no console errors in the journey", async () => {
        const u = await c.ui();
        const errs = ctxs.flatMap((x) => x.errors);
        const bad = [u.menu && `menu ${u.menu} open`, u.dialogs.length && `dialog ${u.dialogs.join("+")} open`, !u.focusInDom && "focus on a removed element", u.overflowX && "sideways overflow", errs.length && `${errs.length} console error(s): ${errs[0]}`].filter(Boolean);
        return { observed: bad.length ? bad.join("; ") : `clean (focus ${u.focus})`, ok: bad.length === 0 };
      }, { tags: ["end-state"] });
    }
  } catch (e) {
    steps.push({ n: steps.length + 1, action: "journey crashed", expected: "", observed: e.message, ok: false, tags: ["crash"] });
    console.log(`  ${id} CRASH ${e.message}`);
  }
  for (const c of ctxs) { c.p.close(); await closeTab(c.r.id); }
  const fails = steps.filter((s) => !s.ok);
  results.push({ id, persona, dims, story, steps: steps.length, fails: fails.map((s) => `${s.n}. ${s.action}: ${s.observed}`) });
  await writeFile(`${OUT}/${id}.json`, JSON.stringify({ id, persona, dims, story, steps }, null, 1));
  console.log(id, fails.length ? `${fails.length} of ${steps.length} steps failed` : `ok (${steps.length} steps)`);
}

extId = await findExt();
const trio = S("s3", "Mobility flow", ["aaaaaaaaaa1", "bbbbbbbbbb2", "cccccccccc3"]);
const core = S("s1", "New workout 1", ["dddddddddd4"]);
const isOpen = (c) => c.p.ev(`!document.getElementById("mw-editor").hidden`);

// M01 Maya: first-timer on a wide laptop, wants to practise on her phone right now. Triple-clicks out of habit.
await journey("M01", "Maya, first-timer, practise now on the phone", { device: "laptop 1440", input: "mouse, triple-clicks", experience: "first-timer", data: "3-video workout today", intent: "practise now on the phone", mess: "triple clicks, closes by clicking outside, Esc" },
  "Maya found FitQ yesterday. She has a 3-video workout today and wants it on her phone in the living room. She clicks everything three times because the laptop is slow.", async (use, step) => {
    const c = use(await open(weekWith({ s3: trio }, [{ id: "o1", sessionId: "s3", date: day(0), startTime: "18:00" }])));
    await step("Triple-click the card", "details open once, nothing else opens", async () => {
      await c.multi(`[data-id="o1"] .wk-card-open`, 3);
      const u = await c.ui();
      return { observed: `details ${u.details}; menu "${u.menu}"; dialogs ${u.dialogs.length}`, ok: u.details && !u.menu && u.dialogs.length === 0 };
    });
    await step("Double-click Open on phone", "one Open on phone panel with a QR code", async () => {
      await c.multi(".mw-detail-phone", 2);
      const n = await c.p.ev(`document.querySelectorAll("dialog[open]").length`);
      const qr = await c.p.ev(`document.querySelectorAll("dialog[open] .mw-phone-qr svg").length`);
      return { observed: `${n} open dialog(s), ${qr} QR`, ok: n === 1 && qr === 1 };
    });
    await step("Click outside the panel (on the dimmed page)", "the panel closes; focus goes back to Open on phone", async () => {
      await c.tapAt(30, 30);
      await sleep(400);
      const u = await c.ui();
      return { observed: `dialogs ${u.dialogs.length}; focus ${u.focus}`, ok: u.dialogs.length === 0 && /mw-detail-phone/.test(u.focus) };
    }, { tags: ["focus"] });
    await step("Open on phone again, then press Esc", "closes; focus back on Open on phone", async () => {
      await c.tap(".mw-detail-phone");
      await c.esc(); await sleep(300);
      const u = await c.ui();
      return { observed: `dialogs ${u.dialogs.length}; focus ${u.focus}`, ok: u.dialogs.length === 0 && /mw-detail-phone/.test(u.focus) };
    }, { tags: ["focus"] });
    await step("Triple-click Start on YouTube", "YouTube opens once (one tab), not three", async () => {
      await c.p.ev("window.__urls = []");
      await c.multi(".mw-detail-start", 3);
      await sleep(600);
      const u = await c.urls();
      return { observed: `${u.length} tab(s) opened: ${u.map((x) => x.slice(0, 50)).join(" | ")}`, ok: u.length === 1 };
    }, { tags: ["double-action"] });
  });

// M02 Leo: power user, keyboard only, 900 px window, plans the week. Opens two panels and backs out halfway.
await journey("M02", "Leo, keyboard-only power user in a 900 px window", { device: "laptop 900", input: "keyboard only", experience: "power user", data: "2 workouts this week", intent: "plan the week", mess: "two panels at once, Esc halfway, Back then redo" },
  "Leo never touches the trackpad. He opens the ⋯ menu while the calendar panel is open, presses Esc halfway through changing a time, and expects focus to land where he left it.", async (use, step) => {
    const c = use(await open(weekWith({ s3: trio, s1: core }, [{ id: "o1", sessionId: "s3", date: day(laterThisWeek), startTime: "07:30" }, { id: "o2", sessionId: "s1", date: day(laterThisWeek) }]), { width: 900, height: 760 }));
    await step("Focus Add to calendar and press Enter", "the panel opens with focus on its first choice", async () => {
      await c.p.ev(`document.getElementById("mw-week-ics").focus()`);
      await c.enter(); await sleep(400);
      const u = await c.ui();
      return { observed: `menu ${u.menu}; focus ${u.focus}`, ok: u.menu === "panel" && /mw-feed-option/.test(u.focus) };
    });
    await step("Shift+Tab out of the panel onto a card's ⋯ and press Enter (second popup while the first is open)", "only the ⋯ menu shows; the calendar panel closed", async () => {
      await c.p.ev(`document.querySelector('[data-id="o1"] .wk-more').focus()`);
      await c.enter(); await sleep(400);
      const u = await c.ui();
      const items = await c.text("#mw-menu .mw-menu-item");
      const feedLeft = await c.p.ev(`document.querySelectorAll("#mw-menu .mw-feed-option").length`);
      return { observed: `menu ${u.menu}; items ${items.join(" | ")}; leftover calendar options ${feedLeft}`, ok: u.menu === "list" && items.length >= 3 && feedLeft === 0 };
    }, { tags: ["overlap"] });
    await step("Esc", "⋯ menu closes; focus back on ⋯", async () => {
      await c.esc(); await sleep(300);
      const u = await c.ui();
      return { observed: `menu "${u.menu}"; focus ${u.focus}`, ok: !u.menu && /wk-more/.test(u.focus) };
    }, { tags: ["focus"] });
    await step("Enter on the card, Tab to Change date or time, Enter, pick another time with ↓, then Esc halfway", "dialog closes; nothing saved (still 7:30 AM); focus back on Change date or time", async () => {
      await c.p.ev(`document.querySelector('[data-id="o1"] .wk-card-open').focus()`);
      await c.enter(); await sleep(500);
      let n = 0, f = "";
      for (; n < 15; n++) { await c.tab(); f = await c.p.ev(`document.activeElement.className`); if (/mw-sched-change/.test(f)) break; }
      await c.enter(); await sleep(400);
      await c.p.key("ArrowDown", "ArrowDown", 40); await sleep(150);
      await c.esc(); await sleep(400);
      const u = await c.ui();
      const st = (await c.stored()).occurrences.find((o) => o.id === "o1").startTime;
      return { observed: `${n + 1} Tabs to reach it; dialogs ${u.dialogs.length}; saved ${st}; focus ${u.focus}`, ok: u.dialogs.length === 0 && st === "07:30" && /mw-sched-change/.test(u.focus) };
    }, { tags: ["focus"] });
    await step("Press Esc to leave the details (keyboard)", "the details close and the week (with Add to calendar) is back", async () => {
      await c.esc(); await sleep(300);
      const u = await c.ui();
      const bar = await c.p.ev(`document.getElementById("mw-week-ics").getClientRects().length > 0`);
      if (u.details) { await c.p.ev(`document.querySelector("#mw-editor .mw-close").click()`); await sleep(300); }
      return { observed: `details still open ${u.details}; Add to calendar visible ${bar}`, ok: !u.details && bar };
    }, { tags: ["focus"] });
    await step("Add to calendar → This week only → ‹ Back → This week only again (keyboard)", "the same week list both times; Back leaves focus inside the panel", async () => {
      await c.p.ev(`document.getElementById("mw-week-ics").focus()`);
      await c.enter(); await sleep(300);
      await c.enter(); await sleep(300); // first option: This week only
      const first = (await c.text(".mw-feed-list li")).join(" / ");
      await c.p.ev(`document.querySelector(".mw-feed-back").focus()`);
      await c.enter(); await sleep(300);
      const f = (await c.ui()).focus;
      await c.p.ev(`document.querySelector(".mw-feed-option").focus()`);
      await c.enter(); await sleep(300);
      const second = (await c.text(".mw-feed-list li")).join(" / ");
      return { observed: `first "${first}"; focus after Back ${f}; second "${second}"`, ok: first && first === second && /mw-feed-option/.test(f) };
    }, { tags: ["focus"] });
    await step("Esc", "panel closes; focus back on Add to calendar", async () => {
      await c.esc(); await sleep(300);
      const u = await c.ui();
      return { observed: `menu "${u.menu}"; focus ${u.focus}`, ok: !u.menu && /mw-week-ics/.test(u.focus) };
    }, { tags: ["focus"] });
  });

// M03 Grace: touch laptop, changes her mind about the time three times, then moves and deletes it, then Undo twice.
await journey("M03", "Grace, touch laptop, keeps changing her mind", { device: "touch 1280", input: "touch, no hover", experience: "returning", data: "1-video workout tomorrow, all day", intent: "change her mind", mess: "change time twice in a row, cancel then redo, schedule then delete, double Undo" },
  "Grace taps with her finger. She sets 8:00, cancels, sets 9:00, then 6:00 PM, moves it to another day, removes it by accident and taps Undo twice to be sure.", async (use, step) => {
    const c = use(await open(weekWith({ s1: core }, [{ id: "o1", sessionId: "s1", date: day(1) }]), { width: 1280, height: 800, touch: true }));
    const setTime = (v) => c.p.ev(`(() => { const s = document.querySelector(".mw-sched-dialog select"); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change")); return s.value; })()`);
    await step("Tap the card, Change date or time, pick 8:00 AM, then tap × instead of Save", "the dialog closes; nothing saved: still All day", async () => {
      await c.tap(`[data-id="o1"] .wk-card-open`);
      await c.tap(".mw-sched-change");
      await setTime("08:00");
      await c.tap(".mw-sched-dialog .mw-close");
      const left = (await c.ui()).dialogs.length;
      const hit = await c.p.ev(`(() => { const b = document.querySelector(".mw-sched-dialog .mw-close")?.getBoundingClientRect(); if (!b) return "gone"; return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.className; })()`);
      if (left) await c.p.ev(`document.querySelector("dialog[open]")?.close()`);
      const st = (await c.stored()).occurrences[0].startTime;
      const card = (await c.text(`[data-id="o1"] .wk-card-meta`)).join("");
      return { observed: `dialog still open after × ${left === 1} (the ×'s centre hits "${hit}"); saved ${st ?? "none"}; card "${card}"`, ok: left === 0 && !st && /All day/.test(card) };
    });
    await step("Change date or time → 9:00 AM → Save, then at once Change date or time → 6:00 PM → Save", "the last one wins everywhere: 6:00 PM in storage, the card and the details", async () => {
      await c.tap(".mw-sched-change"); await setTime("09:00"); await c.tap(".mw-schedule-save", 100);
      await c.tap(".mw-sched-change", 150); await setTime("18:00"); await c.tap(".mw-schedule-save");
      await sleep(500);
      const st = (await c.stored()).occurrences[0].startTime;
      const card = (await c.text(`[data-id="o1"] .wk-card-meta`)).join("");
      const row = (await c.text(".mw-sched-when")).join("");
      return { observed: `saved ${st}; card "${card}"; details "${row}"`, ok: st === "18:00" && /6:00\s?PM/.test(card) && /6:00\s?PM/.test(row) };
    }, { tags: ["async-state"] });
    await step("Double-tap Save in a fresh Change date or time (moving it to the day after)", "moved once, one workout, one toast or chip", async () => {
      await c.tap(".mw-sched-change");
      await c.p.ev(`(() => { const d = document.querySelector(".mw-sched-dialog input[type=date]"); d.value = ${JSON.stringify(day(2))}; })()`);
      await c.multi(".mw-schedule-save", 2);
      const w = await c.stored();
      return { observed: `${w.occurrences.length} occurrence(s) on ${w.occurrences.map((o) => o.date).join(",")}`, ok: w.occurrences.length === 1 && w.occurrences[0].date === day(2) };
    }, { tags: ["double-action"] });
    await step("Look for a way to take it off this day by touch (the details, then the card)", "a Remove or ⋯ reachable by tap", async () => {
      const inDetails = await c.p.ev(`[...document.querySelectorAll("#mw-editor button")].map((b) => b.textContent.trim()).filter((x) => /Remove|Take off|⋯/.test(x)).join(" | ")`);
      await c.tap("#mw-editor .mw-close");
      const more = await c.p.ev(`(() => { const m = document.querySelector('[data-id="o1"] .wk-more'); return m ? m.getClientRects().length > 0 && getComputedStyle(m).display !== "none" : false; })()`);
      return { observed: `in details: "${inDetails}"; card ⋯ tappable ${more}`, ok: !!inDetails || more };
    }, { tags: ["touch"] });
    await step("(Mouse fallback) ⋯ → Remove from calendar, then double-click Undo", "the workout is back once (not twice)", async () => {
      await c.p.ev(`document.querySelector('[data-id="o1"] .wk-more').click()`); await sleep(300);
      await c.clickIn("#mw-menu .mw-menu-item", "Remove");
      await sleep(500);
      const gone = (await c.stored()).occurrences.length;
      const b = await c.p.ev(`(() => { const r = document.querySelector("#mw-toast button").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (let i = 1; i <= 2; i++) { await c.p.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", buttons: 1, clickCount: i }); await c.p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: i }); await sleep(70); }
      await sleep(600);
      const w = await c.stored();
      return { observed: `after remove ${gone}; after Undo ×2: ${w.occurrences.length} (${w.occurrences.map((o) => o.id + "@" + o.date).join(",")})`, ok: gone === 0 && w.occurrences.length === 1 };
    }, { tags: ["double-action"] });
  });

// M04 Kenji: zoom 150% (a 960 × 600 CSS window), Chinese and very long titles, 11 workouts in one week.
await journey("M04", "Kenji, zoom 150%, Chinese titles, a crowded week", { device: "laptop at 150% zoom (960 × 600 CSS px)", input: "mouse", experience: "returning", data: "11 workouts this week, long Chinese and English titles", intent: "plan the week", mess: "crowded data, small viewport" },
  "Kenji reads at 150% zoom. His week has Tai Chi every morning and yoga most evenings, with long bilingual titles.", async (use, step) => {
    const zh = S("z", "New workout 1", ["eeeeeeeeee5"]);
    const yo = S("y", "New workout 2", ["ffffffffff6"]);
    const occ = [];
    for (let n = 0; n < 7; n++) { const d = n - dow; occ.push({ id: `z${n}`, sessionId: "z", date: day(d), startTime: "07:00" }); if (n % 2 === 0) occ.push({ id: `y${n}`, sessionId: "y", date: day(d), startTime: "19:30" }); }
    const c = use(await open(weekWith({ z: zh, y: yo }, occ), { width: 960, height: 600 }));
    await step("Look at the week", "no sideways page scroll; every card's title stays inside its card", async () => {
      const r = await c.p.ev(`(() => { const out = []; for (const card of document.querySelectorAll(".wk-card")) { const n = card.querySelector(".wk-card-name"); if (!n) continue; const a = card.getBoundingClientRect(), b = n.getBoundingClientRect(); if (b.right > a.right + 1 || b.bottom > a.bottom + 1) out.push(card.dataset.id); } return { spill: out, cards: document.querySelectorAll(".wk-card").length, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      return { observed: `${r.cards} cards; spill ${r.spill.join(",") || "none"}; page wider than window by ${r.overflow}px`, ok: r.spill.length === 0 && r.overflow <= 1 };
    }, { tags: ["layout"] });
    await step("Add to calendar → This week only", "the whole list and the Download button can be reached inside the 600 px window", async () => {
      await c.tap("#mw-week-ics");
      await c.clickIn(".mw-feed-option", "This week only");
      await sleep(400);
      const r = await c.p.ev(`(() => { const m = document.getElementById("mw-menu"); const b = m.getBoundingClientRect(); const d = m.querySelector(".mw-feed-direct")?.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), dl: d ? Math.round(d.bottom) : null, scrolls: m.scrollHeight > m.clientHeight + 1, rows: m.querySelectorAll(".mw-feed-list li").length, vh: innerHeight }; })()`);
      return { observed: JSON.stringify(r), ok: r.rows > 0 && r.dl !== null && (r.dl <= r.vh || r.scrolls) };
    }, { tags: ["layout"] });
    await step("Scroll the page down with the panel open", "the panel stays with its button (or closes), not floating over other things", async () => {
      await c.p.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 480, y: 450, deltaX: 0, deltaY: 300 });
      await sleep(400);
      const r = await c.p.ev(`(() => { const m = document.getElementById("mw-menu"); const a = document.getElementById("mw-week-ics").getBoundingClientRect(); if (m.hidden) return { closed: true }; const b = m.getBoundingClientRect(); return { gap: Math.round(b.top - a.bottom), scrollY: Math.round(scrollY) }; })()`);
      return { observed: JSON.stringify(r), ok: r.closed || (r.gap >= 0 && r.gap < 12) };
    }, { tags: ["layout"] });
    await step("Esc, then open the Tai Chi card's details", "the long title wraps inside the details; Start and Open on phone visible without sideways scroll", async () => {
      await c.esc();
      await c.tap(`[data-id="z${dow}"] .wk-card-open`);
      const r = await c.p.ev(`(() => { const e = document.getElementById("mw-editor"); const t = e.querySelector(".mw-detail-title").getBoundingClientRect(); const b = e.getBoundingClientRect(); const s = e.querySelector(".mw-detail-start").getBoundingClientRect(); return { titleInside: t.right <= b.right + 1, startW: Math.round(s.width), overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      return { observed: JSON.stringify(r), ok: r.titleInside && r.startW > 0 && r.overflow <= 1 };
    }, { tags: ["layout"] });
  });

// M05 Priya: keeps her calendar in sync; switches app mid-setup, double-clicks Open, turns sync off and on again.
await journey("M05", "Priya, sets up calendar sync the messy way", { device: "laptop 1440", input: "mouse", experience: "returning", data: "2 coming workouts", intent: "keep a calendar in sync", mess: "switch app mid-setup, double-click Open, Done then off and on again" },
  "Priya first picks Apple Calendar, remembers she uses Google, goes back, double-clicks Open Google Calendar because nothing seemed to happen, then later turns sync off and on again with Outlook.", async (use, step) => {
    const c = use(await open(weekWith({ s3: trio }, [{ id: "f1", sessionId: "s3", date: day(1), startTime: "07:30" }, { id: "f2", sessionId: "s3", date: day(3) }])));
    await c.p.ev("window.confirm = (m) => { window.__confirm = m; return true; }");
    await step("Add to calendar → Keep my calendar in sync → Apple Calendar", "Apple's screen: Open Apple Calendar", async () => {
      await c.tap("#mw-week-ics");
      await c.clickIn(".mw-feed-option", "Keep my calendar in sync"); await sleep(250);
      await c.clickIn(".mw-feed-app-row", "Apple"); await sleep(250);
      const t = (await c.text("#mw-menu .mw-feed-title, #mw-menu .mw-feed-direct")).join(" | ");
      return { observed: t, ok: /Apple/.test(t) };
    });
    await step("‹ Back, pick Google Calendar (switch app mid-setup)", "Google's screen; nothing turned on yet", async () => {
      await c.clickIn(".mw-feed-back", "‹"); await sleep(250);
      await c.clickIn(".mw-feed-app-row", "Google"); await sleep(250);
      const t = (await c.text("#mw-menu .mw-feed-direct")).join("");
      return { observed: `${t}; sync on ${await c.feedOn()}`, ok: /Google/.test(t) && !(await c.feedOn()) };
    });
    await step("Double-click Open Google Calendar (the network is slow)", "one calendar made and one Google tab opened; the check screen follows", async () => {
      await c.multi(".mw-feed-direct", 2, 90);
      for (let i = 0; i < 12 && !(await c.text(".mw-feed-check")).length; i++) await sleep(500);
      await sleep(1500);
      const u = await c.urls();
      const keys = await c.p.ev("window.__keys.length");
      const t = (await c.text(".mw-feed-title")).join("");
      return { observed: `${u.length} tab(s) opened; ${keys} distinct feed key(s) sent; screen "${t}"`, ok: u.length === 1 && keys === 1 && /Check/.test(t) };
    }, { tags: ["double-action", "feed"] });
    await step("Done, reopen, Manage calendar sync → Turn off calendar sync", "asks first; sync off; the week bar button loses its on look", async () => {
      await c.clickIn(".mw-feed-done", "Done"); await sleep(250);
      await c.tap("#mw-week-ics");
      await c.clickIn(".mw-feed-manage", "Manage"); await sleep(250);
      await c.clickIn(".mw-feed-stop", "Turn off"); await sleep(1500);
      const on = await c.feedOn();
      const look = await c.p.ev(`document.getElementById("mw-week-ics").classList.contains("is-on")`);
      return { observed: `asked ${!!(await c.p.ev("window.__confirm"))}; sync on ${on}; button on-look ${look}`, ok: !on && !look };
    }, { tags: ["feed"] });
    await step("Change her mind: Add to calendar → Keep my calendar in sync again", "starts from Connect calendar (not a leftover screen), Google remembered as the last app", async () => {
      await c.tap("#mw-week-ics");
      await c.clickIn(".mw-feed-option", "Keep my calendar in sync"); await sleep(250);
      const t = (await c.text(".mw-feed-title")).join("");
      const cur = (await c.text(".mw-feed-app-row.is-on")).join("");
      return { observed: `"${t}"; marked "${cur}"`, ok: t === "Connect calendar" };
    });
    await step("Pick Outlook → Open Outlook (once)", "sync on again with a NEW calendar address; the old one stays deleted", async () => {
      await c.p.ev("window.__urls = []");
      await c.clickIn(".mw-feed-app-row", "Outlook"); await sleep(250);
      await c.clickIn(".mw-feed-direct", "Open Outlook");
      for (let i = 0; i < 12 && !(await c.text(".mw-feed-check")).length; i++) await sleep(500);
      const u = (await c.urls())[0] ?? "";
      const keys = await c.p.ev("window.__keys.length");
      return { observed: `opened ${u.slice(0, 60)}; ${keys} distinct key(s) over the journey; sync on ${await c.feedOn()}`, ok: /outlook\.live\.com/.test(u) && keys === 2 && (await c.feedOn()) };
    }, { tags: ["feed"] });
    await step("Clean up: Turn off calendar sync and delete every feed this journey made", "all feeds deleted (HTTP 200/204/404)", async () => {
      await c.esc();
      await c.tap("#mw-week-ics");
      await c.clickIn(".mw-feed-manage", "Manage"); await sleep(250);
      await c.clickIn(".mw-feed-stop", "Turn off"); await sleep(1500);
      const s = await c.cleanFeeds();
      return { observed: `delete statuses ${s}; sync on ${await c.feedOn()}`, ok: !(await c.feedOn()) && s.split(",").every((x) => /^(200|204|404)$/.test(x)) };
    }, { tags: ["cleanup"] });
  });

// M06 Sam: two tabs of My Week. Changes a time in one, turns sync on in one, looks at the other.
await journey("M06", "Sam, two My Week tabs open", { device: "laptop 1440", input: "mouse", experience: "returning", data: "1 workout tomorrow", intent: "keep a calendar in sync", mess: "two tabs of My Week at once" },
  "Sam opened My Week from the card yesterday and again from the toolbar today, so two tabs are open. He changes things in whichever tab is in front.", async (use, step) => {
    const a = use(await open(weekWith({ s1: core }, [{ id: "o1", sessionId: "s1", date: day(1), startTime: "07:00" }])));
    const b = use(await open(null, { seed: false }));
    await a.p.ev("window.confirm = () => true");
    await b.p.ev("window.confirm = () => true");
    await step("Tab A: ⋯ → set the start time to 18:15; then look at tab B", "tab B shows 6:15 PM without a reload", async () => {
      await a.tap(`[data-id="o1"] .wk-more`);
      await a.p.ev(`(() => { const i = document.querySelector("#mw-menu .mw-time"); i.value = "18:15"; i.dispatchEvent(new Event("change")); })()`);
      await sleep(1200);
      const card = (await b.text(`[data-id="o1"] .wk-card-meta`)).join("");
      return { observed: `tab B card "${card}"`, ok: /6:15\s?PM/.test(card) };
    });
    await step("Tab B: open the details; tab A: remove the workout; look at tab B", "tab B's details close or say it's gone; no stale Change date or time", async () => {
      await b.tap(`[data-id="o1"] .wk-card-open`);
      await a.esc();
      await a.tap(`[data-id="o1"] .wk-more`);
      await a.clickIn("#mw-menu .mw-menu-item", "Remove"); await sleep(1200);
      const rows = await b.text(".mw-sched-row");
      const card = await b.p.ev(`!!document.querySelector('[data-id="o1"]')`);
      return { observed: `tab B rows "${rows.join(" / ")}"; card still shown ${card}`, ok: rows.length === 0 && !card };
    }, { tags: ["async-state"] });
    await step("Tab A: Undo; tab A: turn calendar sync on (Google)", "sync on", async () => {
      await a.clickIn("#mw-toast button", "Undo"); await sleep(600);
      await a.tap("#mw-week-ics");
      await a.clickIn(".mw-feed-option", "Keep my calendar in sync"); await sleep(250);
      await a.clickIn(".mw-feed-app-row", "Google"); await sleep(250);
      await a.clickIn(".mw-feed-direct", "Open Google");
      for (let i = 0; i < 12 && !(await a.text(".mw-feed-check")).length; i++) await sleep(500);
      return { observed: `sync on ${await a.feedOn()}`, ok: await a.feedOn() };
    }, { tags: ["feed"] });
    await step("Tab B (never reloaded): Add to calendar", "tab B knows sync is on: Manage calendar sync, the button has its on look", async () => {
      await b.tap("#mw-week-ics");
      const manage = (await b.text(".mw-feed-manage")).join("");
      const look = await b.p.ev(`document.getElementById("mw-week-ics").classList.contains("is-on")`);
      return { observed: `manage "${manage}"; on-look ${look}`, ok: manage === "Manage calendar sync" && look };
    }, { tags: ["async-state", "feed"] });
    await step("Tab B: Keep my calendar in sync (and, if B offers it, Google → Open Google Calendar)", "B leads to Manage calendar sync, or at least reuses A's calendar: the stored key never changes, so A's subscription keeps updating", async () => {
      await b.p.ev(`chrome.storage.local.get("fitq.feed").then((s) => { window.__k0 = s["fitq.feed"]?.key; return true; })`);
      await b.clickIn(".mw-feed-option", "Keep my calendar in sync"); await sleep(250);
      const view = (await b.text(".mw-feed-title")).join("");
      let r = "not offered";
      if (view === "Connect calendar") { await b.clickIn(".mw-feed-app-row", "Google"); await sleep(250); }
      if (view !== "Manage calendar sync") {
        r = await b.clickIn(".mw-feed-direct", "Open Google");
        for (let i = 0; i < 12 && !(await b.text(".mw-feed-check")).length; i++) await sleep(500);
      }
      const same = await b.p.ev(`chrome.storage.local.get("fitq.feed").then((s) => s["fitq.feed"]?.key === window.__k0)`);
      return { observed: `B showed "${view}"; Open: ${r}; stored key unchanged ${same}`, ok: same };
    }, { tags: ["async-state", "feed"] });
    await step("Clean up both tabs' feeds", "all deleted", async () => {
      await a.esc(); await b.esc();
      const s = [await a.cleanFeeds(), await b.cleanFeeds()].filter(Boolean).join(",");
      await a.p.ev(`chrome.storage.local.remove("fitq.feed")`);
      return { observed: `delete statuses ${s}`, ok: s.split(",").every((x) => /^(200|204|404)$/.test(x)) };
    }, { tags: ["cleanup"] });
  });

// M07 Nora: plans with dialogs open; tries to change week, reloads mid-flow, resizes the window with a panel open.
await journey("M07", "Nora, wanders mid-flow: week arrows, reload, resize", { device: "laptop 1440 → 800", input: "mouse", experience: "returning", data: "workouts this week and next", intent: "plan the week", mess: "navigate weeks with a dialog open, reload mid-flow, resize with a panel open" },
  "Nora opens Change date or time, then remembers she wanted next week and reaches for the › arrow. Later her laptop sleeps and the tab reloads, and she drags the window narrower with the calendar panel open.", async (use, step) => {
    const c = use(await open(weekWith({ s3: trio }, [{ id: "o1", sessionId: "s3", date: day(laterThisWeek), startTime: "07:30" }, { id: "o2", sessionId: "s3", date: day(7) }])));
    await step("Open the card, Change date or time, then click the › next-week arrow behind the dialog", "the dialog stays (the page behind is blocked) or closes cleanly; the week doesn't change under the dialog", async () => {
      await c.tap(`[data-id="o1"] .wk-card-open`);
      await c.tap(".mw-sched-change");
      const before = (await c.text("#mw-range")).join("");
      const b = await c.p.ev(`(() => { const r = document.getElementById("mw-next").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await c.p.click(b.x, b.y); await sleep(400);
      const after = (await c.text("#mw-range")).join("");
      const u = await c.ui();
      return { observed: `range "${before}" → "${after}"; dialogs ${u.dialogs.join("+") || "none"}`, ok: (u.dialogs.length === 1 && before === after) || (u.dialogs.length === 0) };
    }, { tags: ["overlap"] });
    await step("Pick 9:00 AM but reload the tab before Save", "after reload: no dialog, still 7:30 AM, the week shows this week", async () => {
      await c.p.ev(`(() => { const s = document.querySelector(".mw-sched-dialog select"); if (s) { s.value = "09:00"; s.dispatchEvent(new Event("change")); } })()`);
      await c.p.send("Page.reload"); await sleep(1500); await c.stub();
      const u = await c.ui();
      const card = (await c.text(`[data-id="o1"] .wk-card-meta`)).join("");
      return { observed: `dialogs ${u.dialogs.length}; card "${card}"`, ok: u.dialogs.length === 0 && /7:30\s?AM/.test(card) };
    });
    await step("Open Add to calendar, then click › next week", "the panel closes (or follows the new week); never shows last week's list under next week's dates", async () => {
      await c.tap("#mw-week-ics");
      await c.tap("#mw-next");
      const u = await c.ui();
      return { observed: `menu "${u.menu}"; range ${(await c.text("#mw-range")).join("")}`, ok: !u.menu };
    }, { tags: ["overlap"] });
    await step("Back to this week; open Add to calendar; drag the window from 1440 to 800 wide", "the panel stays inside the window and next to its button (or closes)", async () => {
      await c.tap("#mw-this-week", 300);
      await c.tap("#mw-week-ics");
      await c.resize(800, 900);
      const r = await c.p.ev(`(() => { const m = document.getElementById("mw-menu"); if (m.hidden) return { closed: true }; const b = m.getBoundingClientRect(); const a = document.getElementById("mw-week-ics").getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), vw: innerWidth, gapX: Math.round(b.left - a.left), gapY: Math.round(b.top - a.bottom) }; })()`);
      return { observed: JSON.stringify(r), ok: r.closed || (r.l >= 0 && r.r <= r.vw && Math.abs(r.gapY) < 12 && Math.abs(r.gapX) < 200) };
    }, { tags: ["layout"] });
    await step("Esc, open the card's ⋯ at 800 px, then widen back to 1440", "the ⋯ menu stays under its ⋯ (or closes)", async () => {
      await c.esc();
      await c.tap(`[data-id="o1"] .wk-more`);
      await c.resize(1440, 900);
      const r = await c.p.ev(`(() => { const m = document.getElementById("mw-menu"); if (m.hidden) return { closed: true }; const b = m.getBoundingClientRect(); const a = document.querySelector('[data-id="o1"] .wk-more')?.getBoundingClientRect(); if (!a || !a.width) return { anchorGone: true, l: Math.round(b.left), t: Math.round(b.top) }; return { gapY: Math.round(b.top - a.bottom), dx: Math.round(b.right - a.right) }; })()`);
      await c.esc();
      return { observed: JSON.stringify(r), ok: r.closed || (r.gapY !== undefined && Math.abs(r.gapY) < 12 && Math.abs(r.dx) < 40) };
    }, { tags: ["layout"] });
  });

// M08 Omar: the clipboard is blocked (a work laptop). Copies a workout link and a subscription link anyway.
await journey("M08", "Omar, clipboard blocked on a work laptop", { device: "laptop 1440", input: "mouse", experience: "power user", data: "1 cut workout + 1 uncut", intent: "practise on the phone, keep a calendar in sync", mess: "copy while the clipboard is blocked" },
  "Omar's company laptop blocks the clipboard. He tries Copy workout link from the ⋯ menu, then Copy subscription link in the manual calendar steps.", async (use, step) => {
    const raw = S("r", "New workout 2", ["gggggggggg7"]);
    const c = use(await open(weekWith({ s1: core, r: raw }, [{ id: "o1", sessionId: "s1", date: day(1) }, { id: "o2", sessionId: "r", date: day(1) }])));
    await c.p.ev(`navigator.clipboard.writeText = () => Promise.reject(new DOMException("blocked", "NotAllowedError")); window.confirm = () => true`);
    await step("⋯ → Copy workout link (clipboard blocked)", "the Open on phone panel shows the link in a field, says it couldn't copy", async () => {
      await c.tap(`[data-id="o1"] .wk-more`);
      await c.clickIn("#mw-menu .mw-menu-item", "Copy workout link"); await sleep(700);
      const field = await c.p.ev(`(() => { const f = document.querySelector("dialog[open] .mw-phone-link"); return f && !f.hidden ? f.value.slice(0, 40) : ""; })()`);
      const note = (await c.text("dialog[open] .mw-phone-note")).join(" ");
      return { observed: `field "${field}"; note "${note}"`, ok: !!field && /Couldn't copy/.test(note) };
    });
    await step("Close it; ⋯ on the uncut video → Copy workout link", "says it can't open on a phone yet and offers to set it up; no 'copied' toast", async () => {
      await c.esc(); await sleep(200);
      await c.tap(`[data-id="o2"] .wk-more`);
      await c.clickIn("#mw-menu .mw-menu-item", "Copy workout link"); await sleep(700);
      const t = (await c.text("dialog[open] .mw-phone-note")).join(" ");
      const toast = (await c.ui()).toast;
      return { observed: `note "${t}"; toast "${toast}"`, ok: /isn't split into moves/.test(t) && !/copied/i.test(toast) };
    });
    await step("Esc; Add to calendar → Keep in sync → Google → Set up manually → Copy subscription link (blocked)", "says it couldn't copy and shows the link to select; it is clear that sync is now on", async () => {
      await c.esc(); await sleep(200);
      await c.tap("#mw-week-ics");
      await c.clickIn(".mw-feed-option", "Keep my calendar in sync"); await sleep(250);
      await c.clickIn(".mw-feed-app-row", "Google"); await sleep(250);
      await c.clickIn(".mw-feed-manual", "Set up manually"); await sleep(250);
      await c.clickIn(".mw-feed-copy", "Copy"); await sleep(3000);
      const u = await c.ui();
      const on = await c.feedOn();
      return { observed: `toast "${u.toast.slice(0, 120)}"; panel still open "${u.menu}"; sync on ${on}`, ok: /couldn't copy|select/i.test(u.toast + (await c.text("#mw-menu")).join(" ")) };
    }, { tags: ["copy"] });
    await step("Clean up the feed", "deleted", async () => {
      await c.esc();
      const s = await c.cleanFeeds();
      await c.p.ev(`chrome.storage.local.remove("fitq.feed")`);
      return { observed: `delete statuses ${s || "none sent"}`, ok: !s || s.split(",").every((x) => /^(200|204|404)$/.test(x)) };
    }, { tags: ["cleanup"] });
  });

// M09 Ivy: types into time and date fields instead of picking; picks a past date.
await journey("M09", "Ivy, types instead of picking; picks a past date", { device: "laptop 1440", input: "keyboard into fields", experience: "returning", data: "1 workout this week", intent: "change her mind", mess: "typing into the time field, picking a past date" },
  "Ivy types times like she does in every other app: 7, 1, 5, P. In Change date or time she types last Monday's date by mistake.", async (use, step) => {
    const c = use(await open(weekWith({ s1: core }, [{ id: "o1", sessionId: "s1", date: day(laterThisWeek), startTime: "07:00" }])));
    await step("⋯ → click into Start time and type 0715PM", "one save at the end: 7:15 PM; the menu stays open while typing", async () => {
      await c.tap(`[data-id="o1"] .wk-more`);
      await c.p.ev(`document.querySelector("#mw-menu .mw-time").focus()`);
      await c.typeKeys("0715P");
      await sleep(700);
      const st = (await c.stored()).occurrences[0].startTime;
      const u = await c.ui();
      return { observed: `saved ${st}; menu "${u.menu}"; focus ${u.focus}`, ok: st === "19:15" && u.menu === "list" };
    }, { tags: ["async-state"] });
    await step("Esc; open the card; Change date or time; type 7 into the time list", "a time that starts with 7 is chosen (or the list says to pick)", async () => {
      await c.esc();
      await c.tap(`[data-id="o1"] .wk-card-open`);
      await c.tap(".mw-sched-change");
      await c.p.ev(`document.querySelector(".mw-sched-dialog select").focus()`);
      await c.typeKeys("7");
      await sleep(200);
      const v = await c.p.ev(`document.querySelector(".mw-sched-dialog select").value`);
      return { observed: `select value "${v}"`, ok: /^(07|19):/.test(v) };
    });
    await step("Type a past date into the date field (last week) and Save", "refused or warned; the workout does not quietly move into the past", async () => {
      await c.p.ev(`(() => { const d = document.querySelector(".mw-sched-dialog input[type=date]"); d.value = ${JSON.stringify(day(-7))}; d.dispatchEvent(new Event("input", { bubbles: true })); d.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      await c.tap(".mw-schedule-save");
      const o = (await c.stored()).occurrences[0];
      const u = await c.ui();
      return { observed: `stored date ${o.date} (past = ${o.date < day(0)}); dialog ${u.dialogs.join("+") || "closed"}; toast "${u.toast}"`, ok: o.date >= day(0) };
    }, { tags: ["data-edge"] });
    await step("Clear the date field entirely and Save", "stays on its day (or says a date is needed)", async () => {
      const at = (await c.stored()).occurrences[0].date;
      if (!(await c.p.ev(`!!document.querySelector("dialog.mw-sched-dialog[open]")`))) { await c.tap(`[data-id="o1"] .wk-card-open`).catch(() => false); await c.tap(".mw-sched-change"); }
      await c.p.ev(`(() => { const d = document.querySelector(".mw-sched-dialog input[type=date]"); d.value = ""; d.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await c.tap(".mw-schedule-save");
      const o = (await c.stored()).occurrences[0];
      return { observed: `${at} → ${o.date}`, ok: o.date === at };
    }, { tags: ["data-edge"] });
  });

// M10 Ana: first-timer with an empty week. Explores the calendar panel before she has anything.
await journey("M10", "Ana, first-timer with an empty week", { device: "laptop 1440", input: "mouse", experience: "first-timer", data: "empty week, one unscheduled video", intent: "plan the week, keep a calendar in sync", mess: "explores before having data; Back and Cancel" },
  "Ana installed FitQ and opened My Week before adding anything. She pokes at Add to calendar to see what it does.", async (use, step) => {
    const c = use(await open(weekWith({}, [], ["dddddddddd4"])));
    await step("Click Add to calendar", "This week only is off and says why; Keep my calendar in sync available", async () => {
      await c.tap("#mw-week-ics");
      const r = await c.p.ev(`[...document.querySelectorAll(".mw-feed-option")].map((x) => (x.disabled ? "off: " : "on: ") + x.textContent).join(" | ")`);
      return { observed: r, ok: /off: This week only/.test(r) && /on: Keep my calendar in sync/.test(r) };
    });
    await step("Click the disabled This week only anyway (twice)", "nothing breaks; still on the choose screen", async () => {
      await c.multi(".mw-feed-option", 2);
      const t = (await c.text(".mw-feed-title")).join("");
      return { observed: `"${t}"`, ok: /Add to calendar/i.test(t) };
    });
    await step("Keep my calendar in sync → Google, then ‹ Back twice", "back at the first screen; nothing turned on", async () => {
      await c.clickIn(".mw-feed-option", "Keep my calendar in sync"); await sleep(200);
      await c.clickIn(".mw-feed-app-row", "Google"); await sleep(200);
      await c.clickIn(".mw-feed-back", "‹"); await sleep(200);
      await c.clickIn(".mw-feed-back", "‹"); await sleep(200);
      const t = (await c.text(".mw-feed-title")).join("");
      return { observed: `"${t}"; sync on ${await c.feedOn()}`, ok: /Add to calendar/i.test(t) && !(await c.feedOn()) };
    });
    await step("Esc; schedule the Library video for a coming day; open its card", "details show the day with Change date or time and Open on phone", async () => {
      await c.esc();
      await c.tap(`#mw-tray-list li .mw-secondary`);
      await c.p.ev(`(() => { const bs = [...document.querySelectorAll('#mw-menu .mw-menu-day')].filter(b => !b.disabled); bs[bs.length > 1 ? 1 : 0]?.click(); })()`);
      await sleep(700);
      const id = await c.p.ev(`document.querySelector('.wk-card')?.dataset.id`);
      await c.tap(`[data-id="${id}"] .wk-card-open`);
      const rows = await c.text(".mw-sched-row");
      const phone = (await c.text(".mw-detail-phone")).join("");
      return { observed: `rows "${rows.join(" / ")}"; phone "${phone}"`, ok: rows.length === 1 && /Change date or time/.test(rows[0]) && !!phone };
    });
    await step("Read the ⋯ menu's calendar hint", "it points to Add to calendar in the week bar (where the calendar action now lives)", async () => {
      await c.tap("#mw-editor .mw-close");
      const id = await c.p.ev(`document.querySelector('.wk-card')?.dataset.id`);
      await c.tap(`[data-id="${id}"] .wk-more`);
      const note = (await c.text("#mw-menu .mw-menu-note")).join("");
      await c.esc();
      return { observed: `"${note}"`, ok: !note || /Add to calendar/.test(note) };
    }, { tags: ["copy"] });
  });

// M11 Ben: schedules from the Library, double-clicks a day, then deletes at once, then reschedules from ⋯ twice.
await journey("M11", "Ben, schedules then deletes straight away", { device: "laptop 1440", input: "mouse, double-clicks", experience: "returning", data: "2 unscheduled videos", intent: "plan the week, change his mind", mess: "double-click a day, schedule then delete, reschedule twice in a row" },
  "Ben double-clicks everything. He schedules a video by double-clicking a day, removes it straight away, then reschedules another one twice in a row.", async (use, step) => {
    const c = use(await open(weekWith({}, [], ["dddddddddd4", "aaaaaaaaaa1"])));
    await step("Library: Schedule → double-click a coming day", "one workout on that day, not two", async () => {
      await c.tap(`#mw-tray-list li .mw-secondary`);
      const sel = await c.p.ev(`(() => { const bs = [...document.querySelectorAll('#mw-menu .mw-menu-day')]; const i = bs.findIndex((b) => !b.disabled); return i >= 0 ? '#mw-menu .mw-menu-day:nth-of-type(' + (i + 1) + ')' : ''; })()`);
      const day0 = await c.p.ev(`[...document.querySelectorAll('#mw-menu .mw-menu-day')].find((b) => !b.disabled)?.dataset.day`);
      await c.p.ev(`(() => { const b = [...document.querySelectorAll('#mw-menu .mw-menu-day')].find((b) => !b.disabled); b.id = "__pick"; })()`);
      await c.multi("#__pick", 2);
      const w = await c.stored();
      return { observed: `${w.occurrences.length} occurrence(s) on ${w.occurrences.map((o) => o.date).join(",")} (picked ${day0}; ${sel})`, ok: w.occurrences.length === 1 };
    }, { tags: ["double-action"] });
    await step("At once: its card's ⋯ → Remove from calendar", "gone from the day; toast with Undo; the Library still has the video", async () => {
      const id = await c.p.ev(`document.querySelector('.wk-card')?.dataset.id`);
      await c.tap(`[data-id="${id}"] .wk-more`);
      await c.clickIn("#mw-menu .mw-menu-item", "Remove"); await sleep(500);
      const w = await c.stored();
      const u = await c.ui();
      const lib = (await c.text("#mw-tray-list li")).length;
      return { observed: `${w.occurrences.length} occurrence(s); toast "${u.toast}"; library rows ${lib}`, ok: w.occurrences.length === 0 && /Undo|taken off/.test(u.toast + (await c.text("#mw-toast")).join("")) && lib >= 2 };
    });
    await step("Schedule the other video, then ⋯ → Reschedule → day A, and at once ⋯ → Reschedule → day B", "one workout, on day B", async () => {
      await c.p.ev(`document.querySelectorAll('#mw-tray-list li .mw-secondary')[1]?.click()`); await sleep(300);
      await c.p.ev(`[...document.querySelectorAll('#mw-menu .mw-menu-day')].find((b) => !b.disabled)?.click()`); await sleep(600);
      const id = await c.p.ev(`document.querySelector('.wk-card')?.dataset.id`);
      const pick = async (k) => {
        await c.tap(`[data-id="${id}"] .wk-more`, 250);
        await c.clickIn("#mw-menu .mw-menu-item", "Reschedule"); await sleep(200);
        return c.p.ev(`(() => { const bs = [...document.querySelectorAll('#mw-menu .mw-menu-day')].filter((b) => !b.disabled); const b = bs[Math.min(${k}, bs.length - 1)]; b?.click(); return b?.dataset.day; })()`);
      };
      const dA = await pick(1);
      await sleep(80);
      const dB = await pick(2);
      await sleep(800);
      const w = await c.stored();
      return { observed: `A ${dA}, B ${dB}; stored ${w.occurrences.map((o) => o.date).join(",")}`, ok: w.occurrences.length === 1 && w.occurrences[0].date === dB };
    }, { tags: ["async-state"] });
  });

// M12 Rosa: returning user with past days, a workout with one uncut video, and a crowded Library.
await journey("M12", "Rosa, catches up on missed days", { device: "laptop 1440", input: "mouse", experience: "returning", data: "past days, a 3-video workout with one uncut video", intent: "practise now on the phone", mess: "opens past days, mixed cut and uncut" },
  "Rosa missed Monday and Tuesday. She opens the missed workout to do it now on her phone, but one video in it was never split into moves.", async (use, step) => {
    const mix = S("m", "Evening mix", ["aaaaaaaaaa1", "gggggggggg7", "cccccccccc3"]);
    const c = use(await open(weekWith({ m: mix }, [{ id: "p1", sessionId: "m", date: day(-2), startTime: "18:00" }, { id: "p2", sessionId: "m", date: day(-1), startTime: "18:00" }])));
    const firstPast = dow >= 2 ? "p1" : dow === 1 ? "p2" : null;
    await step("Open a missed day's card (or the workout from the Library if last week)", "details open; it says the workout isn't on a coming day", async () => {
      if (firstPast) await c.tap(`[data-id="${firstPast}"] .wk-card-open`);
      else await c.tap(`#mw-tray-list [data-id="wk:m"] .mw-source-open`);
      const t = (await c.text("#mw-editor .mw-sched-none")).join("");
      return { observed: `details ${await isOpen(c)}; "${t}"`, ok: (await isOpen(c)) && !!t };
    });
    await step("Read that line", "it points to the way to put it back on a day (and doesn't send her to a Google Calendar button that is elsewhere)", async () => {
      const t = (await c.text("#mw-editor .mw-sched-none")).join("");
      return { observed: `"${t}"`, ok: !/Google Calendar/.test(t) || /Add to calendar/.test(t) };
    }, { tags: ["copy"] });
    await step("Open on phone", "a QR code; it names the uncut video as left out and offers to set it up", async () => {
      await c.tap(".mw-detail-phone");
      const notes = (await c.text("dialog[open] .mw-phone-note")).join(" ");
      const qr = await c.p.ev(`!!document.querySelector("dialog[open] .mw-phone-qr svg")`);
      const setup = (await c.text("dialog[open] .mw-phone-setup")).join("");
      return { observed: `qr ${qr}; notes "${notes}"; setup "${setup}"`, ok: qr && /Uncut HIIT/.test(notes) && !!setup };
    });
    await step("Set up this video on YouTube from the panel", "opens that video; the panel closes so she isn't left behind a dialog when she comes back", async () => {
      await c.p.ev("window.__urls = []");
      await c.tap("dialog[open] .mw-phone-setup");
      const u = (await c.urls())[0] ?? "";
      const d = (await c.ui()).dialogs;
      return { observed: `opened ${u.slice(0, 60)}; dialogs ${d.join("+") || "none"}`, ok: /gggggggggg7/.test(u) && d.length === 0 };
    }, { tags: ["overlap"] });
  });

await writeFile(`${OUT}/summary.json`, JSON.stringify(results, null, 1));
const total = results.reduce((n, r) => n + r.steps, 0);
const failed = results.reduce((n, r) => n + r.fails.length, 0);
console.log(`\n${results.length} journeys, ${total} steps, ${failed} failed`);
process.exit(0);
