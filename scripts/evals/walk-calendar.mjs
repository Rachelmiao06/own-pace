// Persona walks for "Add to Google Calendar" in My Week (2026-12-05). Needs headless Chrome from start.sh with dist/
// loaded (CDP on 9371). Usage: node scripts/evals/walk-calendar.mjs <outDir> [journeyId...]
// Each journey seeds My Week, acts as a person would (real CDP mouse/keyboard events), and records every step:
// action, expected, observed, ok, plus a screenshot. Google Calendar itself is never opened: chrome.tabs.create is
// replaced by a recorder, so the event link is read from what the page asked to open.
import { writeFile, mkdir } from "node:fs/promises";
import { attach, newTab, closeTab, sleep, targets } from "./lib.mjs";

const OUT = process.argv[2] ?? "docs/evals/2026-12-05-calendar/traces";
const only = new Set(process.argv.slice(3));
await mkdir(`${OUT}/shots`, { recursive: true });

const today = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return iso(d); };

const src = (id, title, secs, channel = "Teacher") => ({ videoId: id, title, channel, durationSeconds: secs, thumbnailUrl: "", cutStatus: "cut", addedAt: "2026-12-04T10:00:00Z" });
const V = {
  warm: src("aaaaaaaaaa1", "Morning Warm-up for Stiff Hips", 480),
  flow: src("bbbbbbbbbb2", "Hip Mobility Flow", 1560),
  cool: src("cccccccccc3", "Gentle Cool-down Stretch", 480),
  core: src("dddddddddd4", "Core in 15", 900),
  zh: src("eeeeeeeeee5", "二十四式太极拳 完整教学 慢动作 适合初学者 跟练版 Tai Chi 24 Forms Full Tutorial Slow Motion for Beginners", 1800),
  long: src("ffffffffff6", "Yoga for Complete Beginners — 20 Minute Home Yoga Workout with Adriene, Full Body Stretch and Breath", 1380),
};
const weekWith = (sessions, occurrences, unscheduled = []) => {
  const sources = {};
  for (const s of Object.values(sessions)) for (const id of s.sourceIds) sources[id] = Object.values(V).find((v) => v.videoId === id);
  for (const id of unscheduled) sources[id] = Object.values(V).find((v) => v.videoId === id);
  return { format: 1, sources, unscheduled, playlists: {}, goals: {}, sessions, occurrences };
};
const S = (id, name, ids) => ({ id, name, sourceIds: ids, updatedAt: "2026-12-04T10:00:00Z" });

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
  throw new Error("extension not found");
}

/** One journey: a fresh tab with the seeded week; returns helpers that record steps. */
async function open(week, { width = 1440, height = 900, touch = false, extra = {} } = {}) {
  const r = await newTab("about:blank");
  const p = await attach((t) => t.id === r.id);
  await p.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  if (touch) {
    await p.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await p.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }] });
  }
  await p.send("Page.enable");
  await p.send("Page.navigate", { url: `chrome-extension://${extId}/week.html` });
  await sleep(900);
  await p.ev(`localStorage.clear(); chrome.storage.local.clear().then(() => chrome.storage.local.set({"unrush.week": ${JSON.stringify(week)}, ...${JSON.stringify(extra)}}))`);
  await p.send("Page.reload");
  await sleep(1200);
  await p.ev(`window.__urls = []; chrome.tabs.create = (o) => { window.__urls.push(o.url); return Promise.resolve({}); }; true`);
  const rect = (sel) => p.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:"nearest", inline:"nearest"}); const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2, l: b.x, r: b.right, t: b.y, b: b.bottom } : null; })()`);
  const tap = async (sel) => {
    const b = await rect(sel);
    if (!b) return false;
    if (touch) {
      await p.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x, y: b.y }] });
      await sleep(60);
      await p.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else await p.click(b.x, b.y);
    await sleep(450);
    return true;
  };
  const text = (sel) => p.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.getClientRects().length).map(e => e.textContent.trim().replace(/\\s+/g, " "))`);
  const urls = async () => (await p.ev(`window.__urls`)).map((u) => { const x = new URL(u); return { text: x.searchParams.get("text"), dates: x.searchParams.get("dates"), ctz: x.searchParams.get("ctz"), details: x.searchParams.get("details") }; });
  const stored = () => p.ev(`chrome.storage.local.get("unrush.week").then(s => s["unrush.week"])`);
  return { p, r, rect, tap, text, urls, stored };
}

const results = [];
// Retired 2026-12-05: these walked the per-day "Add to Google Calendar" in Scheduled, replaced by one Add to calendar
// panel in the week bar and Change date or time (C15, C16, C20). Run one by naming it.
const retired = new Set(["C01", "C02", "C03", "C04", "C05", "C11", "C12", "C13", "C14"]);
async function journey(id, persona, dims, fn) {
  if (only.size && !only.has(id)) return;
  if (!only.size && retired.has(id)) return console.log(id, "retired");
  const steps = [];
  let ctx;
  const step = async (action, expected, check) => {
    let observed = "", ok = false;
    try { const v = await check(); observed = v.observed; ok = v.ok; } catch (e) { observed = "error: " + e.message; }
    const n = steps.length + 1;
    const shot = `${OUT}/shots/${id}-${n}.jpg`;
    if (ctx) await ctx.p.shot(shot, null, 900).catch(() => undefined);
    steps.push({ n, action, expected, observed, ok, shot: shot.split("/").slice(-2).join("/") });
    return ok;
  };
  try {
    await fn((c) => (ctx = c), step);
  } catch (e) {
    steps.push({ n: steps.length + 1, action: "journey crashed", expected: "", observed: e.message, ok: false });
  }
  if (ctx) { ctx.p.close(); await closeTab(ctx.r.id); }
  const firstFail = steps.find((s) => !s.ok);
  results.push({ id, persona, dims, steps, firstFail: firstFail ? `${firstFail.n}. ${firstFail.action}: ${firstFail.observed}` : null });
  await writeFile(`${OUT}/${id}.json`, JSON.stringify({ id, persona, dims, steps }, null, 1));
  console.log(id, firstFail ? `FAIL at ${firstFail.n}: ${firstFail.observed.slice(0, 140)}` : "ok");
}

