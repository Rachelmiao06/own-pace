// QR codes, from the qrcode-generator package (MIT, no dependencies; 2026-12-05). This file is the only place that
// uses it. Used by My Week's "Open on phone" panel: the phone's camera opens the workout link.

import qrcode from "qrcode-generator";

/**
 * The modules of a QR code for `text`: a square grid, true for dark. Low error correction keeps long workout links
 * (several videos with their saved versions) at a size a phone camera still reads on a laptop screen.
 */
export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, "L");
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** The QR code as an SVG drawn in currentColor on a transparent ground, with the standard 4-module quiet zone. */
export function qrSvg(text: string, label: string): SVGSVGElement {
  const grid = qrModules(text);
  const n = grid.length + 8;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${n} ${n}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  svg.setAttribute("shape-rendering", "crispEdges");
  const d = grid.flatMap((row, r) => row.map((dark, c) => (dark ? `M${c + 4} ${r + 4}h1v1h-1z` : ""))).join("");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", d);
  path.setAttribute("fill", "currentColor");
  svg.append(path);
  return svg;
}
