// Real screenshots of the FlowQ card and the YouTube page for one video (for drawing the walkthrough).
import * as L from "./lib.mjs";
const [out, id] = process.argv.slice(2);
const t = await L.newTab("about:blank"); const p = await L.attach((x) => x.id === t.id);
await p.send("Page.enable");
await p.send("Emulation.setDeviceMetricsOverride", { width: 1536, height: 864, deviceScaleFactor: 2, mobile: false });
await p.send("Page.navigate", { url: `https://www.youtube.com/watch?v=${id}` }); await L.sleep(9000);
for (let i = 0; i < 90; i++) { if (!(await p.ev(`!!document.querySelector("#movie_player.ad-showing")`))) break; const s = await p.ev(`(() => { const b = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button-modern"); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); if (s) await p.click(s[0], s[1]); await L.sleep(1000); }
await p.ev(`(() => { const v = document.querySelector("#movie_player video"); v.currentTime = 30; v.pause(); })()`); await L.sleep(1500);
await p.shot(`${out}/h-page.jpg`, null, 1600);
const extId = await p.xev("chrome.runtime.id");
const pt = await L.newTab(`chrome-extension://${extId}/popup.html`); await L.sleep(1500); const pop = await L.attach((x) => x.id === pt.id);
await pop.ev(`chrome.tabs.query({}).then(ts => Promise.allSettled(ts.map(t => chrome.tabs.sendMessage(t.id, { type: "unrush:popup", open: true }))))`);
await L.closeTab(pt.id); await L.sleep(3500);
await p.ev(`(() => { const v = document.querySelector("#movie_player video"); v.pause(); })()`);
const panel = async () => p.ev(`(() => { const r = document.getElementById("own-pace-panel").shadowRoot.querySelector(".card").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 864 - r.y) }; })()`);
await p.shot(`${out}/h-card-ready.jpg`, await panel(), 760);
const byText = (txt, sel = "button, a, [role=button]") => p.ev(`(() => { const r = document.getElementById("own-pace-panel").shadowRoot; const e = [...r.querySelectorAll(${JSON.stringify(sel)})].find(e => (e.getAttribute("aria-label") || e.textContent).trim().startsWith(${JSON.stringify(txt)})); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
const tap = async (txt) => { const b = await byText(txt); if (!b) { console.log("missing", txt); return false; } await p.click(b[0], b[1]); await L.sleep(900); return true; };
await tap("Edit moves"); await L.sleep(600);
await p.shot(`${out}/h-card-edit.jpg`, await panel(), 760);
await tap("Speed, duplicate or skip Jumping jacks");
await p.shot(`${out}/h-card-more.jpg`, await panel(), 760);
console.log(JSON.stringify((await p.card()).rows.map(r => [r.name, r.time, r.st, r.tags]).slice(0, 25)));
// The comments: close the card, scroll the page down to them.
await p.ev(`(() => { document.getElementById("own-pace-panel").style.display = "none"; window.scrollTo(0, 1100); })()`); await L.sleep(3500);
await p.ev(`window.scrollTo(0, document.querySelector("ytd-comments#comments")?.getBoundingClientRect().top + scrollY - 80)`); await L.sleep(3000);
await p.shot(`${out}/h-comments.jpg`, null, 1600);
await L.closeTab(t.id); process.exit(0);