extId = await findExt();
const tue = S("s1", "Mobility flow", ["aaaaaaaaaa1", "bbbbbbbbbb2", "cccccccccc3"]);

// C01 Maya: first-timer, one workout today with a time, laptop. Opens the card, wants a reminder.
await journey("C01", "Maya, first-timer, wants a reminder", { device: "laptop 1440", data: "3-video workout, time set", path: "calendar card" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }])));
  await step("Look over the card for a calendar action without opening anything", "a clear way to add to Google Calendar is visible or one click away", async () => {
    const t = await c.text(`[data-id="o1"]`);
    return { observed: `card text: ${t.join(" | ")}`, ok: /calendar/i.test(t.join(" ")) };
  });
  await step("Click the card", "details open with Scheduled and today's row marked", async () => {
    await c.tap(`[data-id="o1"] .wk-card-open`);
    const rows = await c.text(".mw-sched-row");
    const cur = await c.text(".mw-sched-row.is-current");
    return { observed: `rows: ${rows.join(" / ")}; marked: ${cur.join("")}`, ok: rows.length === 1 && cur.length === 1 };
  });
  await step("Click Add to Google Calendar", "Google Calendar opens with title, time and the start link", async () => {
    await c.tap(".mw-sched-row.is-current .mw-sched-add");
    const u = (await c.urls())[0];
    return { observed: JSON.stringify(u ?? null).slice(0, 400), ok: !!u && u.text === "Mobility flow · FitQ" && u.dates?.includes("T073000") && /unrush-class=s1/.test(u.details) };
  });
});

// C02 Leo: routine builder, the same workout on 3 coming days + one past day; adds Thursday, which has no time.
await journey("C02", "Leo, builds a routine on three days", { device: "laptop 1440", data: "recurring, one day without time, one past day", path: "calendar card" }, async (use, step) => {
  const occ = [{ id: "p", sessionId: "s1", date: day(-2), startTime: "07:30" }, { id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }, { id: "o2", sessionId: "s1", date: day(2) }, { id: "o3", sessionId: "s1", date: day(4), startTime: "18:00" }];
  const c = use(await open(weekWith({ s1: tue }, occ)));
  await step("Click today's card", "Scheduled lists the 3 coming days (not the past one), today marked", async () => {
    await c.tap(`[data-id="o1"] .wk-card-open`);
    const rows = await c.text(".mw-sched-when");
    return { observed: rows.join(" / "), ok: rows.length === 3 };
  });
  await step("Click Add on the day with no time", "it asks What time? in the row", async () => {
    await c.tap(`.mw-sched-row[data-occ="o2"] .mw-sched-add`);
    const ask = await c.text(`.mw-sched-row[data-occ="o2"] .mw-sched-ask`);
    return { observed: ask.join(""), ok: /What time/.test(ask.join("")) };
  });
  await step("Type 06:45 and open in Google Calendar", "event at 06:45, and that day now shows 06:45", async () => {
    await c.p.ev(`(() => { const i = document.querySelector('.mw-sched-row[data-occ="o2"] input[type=time]'); i.value = "06:45"; i.dispatchEvent(new Event("input", {bubbles:true})); })()`);
    await c.tap(`.mw-sched-row[data-occ="o2"] .mw-primary`);
    await sleep(600);
    const u = (await c.urls())[0];
    const w = await c.stored();
    const row = await c.text(`.mw-sched-row[data-occ="o2"] .mw-sched-when`);
    return { observed: `dates ${u?.dates}; saved ${w.occurrences.find((o) => o.id === "o2")?.startTime}; row ${row}`, ok: u?.dates?.includes("T064500") && w.occurrences.find((o) => o.id === "o2")?.startTime === "06:45" && /06:45/.test(row.join("")) };
  });
});

// C03 Ana: small laptop window (900 px) and keyboard only.
await journey("C03", "Ana, small window, keyboard only", { device: "laptop 900", input: "keyboard", data: "3-video workout" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(1), startTime: "07:30" }]), { width: 900, height: 760 }));
  await step("Focus the card with the keyboard and press Enter", "details open", async () => {
    await c.p.ev(`document.querySelector('[data-id="o1"] .wk-card-open').focus()`);
    await c.p.key("Enter", "Enter", 13, "\r");
    await sleep(600);
    return { observed: `details shown: ${await c.p.ev(`!document.getElementById("mw-editor").hidden`)}`, ok: await c.p.ev(`!document.getElementById("mw-editor").hidden`) };
  });
  await step("Tab until the Add to Google Calendar button has focus", "reached in a few Tabs, inside the window", async () => {
    let n = 0, label = "";
    for (; n < 12; n++) {
      await c.p.key("Tab", "Tab", 9);
      label = await c.p.ev(`document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute("aria-label") || ""`);
      if (/Google Calendar/.test(label)) break;
    }
    const b = await c.p.ev(`(() => { const r = document.activeElement.getBoundingClientRect(); return { r: r.right, w: innerWidth }; })()`);
    return { observed: `${n + 1} Tabs, focus "${label}", right edge ${Math.round(b.r)} of ${b.w}`, ok: /Google Calendar/.test(label) && b.r <= b.w };
  });
  await step("Press Enter", "Google Calendar link opened", async () => {
    await c.p.key("Enter", "Enter", 13, "\r");
    await sleep(400);
    return { observed: `${(await c.urls()).length} link(s)`, ok: (await c.urls()).length === 1 };
  });
});

// C04 Kenji: a long bilingual title; checks the title cut and the event text.
await journey("C04", "Kenji, Chinese and English titles, long names", { device: "laptop 1440", data: "one long bilingual video, all day" }, async (use, step) => {
  const s = S("s9", "", ["eeeeeeeeee5"]);
  const c = use(await open(weekWith({ s9: s }, [{ id: "o1", sessionId: "s9", date: day(0) }])));
  await step("Open the card", "details show the day, no time set", async () => {
    await c.tap(`[data-id="o1"] .wk-card-open`);
    const r = await c.text(".mw-sched-when");
    return { observed: r.join(" / "), ok: /no time set/.test(r.join("")) };
  });
  await step("Add, then choose All day", "an all-day event whose title ends with · FitQ and fits", async () => {
    await c.tap(".mw-sched-add");
    await c.tap(`.mw-sched-ask .mw-secondary`);
    const u = (await c.urls())[0];
    return { observed: `title (${u?.text?.length}): ${u?.text}; dates ${u?.dates}`, ok: !!u && u.text.endsWith("· FitQ") && u.text.length <= 100 && !u.dates.includes("T") };
  });
  await step("Look at the details text", "names the video with its length; no broken characters", async () => {
    const u = (await c.urls())[0];
    return { observed: u?.details?.split("\n").slice(3).join(" | "), ok: /1\. 二十四式/.test(u?.details ?? "") };
  });
});

