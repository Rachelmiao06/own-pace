(() => {
  const NS = "http://www.w3.org/2000/svg";
  const mk = () => {
    if (document.getElementById("demo-cursor") || !document.documentElement) return;
    const c = document.createElement("div");
    c.id = "demo-cursor";
    c.style.cssText = "position:fixed;left:0;top:0;width:30px;height:30px;pointer-events:none;z-index:2147483647;transform:translate(-100px,-100px);will-change:transform;margin:0;padding:0;border:0;background:transparent;overflow:visible";
    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("width", "30"); svg.setAttribute("height", "30"); svg.setAttribute("viewBox", "0 0 28 28");
    svg.style.cssText = "position:absolute;left:0;top:0;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))";
    const path = document.createElementNS(NS, "path"); path.setAttribute("d", "M5 3 L5 22 L10 17.5 L13.5 25 L17 23.5 L13.6 16 L20 16 Z"); path.setAttribute("fill", "#111"); path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "1.6"); path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    const ring = document.createElement("div");
    ring.style.cssText = "position:absolute;left:-12px;top:-14px;width:34px;height:34px;border-radius:50%;background:rgba(17,17,17,.18);border:2px solid rgba(17,17,17,.5);opacity:0;transform:scale(.4)";
    c.appendChild(ring); c.appendChild(svg);
    try { c.setAttribute("popover", "manual"); c.style.inset = "0 auto auto 0"; } catch {}
    document.documentElement.appendChild(c);
    try { c.showPopover(); } catch {}
    const mv = (e) => { c.style.transform = `translate(${e.clientX - 5}px, ${e.clientY - 3}px)`; };
    addEventListener("mousemove", mv, true); addEventListener("pointermove", mv, true);
    addEventListener("pointerdown", (e) => { mv(e); ring.style.transition = "none"; ring.style.opacity = "1"; ring.style.transform = "scale(.5)"; requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.transition = "opacity .5s, transform .5s"; ring.style.transform = "scale(1.15)"; })); }, true);
    addEventListener("pointerup", () => { ring.style.opacity = "0"; }, true);
  };
  mk(); addEventListener("DOMContentLoaded", mk);
  setInterval(() => { mk(); const c = document.getElementById("demo-cursor"); if (c && c.matches && !c.matches(":popover-open")) { try { c.showPopover(); } catch {} } }, 500);
})();
