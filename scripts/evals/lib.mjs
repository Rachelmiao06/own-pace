import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
export { sleep };
const PORT = Number(process.env.CDP_PORT ?? 9371);
export const targets = async () => (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
export const newTab = async (url) => (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })).json();
export const closeTab = async (id) => fetch(`http://127.0.0.1:${PORT}/json/close/${id}`);
export async function attach(match) {
  const list = await targets();
  const t = typeof match === "string" ? list.find((x) => x.url.includes(match) && x.type !== "service_worker") : list.find(match);
  if (!t) throw new Error("no target for " + match + " in " + list.map((x) => x.type + " " + x.url).join(" | "));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });
  let id = 0; const pending = new Map(); const listeners = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method) listeners.forEach((l) => l(m)); });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text)); return r.result?.result?.value; };
  const move = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const down = (x, y) => send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
  const up = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  const click = async (x, y) => { await move(x, y); await sleep(80); await down(x, y); await sleep(40); await up(x, y); };
  const drag = async (x1, y1, x2, y2, steps = 12) => { await move(x1, y1); await sleep(80); await down(x1, y1); for (let i = 1; i <= steps; i++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, button: "left", buttons: 1 }); await sleep(30); } await sleep(100); await up(x2, y2); };
  const key = async (k, code = k, kc = 0, text) => { await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: k, code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc, text }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc }); };
  const shot = async (path, clip, width = 1000) => { const r = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); await mkdir(dirname(path), { recursive: true }); const tmp = path + ".png"; await writeFile(tmp, Buffer.from(r.result.data, "base64")); execFileSync("python3", ["-c", "import sys,os\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB')\nw=int(sys.argv[3])\nim=im.resize((w,int(w*im.size[1]/im.size[0]))) if im.size[0]>w else im\nim.save(sys.argv[2],quality=62,optimize=True)\nos.remove(sys.argv[1])", tmp, path, String(width)]); return path; };
  // box of an element inside the card's shadow root (selector) -> centre
  const box = (sel, nth = 0) => ev(`(() => { const r = document.getElementById("own-pace-panel")?.shadowRoot; const e = r && [...r.querySelectorAll(${JSON.stringify(sel)})][${nth}]; if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, l: b.x, t: b.y } : null; })()`);
  const clickSel = async (sel, nth = 0) => { const b = await box(sel, nth); if (!b) throw new Error("no box for " + sel + " #" + nth); await click(b.x, b.y); return b; };
  const card = () => ev(CARD);
  const ctxs = []; listeners.push((m) => { if (m.method === "Runtime.executionContextCreated") ctxs.push(m.params.context); if (m.method === "Runtime.executionContextsCleared") ctxs.length = 0; });
  await send("Runtime.enable");
  const xev = async (expression) => { for (let i = 0; i < 20; i++) { const c = [...ctxs].reverse().find((c) => c.origin.startsWith("chrome-extension://") && c.name === "Unrush"); if (c) { const r = await send("Runtime.evaluate", { expression, contextId: c.id, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description)); return r.result?.result?.value; } await sleep(100); } throw new Error("no ext ctx"); };
  const store = async (key) => JSON.parse(await xev(`chrome.storage.local.get(${key ? JSON.stringify(key) : "null"}).then(s => JSON.stringify(s))`));
  return { t, ws, send, ev, xev, store, move, down, up, click, drag, key, shot, box, clickSel, card, on: (l) => listeners.push(l), close: () => ws.close() };
}
export const CARD = `(() => { const r = document.getElementById("own-pace-panel")?.shadowRoot; if (!r) return null;
  const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
  const txt = (s) => { const e = r.querySelector(s); return vis(e) ? e.textContent.trim() : undefined; };
  const c = r.querySelector(".card");
  const rows = [...r.querySelectorAll("li.erow")].map(li => ({ id: li.dataset.id, st: li.dataset.state, name: li.querySelector(".row-name")?.textContent, tags: [...li.querySelectorAll(".tag")].map(t => t.textContent).join(","), time: li.querySelector(".row-time")?.textContent, open: li.classList.contains("is-open") || undefined }));
  const v = document.querySelector("#movie_player video");
  return { cls: c?.className, status: txt(".status-msg"), loading: vis(r.querySelector(".loading")) || undefined, creator: txt(".creator"), meta: txt(".meta"), move: txt(".move-name"), timer: txt(".timer"), extra: txt(".extra"), next: txt(".next-line"), skip: txt(".skip-line"), pace: txt(".pace-line"), moment: r.querySelector(".moment.is-on") ? txt(".moment-name") : undefined, dots: [...r.querySelectorAll(".dots .dot")].map(d => d.dataset.state?.[0] ?? (d.className.includes("current") ? "c" : d.className.includes("done") ? "d" : "t")).join("") || undefined, notice: txt(".notice"), note: txt(".edit-note"), ack: r.querySelector(".ack.is-shown")?.textContent, session: txt(".session"), primary: txt(".primary-label") , rows,
    v: v ? { t: +v.currentTime.toFixed(2), paused: v.paused, rate: v.playbackRate, vol: +v.volume.toFixed(2), muted: v.muted, dur: Math.round(v.duration), ad: !!document.querySelector("#movie_player.ad-showing") } : null }; })()`;