// C05 Grace: a touch screen (no hover): can she reach it at all?
await journey("C05", "Grace, touch screen laptop", { device: "touch 1280", input: "touch, no hover" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }]), { width: 1280, height: 800, touch: true }));
  await step("Tap the card", "details open", async () => {
    await c.tap(`[data-id="o1"] .wk-card-open`);
    return { observed: `details: ${await c.p.ev(`!document.getElementById("mw-editor").hidden`)}`, ok: await c.p.ev(`!document.getElementById("mw-editor").hidden`) };
  });
  await step("Tap Add to Google Calendar", "link opened", async () => {
    await c.tap(".mw-sched-add");
    return { observed: `${(await c.urls()).length} link(s)`, ok: (await c.urls()).length === 1 };
  });
});

// C06 Omar: a habit of right-clicking or using ⋯ first. Does ⋯ lead him to the calendar?
await journey("C06", "Omar, looks in the ⋯ menu first", { device: "laptop 1440", path: "card ⋯" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }])));
  await step("Hover the card and open ⋯", "the menu offers Google Calendar or points to where it is", async () => {
    const b = await c.rect(`[data-id="o1"]`);
    await c.p.move(b.x, b.y); await sleep(300);
    await c.tap(`[data-id="o1"] .wk-more`);
    const items = await c.text("#mw-menu .mw-menu-item, #mw-menu .mw-menu-time span, #mw-menu .mw-menu-note");
    return { observed: items.join(" | "), ok: items.some((i) => /calendar/i.test(i) && !/Remove/.test(i)) };
  });
});

// C07 Priya: schedules from the Library, then wants it in her calendar straight away.
await journey("C07", "Priya, schedules then wants it in her calendar", { device: "laptop 1440", path: "Library Schedule → ?" }, async (use, step) => {
  const c = use(await open(weekWith({}, [], ["dddddddddd4"])));
  await step("Schedule the Library video for tomorrow", "it lands on tomorrow; the confirmation says how to add it to a calendar", async () => {
    await c.tap(`#mw-tray-list li .mw-secondary`);
    const items = await c.p.ev(`[...document.querySelectorAll('#mw-menu button')].map(b => b.getAttribute("aria-label") || b.textContent)`);
    const target = items.findIndex((x) => x && !/disabled/.test(x));
    await c.p.ev(`(() => { const bs = [...document.querySelectorAll('#mw-menu button')].filter(b => !b.disabled); bs[1]?.click(); })()`);
    await sleep(700);
    const toast = [...(await c.text("#mw-toast-text")), ...(await c.text(".wk-just"))];
    return { observed: `menu ${items.length} items (${target}); toast: ${toast.join("")}`, ok: /calendar/i.test(toast.join("")) };
  });
  await step("Find the calendar action: open the new card", "details show Scheduled with that day", async () => {
    const id = await c.p.ev(`document.querySelector('.wk-card')?.dataset.id`);
    await c.tap(`[data-id="${id}"] .wk-card-open`);
    const rows = await c.text(".mw-sched-when");
    return { observed: rows.join(" / "), ok: rows.length === 1 };
  });
});

// C08 Leo again: a workout on 6 coming days, opened from the 6th day.
await journey("C08", "Leo, daily routine for a week", { device: "laptop 1440", data: "6 coming days", path: "card of the last day" }, async (use, step) => {
  const occ = [0, 1, 2, 3, 4, 5].map((n) => ({ id: `o${n}`, sessionId: "s1", date: day(n), startTime: "07:00" }));
  const c = use(await open(weekWith({ s1: tue }, occ)));
  await step("Open the card of the 6th day (may be next week)", "its row is listed and marked; the rest are summarised", async () => {
    const shown = await c.p.ev(`!!document.querySelector('[data-id="o5"]')`);
    if (!shown) await c.tap(".mw-week-bar button:last-of-type, [aria-label*='Next week']");
    await sleep(500);
    await c.tap(`[data-id="o5"] .wk-card-open`);
    const rows = await c.text(".mw-sched-when");
    const cur = await c.text(".mw-sched-row.is-current .mw-sched-when");
    const more = await c.text(".mw-sched-more");
    return { observed: `rows ${rows.join(" / ")}; marked ${cur}; ${more}`, ok: rows.length === 4 && cur.length === 1 && /2 more/.test(more.join("")) };
  });
  await step("Read the rows in order", "dates in time order", async () => {
    const rows = await c.text(".mw-sched-when");
    return { observed: rows.join(" / "), ok: rows.length > 0 };
  });
});

// C09 Sam: a workout only on past days; opens it from Workouts.
await journey("C09", "Sam, catches up on a missed day", { device: "laptop 1440", data: "only past days", path: "Workouts list" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(-1), startTime: "07:30" }])));
  await step("Open the workout from the Library's Workouts list", "details open", async () => {
    await c.tap(`#mw-tray-list [data-id="wk:s1"] .mw-source-open`);
    return { observed: `details: ${await c.p.ev(`!document.getElementById("mw-editor").hidden`)}`, ok: await c.p.ev(`!document.getElementById("mw-editor").hidden`) };
  });
  await step("Look for a way to put it in Google Calendar", "a hint that it needs a coming day (or Schedule)", async () => {
    const t = (await c.text("#mw-editor")).join(" ");
    return { observed: /Scheduled|Google Calendar/.test(t) ? "Scheduled shown" : "no Scheduled, no hint", ok: /Scheduled|Google Calendar|Schedule/.test(t) };
  });
});

