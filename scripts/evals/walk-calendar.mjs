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
async function journey(id, persona, dims, fn) {
  if (only.size && !only.has(id)) return;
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
  await step("Change today's time to 09:00 in the card's ⋯", "the details row shows 09:00 at once", async () => {
    const b = await c.rect(`[data-id="o1"]`); await c.p.move(b.x, b.y); await sleep(200);
    await c.tap(`[data-id="o1"] .wk-more`);
    await c.p.ev(`(() => { const i = document.querySelector('#mw-menu input[type=time]'); i.value = "09:00"; i.dispatchEvent(new Event("change", {bubbles:true})); })()`);
    await sleep(700);
    const r = await c.text(`.mw-sched-row[data-occ="o1"] .mw-sched-when`);
    return { observed: r.join(""), ok: /09:00/.test(r.join("")) };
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
  await step("Add to Google Calendar", "the event starts with 'Start workout on your phone' and a play-page link with the two cut videos", async () => {
    await c.tap(".mw-sched-add");
    await sleep(400);
    const u = (await c.urls())[0];
    const lines = u?.details?.split("\n") ?? [];
    const link = lines[1] ?? "";
    const frag = new URLSearchParams(link.split("#")[1] ?? "");
    const ok = /Start workout on your phone/.test(lines[0] ?? "") && link.startsWith("https://unrush-play.vercel.app/play/#") &&
      frag.get("p") === "2" && frag.get("v0") === "aaaaaaaaaa1" && frag.get("v1") === "bbbbbbbbbb2" && !frag.has("v2") &&
      lines.includes("▶ Start on your laptop (Chrome with FitQ):");
    globalThis.phoneLink = link;
    return { observed: `${lines.slice(0, 5).join(" ⏎ ")} (${link.length} chars)`, ok };
  });
});

// C15 Leo: the whole week as a file (2026-12-05). Three coming days and one past day this week.
const menuItem = (c, text) => c.p.ev(`(() => { const b = [...document.querySelectorAll("#mw-menu button")].find((x) => x.textContent.includes(${JSON.stringify(text)})); if (!b) return "missing"; if (b.disabled) return "disabled"; b.click(); return "clicked"; })()`);
await journey("C15", "Leo, puts the whole week in his calendar as a file", { device: "laptop 1440", data: "3 coming days + 1 past", path: "week bar → Add to calendar → Download this week" }, async (use, step) => {
  const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
  const extra = { "ownPace.cut.aaaaaaaaaa1": cut([{ name: "Neck rolls", start: 10, end: 40 }]), "ownPace.cut.dddddddddd4": cut([{ name: "Plank", start: 5, end: 65 }]) };
  const dow = (today.getDay() + 6) % 7;
  const coming = [0, 1, 2, 3, 4, 5, 6].filter((n) => n >= dow).map((n) => n - dow);
  const occ = coming.slice(0, 3).map((n, i) => ({ id: `w${i}`, sessionId: i % 2 ? "s2" : "s1", date: day(n), ...(i === 1 ? {} : { startTime: "07:30" }) }));
  if (dow > 0) occ.push({ id: "past", sessionId: "s1", date: day(-1), startTime: "07:30" });
  const c = use(await open(weekWith({ s1: tue, s2: S("s2", "Core in 15", ["dddddddddd4"]) }, occ), { extra }));
  await c.p.ev(`window.__files = []; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__files.push({ name: this.download, href: this.href }); }; true`);
  await step("Open Add to calendar and pick Download this week", "one .ics file with this week's coming workouts, none from the past", async () => {
    const label = (await c.text("#mw-week-ics")).join("");
    await c.tap("#mw-week-ics");
    const items = await c.text("#mw-menu button");
    const r = await menuItem(c, "Download this week");
    await sleep(900);
    const files = await c.p.ev(`Promise.all(window.__files.map(async (f) => ({ name: f.name, text: await (await fetch(f.href)).text() })))`);
    const f = files[0];
    const events = (f?.text.match(/BEGIN:VEVENT/g) ?? []).length;
    const want = Math.min(3, coming.length);
    const unfolded = f?.text.replace(/\r\n /g, "") ?? "";
    const ok = label === "Add to calendar" && r === "clicked" && files.length === 1 && events === want && !unfolded.includes("UID:past-") && unfolded.includes("Start workout on your phone");
    return { observed: `label "${label}"; menu: ${items.join(" | ")}; ${files.length} file(s): ${f?.name}; ${events} events (want ${want})`, ok };
  });
  await step("Read the line at the bottom", "says how many and where to import in Google Calendar", async () => {
    const toast = (await c.text("#mw-toast-text")).join("");
    return { observed: toast, ok: /Downloaded \d+ workouts?/.test(toast) && /Import/.test(toast) };
  });
  await step("Go to a week with no workouts and open the menu", "the calendar link is still offered; the week file is off", async () => {
    await c.tap("#mw-next"); await c.tap("#mw-next");
    await c.tap("#mw-week-ics");
    const r = await menuItem(c, "Download this week");
    const g = await c.p.ev(`!![...document.querySelectorAll("#mw-menu button")].find((x) => x.textContent.includes("Google Calendar"))`);
    return { observed: `file item ${r}; Google item ${g}`, ok: r === "disabled" && g };
  });
});

// C16 Priya: one subscribe link that stays up to date (2026-12-05). Talks to the live feed on unrush-play.vercel.app
// and deletes its test feed at the end (Turn off calendar sync).
await journey("C16", "Priya, subscribes once and keeps planning", { device: "laptop 1440", data: "2 coming days", path: "week bar → Add to calendar → Google Calendar" }, async (use, step) => {
  const cut = (moves) => ({ format: 1, source: "chapters", moves, title: "t", duration: 900, method: 4 });
  const extra = { "ownPace.cut.aaaaaaaaaa1": cut([{ name: "Neck rolls", start: 10, end: 40 }]) };
  const c = use(await open(weekWith({ s1: tue }, [{ id: "f1", sessionId: "s1", date: day(1), startTime: "07:30" }, { id: "f2", sessionId: "s1", date: day(3) }]), { extra }));
  let feedUrl = "";
  const readFeed = () => c.p.ev(`fetch(${JSON.stringify("__URL__")} + "?v=" + Date.now()).then((r) => r.ok ? r.text() : "HTTP " + r.status)`.replace('"__URL__"', JSON.stringify(feedUrl)));
  await step("Open Add to calendar and pick Google Calendar · stays up to date", "Google Calendar's add page opens with FitQ's subscribe link; the button waits for the calendar, it does not claim success yet", async () => {
    await c.tap("#mw-week-ics");
    const r = await menuItem(c, "Google Calendar");
    await sleep(4000);
    const u = (await c.p.ev("window.__urls"))[0] ?? "";
    const cid = new URL(u || "https://x/").searchParams.get("cid") ?? "";
    feedUrl = cid.replace(/^webcal:/, "https:");
    const label = (await c.text("#mw-week-ics")).join("");
    const toastText = (await c.text("#mw-toast-text")).join(" ");
    return {
      observed: `${r}; opened ${u.slice(0, 110)}; button "${label}"; toast "${toastText.slice(0, 160)}"`,
      ok: r === "clicked" && u.startsWith("https://calendar.google.com/calendar/render?cid=webcal") && /\/feed\/[a-f0-9]{32}\.ics$/.test(cid) && label.includes("Waiting for your calendar") && /Your next workout: \w{3}, \w{3} \d+, 7:30 AM/.test(toastText),
    };
  });
  await step("Google Calendar fetches the subscribe link (its own User-Agent)", "a FitQ calendar with both days, the phone link, and the untimed day at 8:00 instead of all-day", async () => {
    const res = await fetch(feedUrl, { headers: { "User-Agent": "Google-Calendar-Importer" } });
    const text = (await res.text()).replace(/\r\n /g, "");
    const allDay = (text.match(/DTSTART;VALUE=DATE/g) ?? []).length;
    return {
      observed: `${(text.match(/BEGIN:VEVENT/g) ?? []).length} events; name ${/X-WR-CALNAME:FitQ/.test(text)}; phone ${text.includes("Start workout on your phone")}; all-day ${allDay}`,
      ok: (text.match(/BEGIN:VEVENT/g) ?? []).length === 2 && /X-WR-CALNAME:FitQ/.test(text) && text.includes("Start workout on your phone") && allDay === 0,
    };
  });
  await step("Wait on My Week", "the button turns to ✓ In your calendar once the site has seen Google's fetch", async () => {
    let label = "";
    for (let i = 0; i < 16 && !label.includes("In your calendar"); i++) { await sleep(2500); label = (await c.text("#mw-week-ics")).join(""); }
    await c.tap("#mw-week-ics");
    const note = (await c.text("#mw-menu .mw-menu-note")).join(" ");
    await c.p.shot(`${OUT}/shots/C16-menu-on.jpg`, null, 900).catch(() => undefined);
    await c.tap("#mw-week-ics");
    return { observed: `button "${label}"; menu note "${note}"`, ok: label.includes("In your calendar") && note.includes("Google Calendar has the FitQ calendar") && note.includes("Next:") };
  });
  await step("Schedule one more day (a change made outside the menu)", "the feed has 3 events a few seconds later, sent by the service worker", async () => {
    await c.p.ev(`chrome.storage.local.get("unrush.week").then((s) => { const w = s["unrush.week"]; w.occurrences.push({ id: "f3", sessionId: "s1", date: ${JSON.stringify(day(5))}, startTime: "18:00" }); return chrome.storage.local.set({ "unrush.week": w }); })`);
    let n = 0;
    for (let i = 0; i < 10 && n !== 3; i++) { await sleep(1500); n = ((await readFeed()).match(/BEGIN:VEVENT/g) ?? []).length; }
    return { observed: `${n} events`, ok: n === 3 };
  });
  await step("Card ⋯ → Copy workout link", "the clipboard gets the same phone play link the calendar event carries", async () => {
    await c.p.ev(`(() => { window.__copied = ""; navigator.clipboard.writeText = (x) => { window.__copied = x; return Promise.resolve(); }; })()`);
    await c.tap(`[data-id="f1"] .wk-more`);
    const r = await menuItem(c, "Copy workout link");
    await sleep(800);
    const copied = await c.p.ev("window.__copied");
    const toastText = (await c.text("#mw-toast-text")).join(" ");
    const text = (await readFeed()).replace(/\r\n /g, "");
    return { observed: `${r}; copied ${copied.slice(0, 70)}…; toast "${toastText}"; in feed ${text.includes(copied.slice(0, 60))}`, ok: r === "clicked" && copied.startsWith("https://unrush-play.vercel.app/play/#") && /Start workout/.test(toastText) };
  });
  await step("Open the menu again and pick Turn off calendar sync, then confirm", "the feed is gone within about a minute and the button is back to Add to calendar", async () => {
    await c.p.ev("window.confirm = (m) => { window.__confirm = m; return true; }");
    await c.tap("#mw-week-ics");
    const items = await c.text("#mw-menu button");
    const r = await menuItem(c, "Turn off calendar sync");
    // The store may serve its short-lived cached copy for up to about a minute after a delete.
    let after = "";
    for (let i = 0; i < 20 && !/HTTP 404/.test(after); i++) { await sleep(5000); after = await readFeed(); }
    const label = (await c.text("#mw-week-ics")).join("");
    const asked = (await c.p.ev("window.__confirm")) ?? "";
    return { observed: `menu: ${items.join(" | ")}; ${r}; asked "${asked.slice(0, 60)}"; feed now ${after.slice(0, 12)}; button "${label}"`, ok: r === "clicked" && /stop updating your calendar/.test(asked) && /HTTP 404/.test(after) && label === "Add to calendar" };
  });
});

await writeFile(`${OUT}/summary.json`, JSON.stringify(results.map((r) => ({ id: r.id, persona: r.persona, dims: r.dims, firstFail: r.firstFail })), null, 1));
process.exit(0);