// C10 Omar: changes the time in ⋯ while the details are open, then removes the day.
await journey("C10", "Omar, edits the day while details are open", { device: "laptop 1440", path: "⋯ time, ⋯ remove" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }, { id: "o2", sessionId: "s1", date: day(1), startTime: "07:30" }])));
  await c.tap(`[data-id="o1"] .wk-card-open`);
  await step("Change today's time to 09:00 in the card's ⋯", "the details row shows 9:00 AM at once", async () => {
    const b = await c.rect(`[data-id="o1"]`); await c.p.move(b.x, b.y); await sleep(200);
    await c.tap(`[data-id="o1"] .wk-more`);
    await c.p.ev(`(() => { const i = document.querySelector('#mw-menu input[type=time]'); i.value = "09:00"; i.dispatchEvent(new Event("change", {bubbles:true})); })()`);
    await sleep(700);
    const r = await c.text(`.mw-sched-row[data-occ="o1"] .mw-sched-when`);
    return { observed: r.join(""), ok: /9:00\s?AM/.test(r.join("")) };
  });
  await step("Remove today from the calendar (⋯ → Remove from calendar)", "today's row disappears; tomorrow stays", async () => {
    await c.p.key("Escape", "Escape", 27);
    const b = await c.rect(`[data-id="o1"]`); await c.p.move(b.x, b.y); await sleep(200);
    await c.tap(`[data-id="o1"] .wk-more`);
    await c.p.ev(`[...document.querySelectorAll('#mw-menu .mw-menu-item')].find(b => /Remove/.test(b.textContent))?.click()`);
    await sleep(800);
    const r = await c.text(".mw-sched-when");
    return { observed: r.join(" / "), ok: r.length === 1 };
  });
});

// C11 Maya again: an empty workout (all videos removed) still on a day.
await journey("C11", "Maya, an empty workout on a day", { device: "laptop 1440", data: "0 videos" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: S("s1", "Empty plan", []) }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }])));
  await step("Open it and add to Google Calendar", "either no Add (nothing to play) or a clear event", async () => {
    await c.tap(`[data-id="o1"] .wk-card-open`);
    const has = await c.p.ev(`!!document.querySelector(".mw-sched-add")`);
    if (has) await c.tap(".mw-sched-add");
    const u = (await c.urls())[0];
    return { observed: has ? `event details: "${u?.details ?? ""}"` : "no Add shown", ok: !has || (u && u.details.length > 0) };
  });
});

// C12 Ana: double-clicks Add (impatient).
await journey("C12", "Ana, double-clicks", { device: "laptop 1440", input: "double click" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }])));
  await c.tap(`[data-id="o1"] .wk-card-open`);
  await step("Double-click Add to Google Calendar", "one Google Calendar tab, not two", async () => {
    const b = await c.rect(".mw-sched-add");
    await c.p.click(b.x, b.y); await sleep(60); await c.p.click(b.x, b.y);
    await sleep(500);
    const n = (await c.urls()).length;
    return { observed: `${n} tabs`, ok: n === 1 };
  });
});

// C13 Kenji: a 6-video playlist workout with long titles: event text length.
await journey("C13", "Kenji, a long playlist workout", { device: "laptop 1440", data: "6 videos, long titles" }, async (use, step) => {
  const ids = ["aaaaaaaaaa1", "bbbbbbbbbb2", "cccccccccc3", "dddddddddd4", "eeeeeeeeee5", "ffffffffff6"];
  const c = use(await open(weekWith({ s1: S("s1", "Saturday long practice", ids) }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "08:00" }])));
  await c.tap(`[data-id="o1"] .wk-card-open`);
  await step("Add to Google Calendar", "all 6 videos listed; link not cut mid-line", async () => {
    await c.tap(".mw-sched-add");
    const u = (await c.urls())[0];
    const lines = u?.details?.split("\n") ?? [];
    return { observed: `${lines.length} lines, ${u?.details?.length} chars; last: ${lines.at(-1)}`, ok: lines.filter((l) => /^\d\./.test(l)).length === 6 };
  });
});

// C14 Priya: the event's phone link (2026-12-05, after the play page merged). Two videos are cut, one never was.
await journey("C14", "Priya, adds the workout, will play it on her phone", { device: "laptop 1440", data: "3 videos, 2 cut", path: "Scheduled → Add" }, async (use, step) => {
  const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
  const extra = {
    "ownPace.cut.aaaaaaaaaa1": cut([{ name: "Neck rolls", start: 10, end: 40 }, { name: "Hip circles", start: 40, end: 90 }]),
    "ownPace.cut.bbbbbbbbbb2": cut([{ name: "Cat cow", start: 5, end: 65 }]),
  };
  const c = use(await open(weekWith({ s1: tue }, [{ id: "o1", sessionId: "s1", date: day(0), startTime: "07:30" }]), { extra }));
  await c.tap(`[data-id="o1"] .wk-card-open`);
  await step("Add to Google Calendar", "the event starts with '▶ Start workout:' and a play-page link with the two cut videos", async () => {
    await c.tap(".mw-sched-add");
    await sleep(400);
    const u = (await c.urls())[0];
    const lines = u?.details?.split("\n") ?? [];
    const link = lines[1] ?? "";
    const frag = new URLSearchParams(link.split("#")[1] ?? "");
    const ok = /▶ Start workout:/.test(lines[0] ?? "") && link.startsWith("https://unrush-play.vercel.app/play/#") &&
      frag.get("p") === "2" && frag.get("v0") === "aaaaaaaaaa1" && frag.get("v1") === "bbbbbbbbbb2" && !frag.has("v2") &&
      lines.includes("On a computer with FitQ in Chrome:");
    globalThis.phoneLink = link;
    return { observed: `${lines.slice(0, 5).join(" ⏎ ")} (${link.length} chars)`, ok };
  });
});

// C15 Leo: the whole week as a file (2026-12-05). Three coming days and one past day this week.
const clickIn = (c, sel, text) => c.p.ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.includes(${JSON.stringify(text)})); if (!b) return "missing"; if (b.disabled) return "disabled"; b.click(); return "clicked"; })()`);
const menuItem = (c, text) => c.p.ev(`(() => { const b = [...document.querySelectorAll("#mw-menu button")].find((x) => x.textContent.includes(${JSON.stringify(text)})); if (!b) return "missing"; if (b.disabled) return "disabled"; b.click(); return "clicked"; })()`);
await journey("C15", "Leo, puts this week in his calendar as a file", { device: "laptop 1440", data: "3 coming days + 1 past", path: "Add to calendar → This week only → Download" }, async (use, step) => {
  const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
  const extra = { "ownPace.cut.aaaaaaaaaa1": cut([{ name: "Neck rolls", start: 10, end: 40 }]), "ownPace.cut.dddddddddd4": cut([{ name: "Plank", start: 5, end: 65 }]) };
  const dow = (today.getDay() + 6) % 7;
  const coming = [0, 1, 2, 3, 4, 5, 6].filter((n) => n >= dow).map((n) => n - dow);
  const occ = coming.slice(0, 3).map((n, i) => ({ id: `w${i}`, sessionId: i % 2 ? "s2" : "s1", date: day(n), ...(i === 1 ? {} : { startTime: "08:00" }) }));
  if (dow > 0) occ.push({ id: "past", sessionId: "s1", date: day(-1), startTime: "07:30" });
  const c = use(await open(weekWith({ s1: tue, s2: S("s2", "Core in 15", ["dddddddddd4"]) }, occ), { extra }));
  await c.p.ev(`window.__files = []; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__files.push({ name: this.download, href: this.href }); }; true`);
  const want = Math.min(3, coming.length);
  await step("Click Add to calendar", "one entry; two choices that say what to expect: This week only, Keep my calendar in sync", async () => {
    const label = (await c.text("#mw-week-ics")).join("");
    await c.tap("#mw-week-ics");
    const opts = await c.text(".mw-feed-option");
    await c.p.shot(`${OUT}/shots/C15-choose.jpg`, null, 900).catch(() => undefined);
    return { observed: `button "${label}"; ${opts.join(" | ")}`, ok: label === "Add to calendar" && opts.length === 2 && /This week only.*Later changes in FitQ won't update this copy/.test(opts[0]) && /Keep my calendar in sync.*Set up once/.test(opts[1]) };
  });
  await step("Pick This week only", "a preview: the week's range, how many workouts, each day · time (or All day) · name", async () => {
    await clickIn(c, ".mw-feed-option", "This week only");
    await sleep(300);
    const chips = await c.text(".mw-feed-chip");
    const rows = await c.text(".mw-feed-list li");
    await c.p.shot(`${OUT}/shots/C15-week.jpg`, null, 900).catch(() => undefined);
    return { observed: `chips ${chips.join(" | ")}; rows ${rows.join(" / ")}`, ok: rows.length === want && chips.some((x) => x.includes(`${want} workout`)) && rows.some((r) => /8:00\s?AM · Mobility flow/.test(r)) && (want < 2 || rows.some((r) => /All day · Core in 15/.test(r))) };
  });
  await step("Download this week (.ics)", "one file with this week's coming workouts and none from the past; each event starts with Start workout", async () => {
    const r = await clickIn(c, ".mw-feed-direct", "Download this week");
    await sleep(900);
    const files = await c.p.ev(`Promise.all(window.__files.map(async (f) => ({ name: f.name, text: await (await fetch(f.href)).text() })))`);
    const f = files[0];
    const events = (f?.text.match(/BEGIN:VEVENT/g) ?? []).length;
    const unfolded = f?.text.replace(/\r\n /g, "") ?? "";
    return { observed: `${r}; ${files.length} file(s): ${f?.name}; ${events} events (want ${want})`, ok: r === "clicked" && files.length === 1 && events === want && !unfolded.includes("UID:past-") && unfolded.includes("▶ Start workout:") };
  });
  await step("How to import → Outlook", "only Outlook's import steps open", async () => {
    await clickIn(c, ".mw-feed-howto", "How to import");
    await sleep(200);
    await clickIn(c, ".mw-feed-app-row", "Outlook");
    await sleep(200);
    const steps = (await c.text(".mw-feed-steps li")).join(" / ");
    return { observed: steps, ok: /Upload from file/.test(steps) && !/Google/.test(steps) };
  });
  await step("Go to a week with no workouts and open Add to calendar", "This week only is off and says why; Keep my calendar in sync still works", async () => {
    await c.tap("#mw-week-ics");
    await c.tap("#mw-next"); await c.tap("#mw-next");
    await c.tap("#mw-week-ics");
    const r = await c.p.ev(`(() => { const b = [...document.querySelectorAll(".mw-feed-option")]; return b.map((x) => (x.disabled ? "off: " : "on: ") + x.textContent).join(" | "); })()`);
    return { observed: r, ok: /^off: This week only.*No workouts left/.test(r) && /on: Keep my calendar in sync/.test(r) };
  });
});

// C16 Priya: Keep my calendar in sync, set up once (2026-12-05, Rachel's reference). Talks to the live feed on
// unrush-play.vercel.app and deletes its test feed at the end (Turn off calendar sync).
await journey("C16", "Priya, keeps her calendar in sync", { device: "laptop 1440", data: "2 coming days", path: "Add to calendar → Keep my calendar in sync → app → check" }, async (use, step) => {
  const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
  const extra = { "ownPace.cut.aaaaaaaaaa1": cut([{ name: "Neck rolls", start: 10, end: 40 }]) };
  const c = use(await open(weekWith({ s1: tue }, [{ id: "f1", sessionId: "s1", date: day(1), startTime: "07:30" }, { id: "f2", sessionId: "s1", date: day(3) }]), { extra }));
  let feedUrl = "";
  const readFeed = () => c.p.ev(`fetch(${JSON.stringify("__URL__")} + "?v=" + Date.now()).then((r) => r.ok ? r.text() : "HTTP " + r.status)`.replace('"__URL__"', JSON.stringify(feedUrl)));
  await step("Add to calendar → Keep my calendar in sync", "Connect calendar: set up once, then Google Calendar, Apple Calendar, Outlook", async () => {
    await c.tap("#mw-week-ics");
    await clickIn(c, ".mw-feed-option", "Keep my calendar in sync");
    await sleep(300);
    const title = (await c.text(".mw-feed-title")).join("");
    const rows = await c.text(".mw-feed-app-row");
    return { observed: `${title}; ${rows.join(" | ")}`, ok: title === "Connect calendar" && rows.length === 3 && /Outlook/.test(rows[2]) };
  });
  await step("Pick Outlook", "one button, Open Outlook, and one line on what to click there; no subscription link in sight until Set up manually", async () => {
    await clickIn(c, ".mw-feed-app-row", "Outlook");
    await sleep(300);
    const t = (await c.text("#mw-menu .mw-feed-body > *")).join(" | ");
    const link = await c.p.ev(`/feed\\//.test(document.querySelector("#mw-menu").textContent)`);
    await clickIn(c, ".mw-feed-manual", "Set up manually");
    await sleep(200);
    const manual = (await c.text(".mw-feed-steps li")).join(" / ");
    const copy = (await c.text(".mw-feed-copy")).join("");
    await c.p.shot(`${OUT}/shots/C16-outlook.jpg`, null, 900).catch(() => undefined);
    await clickIn(c, ".mw-feed-manual", "Set up manually");
    return { observed: `${t}; link shown ${link}; manual: ${manual.slice(0, 120)}; ${copy}`, ok: /Open Outlook/.test(t) && /In Outlook, click Import to finish/.test(t) && !link && /Subscribe from web/.test(manual) && copy === "Copy subscription link" };
  });
  await step("Back, pick Google Calendar, Open Google Calendar", "Google's add page opens with the FitQ calendar; FitQ shows Check your calendar: Look for <workout> on <day>", async () => {
    await clickIn(c, ".mw-feed-back", "‹");
    await sleep(200);
    await clickIn(c, ".mw-feed-app-row", "Google Calendar");
    await sleep(200);
    const r = await clickIn(c, ".mw-feed-direct", "Open Google Calendar");
    await sleep(4000);
    const u = (await c.p.ev("window.__urls"))[0] ?? "";
    const cid = new URL(u || "https://x/").searchParams.get("cid") ?? "";
    feedUrl = cid.replace(/^webcal:/, "https:");
    const t = (await c.text("#mw-menu .mw-feed-title, #mw-menu .mw-feed-check")).join(" | ");
    await c.p.shot(`${OUT}/shots/C16-check.jpg`, null, 900).catch(() => undefined);
    return { observed: `${r}; opened ${u.slice(0, 90)}; ${t}`, ok: r === "clicked" && u.startsWith("https://calendar.google.com/calendar/render?cid=webcal") && /Check your calendar/.test(t) && /Look for Mobility flow on \w+day\./.test(t) };
  });
  await step("Google Calendar fetches the subscription (its own User-Agent)", "both workouts named after the workout, Start workout and the full link first; the untimed day is All day, as scheduled", async () => {
    const res = await fetch(feedUrl, { headers: { "User-Agent": "Google-Calendar-Importer" } });
    const text = (await res.text()).replace(/\r\n /g, "");
    const desc = (text.match(/DESCRIPTION:(.*)/) ?? [])[1] ?? "";
    const allDay = (text.match(/DTSTART;VALUE=DATE/g) ?? []).length;
    return { observed: `${(text.match(/BEGIN:VEVENT/g) ?? []).length} events; desc "${desc.slice(0, 60)}"; all-day ${allDay}`, ok: (text.match(/BEGIN:VEVENT/g) ?? []).length === 2 && /SUMMARY:Mobility flow · FitQ/.test(text) && desc.startsWith("▶ Start workout:\\nhttps://unrush-play.vercel.app/play/#") && allDay === 1 };
  });
  await step("Done, then Add to calendar again", "Manage calendar sync sits at the bottom of the same panel", async () => {
    await clickIn(c, ".mw-feed-done", "Done");
    await sleep(300);
    await c.tap("#mw-week-ics");
    const m = (await c.text(".mw-feed-manage")).join("");
    return { observed: m, ok: m === "Manage calendar sync" };
  });
  await step("Manage calendar sync", "the app, View setup instructions, what FitQ knows (Google fetched the address), Turn off calendar sync", async () => {
    await clickIn(c, ".mw-feed-manage", "Manage calendar sync");
    let t = "";
    for (let i = 0; i < 8 && !/fetched the FitQ calendar address/.test(t); i++) { await sleep(800); t = (await c.text("#mw-menu .mw-feed-body > *")).join(" | "); }
    await c.p.shot(`${OUT}/shots/C16-manage.jpg`, null, 900).catch(() => undefined);
    return { observed: t.slice(0, 300), ok: /Google Calendar/.test(t) && /View setup instructions/.test(t) && /Google Calendar fetched the FitQ calendar address at/.test(t) && /Turn off calendar sync/.test(t) };
  });
  await step("Schedule one more day (a change made elsewhere)", "the feed has 3 events a few seconds later; nothing to redo", async () => {
    await c.tap("#mw-week-ics");
    await c.p.ev(`chrome.storage.local.get("unrush.week").then((s) => { const w = s["unrush.week"]; w.occurrences.push({ id: "f3", sessionId: "s1", date: ${JSON.stringify(day(5))}, startTime: "18:00" }); return chrome.storage.local.set({ "unrush.week": w }); })`);
    let n = 0;
    for (let i = 0; i < 10 && n !== 3; i++) { await sleep(1500); n = ((await readFeed()).match(/BEGIN:VEVENT/g) ?? []).length; }
    return { observed: `${n} events`, ok: n === 3 };
  });
  await step("Turn off calendar sync, and confirm", "asks 'Stop updates to all subscribed calendars?' first; then the feed is gone", async () => {
    await c.p.ev("window.confirm = (m) => { window.__confirm = m; return true; }");
    await c.tap("#mw-week-ics");
    await clickIn(c, ".mw-feed-manage", "Manage calendar sync");
    await sleep(200);
    const r = await clickIn(c, ".mw-feed-stop", "Turn off calendar sync");
    let after = "";
    for (let i = 0; i < 20 && !/HTTP 404/.test(after); i++) { await sleep(5000); after = await readFeed(); }
    const asked = (await c.p.ev("window.__confirm")) ?? "";
    return { observed: `${r}; asked "${asked.slice(0, 80)}"; feed now ${after.slice(0, 12)}`, ok: r === "clicked" && asked.startsWith("Stop updates to all subscribed calendars?") && /remove the subscribed FitQ calendar in your calendar app/.test(asked) && /HTTP 404/.test(after) };
  });
});

// C20 Ivy: decides when to do a workout (2026-12-05). The time is asked when scheduling, not when adding to a calendar.
await journey("C20", "Ivy, sets the day and time of a workout", { device: "laptop 1440", data: "1 workout, no time", path: "card → details → Change date or time" }, async (use, step) => {
  const c = use(await open(weekWith({ s1: tue }, [{ id: "d1", sessionId: "s1", date: day(1) }])));
  await step("Look at the card", "it says All day", async () => {
    const t = (await c.text(`[data-id="d1"] .wk-card-meta`)).join("");
    return { observed: t, ok: /^All day/.test(t) };
  });
  await step("Open the details", "Sun · All day with Change date or time; Start on YouTube and Open on phone above", async () => {
    await c.tap(`[data-id="d1"] .wk-card-open`);
    const rows = await c.text(".mw-sched-row");
    const btns = await c.text(".mw-detail-start, .mw-detail-phone");
    return { observed: `${rows.join(" / ")}; ${btns.join(" | ")}`, ok: /All day/.test(rows[0] ?? "") && /Change date or time/.test(rows[0] ?? "") && btns.length === 2 };
  });
  await step("Change date or time → pick 8:00 AM", "Schedule workout with Date and Time; the length shows as 8:00–8:42 AM", async () => {
    await clickIn(c, ".mw-sched-change", "Change date or time");
    await sleep(300);
    await c.p.ev(`(() => { const s = document.querySelector(".mw-sched-dialog select"); s.value = "08:00"; s.dispatchEvent(new Event("change")); })()`);
    const range = (await c.text(".mw-schedule-range")).join("");
    await c.p.shot(`${OUT}/shots/C20-dialog.jpg`, null, 900).catch(() => undefined);
    return { observed: range, ok: /^8:00–8:42\s?AM$/.test(range) };
  });
  await step("Save", "the card and the details say 8:00 AM", async () => {
    await clickIn(c, ".mw-schedule-save", "Save");
    await sleep(600);
    const card = (await c.text(`[data-id="d1"] .wk-card-meta`)).join("");
    const row = (await c.text(".mw-sched-row")).join("");
    const stored = (await c.stored()).occurrences[0].startTime;
    return { observed: `card "${card}"; row "${row}"; stored ${stored}`, ok: /^8:00\s?AM/.test(card) && /8:00\s?AM/.test(row) && stored === "08:00" };
  });
  await step("Change date or time → All day, another day", "the workout moves to that day and says All day again", async () => {
    await clickIn(c, ".mw-sched-change", "Change date or time");
    await sleep(300);
    await c.p.ev(`(() => { const d = document.querySelector(".mw-sched-dialog input[type=date]"); d.value = ${JSON.stringify(day(2))}; const s = document.querySelector(".mw-sched-dialog select"); s.value = ""; s.dispatchEvent(new Event("change")); })()`);
    await clickIn(c, ".mw-schedule-save", "Save");
    await sleep(600);
    const o = (await c.stored()).occurrences[0];
    return { observed: JSON.stringify(o), ok: o.date === day(2) && !o.startTime };
  });
});

// C19 Nora: Open on phone (2026-12-05). One video with a saved version (skip, repeat, reorder, speed), a three-video
// workout, a video never split into moves, and a copy that fails. Opens each link on the live phone page.
await journey("C19", "Nora, opens workouts on her phone from the laptop", { device: "laptop 1440 → phone 390", data: "1-video version + 3-video workout + uncut", path: "card details → Open on phone" }, async (use, step) => {
  const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
  const mv = (name, start) => ({ name, start, end: start + 30 });
  const A = [mv("Neck rolls", 10), mv("Cat cow", 40), mv("Hip circles", 70), mv("Child's pose", 100)];
  const step0 = (id, m, extraFields = {}) => ({ id, move: m, removed: false, speed: 1, copyOf: null, ...extraFields });
  // Saved version of the first video: Child's pose first, Neck rolls at 0.75×, Cat cow skipped, Hip circles twice.
  const version = { format: 2, videoId: "aaaaaaaaaa1", steps: [step0("s3", A[3]), step0("s0", A[0], { speed: 0.75 }), step0("s1", A[1], { removed: true }), step0("s2", A[2]), step0("s4", A[2], { copyOf: "s2" })] };
  const extra = {
    "ownPace.cut.aaaaaaaaaa1": cut(A),
    "ownPace.cut.bbbbbbbbbb2": cut([mv("Lunge", 5), mv("Pigeon", 35)]),
    "ownPace.cut.cccccccccc3": cut([mv("Fold", 5), mv("Breathe", 35)]),
    "ownPace.version.aaaaaaaaaa1": version,
  };
  const one = S("p1", "New workout 1", ["aaaaaaaaaa1"]);
  const three = S("p3", "Morning trio", ["aaaaaaaaaa1", "bbbbbbbbbb2", "cccccccccc3"]);
  const raw = S("p4", "New workout 2", ["dddddddddd4"]);
  const c = use(await open(weekWith({ p1: one, p3: three, p4: raw }, [{ id: "q1", sessionId: "p1", date: day(1) }, { id: "q3", sessionId: "p3", date: day(1) }, { id: "q4", sessionId: "p4", date: day(1) }]), { extra }));
  const phoneOpen = async (link) => {
    const r = await newTab("about:blank");
    const p = await attach((t) => t.id === r.id);
    await p.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await p.send("Page.enable");
    await p.send("Page.navigate", { url: link });
    await sleep(4500);
    const info = await p.ev(`({ all: document.body.textContent.replace(/\\s+/g, " "), body: document.body.innerText.replace(/\\s+/g, " ").slice(0, 600), order: [...document.querySelectorAll("#order li")].map((li) => li.textContent.replace(/\\s+/g, " ").trim()), start: [...document.querySelectorAll("button")].some((b) => /Start workout/.test(b.textContent)) })`);
    return { p, r, info };
  };
  let link1 = "", link3 = "";
  await step("One video: open its details and click Open on phone", "a panel with the name, a QR code and Copy workout link", async () => {
    await c.tap(`[data-id="q1"] .wk-card-open`);
    await c.tap(".mw-detail-phone");
    await sleep(500);
    const t = (await c.text(".mw-phone > *")).join(" | ");
    link1 = await c.p.ev(`document.querySelector(".mw-phone-link")?.value ?? ""`);
    const qr = await c.p.ev(`!!document.querySelector(".mw-phone-qr svg path")?.getAttribute("d")`);
    await c.p.shot(`${OUT}/shots/C19-panel-one.jpg`, null, 900).catch(() => undefined);
    return { observed: `${t.slice(0, 220)}; qr ${qr}; link ${link1.slice(0, 80)}…`, ok: t.includes("Open on phone") && t.includes("Scan with your phone's camera to open this workout.") && t.includes("Copy workout link") && qr && link1.startsWith("https://unrush-play.vercel.app/play/#") };
  });
  await step("Open that link on a phone", "the play page has Start workout and My version's 4 moves in order: Child's pose, Neck rolls (0.75×), Hip circles twice; Cat cow skipped (headless can't play the made-up test video, so playback itself is not checked)", async () => {
    const { p, r, info } = await phoneOpen(link1);
    await p.shot(`${OUT}/shots/C19-phone-one.jpg`, null, 900).catch(() => undefined);
    p.close(); await closeTab(r.id);
    const o = info.order.join(" / ");
    return { observed: `start ${info.start}; body "${info.body.slice(0, 160)}"; order: ${o}`, ok: info.start && info.order.length === 4 && /Child/.test(info.order[0]) && /Neck rolls/.test(info.order[1]) && /0\.75/.test(info.order[1]) && /Hip circles/.test(info.order[2]) && /Hip circles/.test(info.order[3]) && !/Cat cow/.test(o) };
  });
  await step("Copy fails (clipboard blocked) in the panel", "the link shows in a field to select, with a line saying so", async () => {
    await c.p.ev(`navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"))`);
    await clickIn(c, ".mw-phone-copy", "Copy workout link");
    await sleep(400);
    const field = await c.p.ev(`(() => { const f = document.querySelector(".mw-phone-link"); return f && !f.hidden ? f.value : ""; })()`);
    const t = (await c.text(".mw-phone-note")).join(" ");
    await c.p.ev(`document.querySelector(".mw-phone").close()`);
    return { observed: `field ${field.slice(0, 50)}; note "${t}"`, ok: field === link1 && /Couldn't copy/.test(t) };
  });
  await step("Three videos: open the workout's details and Open on phone", "one link with all three videos", async () => {
    await c.p.ev(`navigator.clipboard.writeText = (x) => Promise.resolve()`);
    await c.tap(`[data-id="q3"] .wk-card-open`);
    await c.tap(".mw-detail-phone");
    await sleep(500);
    link3 = await c.p.ev(`document.querySelector(".mw-phone-link")?.value ?? ""`);
    const notes = (await c.text(".mw-phone-note")).join(" ");
    await c.p.shot(`${OUT}/shots/C19-details-three.jpg`, null, 900).catch(() => undefined);
    await c.p.ev(`document.querySelector(".mw-phone").close()`);
    await c.p.shot(`${OUT}/shots/C19-card-details.jpg`, null, 900).catch(() => undefined);
    return { observed: `link ${link3.length} chars; notes "${notes}"`, ok: link3.startsWith("https://unrush-play.vercel.app/play/#") && link3 !== link1 && notes === "" };
  });
  await step("Open the three-video link on a phone", "the play page names Morning trio, has Start workout, and holds the three videos in order", async () => {
    const { p, r, info } = await phoneOpen(link3);
    // Open the Videos sheet (the "3 videos" chip) and read its rows.
    await p.ev(`document.querySelector(".videos-text")?.closest("button")?.click()`);
    await sleep(600);
    const list = await p.ev(`[...document.querySelectorAll(".video-list li")].map((li) => li.textContent.replace(/\\s+/g, " ").trim())`);
    await p.shot(`${OUT}/shots/C19-phone-three.jpg`, null, 900).catch(() => undefined);
    p.close(); await closeTab(r.id);
    const ids = ["aaaaaaaaaa1", "bbbbbbbbbb2", "cccccccccc3"].map((id) => link3.indexOf(id));
    const rows = list.join(" / ");
    const inOrder = /Warm-up/.test(list[0] ?? "") && /Hip Mobility/.test(list[1] ?? "") && /Cool-down/.test(list[2] ?? "");
    return { observed: `start ${info.start}; trio ${info.all.includes("Morning trio")}; ids in link at ${ids.join(",")}; sheet: ${rows.slice(0, 200)}`, ok: info.start && info.all.includes("Morning trio") && ids.every((x) => x >= 0) && ids[0] < ids[1] && ids[1] < ids[2] && list.length === 3 && inOrder };
  });
  await step("A video never split into moves: Open on phone", "no link or QR; it says why and offers Set up this video on YouTube, which opens that video", async () => {
    await c.tap(`[data-id="q4"] .wk-card-open`);
    await c.tap(".mw-detail-phone");
    await sleep(500);
    const t = (await c.text(".mw-phone > *")).join(" | ");
    const qr = await c.p.ev(`!!document.querySelector(".mw-phone-qr")`);
    await c.p.ev("window.__urls = []");
    const r = await clickIn(c, ".mw-phone-setup", "Set up this video on YouTube");
    const u = (await c.p.ev("window.__urls"))[0] ?? "";
    await c.p.shot(`${OUT}/shots/C19-uncut.jpg`, null, 900).catch(() => undefined);
    return { observed: `${t.slice(0, 200)}; qr ${qr}; ${r} → ${u.slice(0, 70)}`, ok: !qr && /isn't split into moves/.test(t) && r === "clicked" && /dddddddddd4/.test(u) };
  });
});

await writeFile(`${OUT}/summary.json`, JSON.stringify(results.map((r) => ({ id: r.id, persona: r.persona, dims: r.dims, firstFail: r.firstFail })), null, 1));
process.exit(0);
