// Draws the FlowQ Chrome icon from its one source, assets-src/icon/flowq-icon.svg, into
// public/icons/icon-{16,32,48,128}.png. Run: node scripts/make-icons.mjs
// Built-in modules only: the SVG's single path (absolute M, L, C, Z) is flattened to a polygon, filled with
// 8x8 supersampling and its linear gradient, and encoded as PNG with zlib.
// Checks before writing: every colour in the icon SVG and in docs/brand/flowq-mark.svg is a value defined in
// src/shared/tokens.css, and the shape spans the full height of the canvas (edge to edge, no transparent margin
// above or below, so Chrome shows no pale rim).
import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SOURCE = "assets-src/icon/flowq-icon.svg";
const BRAND = "docs/brand/flowq-mark.svg";
const TOKENS = "src/shared/tokens.css";
const SIZES = [16, 32, 48, 128];
const HEX = /#[0-9a-fA-F]{6}\b/g;

const svg = readFileSync(SOURCE, "utf8");

// --- Colours must come from tokens.css ---
const tokenHex = new Set((readFileSync(TOKENS, "utf8").match(HEX) ?? []).map((h) => h.toLowerCase()));
for (const file of [SOURCE, BRAND]) {
  const stray = (readFileSync(file, "utf8").match(HEX) ?? []).filter((h) => !tokenHex.has(h.toLowerCase()));
  if (stray.length) throw new Error(`${file}: colours not in ${TOKENS}: ${stray.join(", ")}`);
}

// --- Read the SVG ---
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  if (!m) throw new Error(`${SOURCE}: missing ${name}`);
  return m[1];
};
const [, , vbW, vbH] = attr(svg.match(/<svg[^>]*>/)[0], "viewBox").split(/\s+/).map(Number);
const gradTag = svg.match(/<linearGradient[^>]*>/)[0];
const grad = ["x1", "y1", "x2", "y2"].map((n) => Number(attr(gradTag, n)));
const stops = [...svg.matchAll(/<stop[^>]*>/g)].map(([tag]) => {
  const hex = attr(tag, "stop-color");
  return { at: Number(attr(tag, "offset")), rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) };
});
const d = attr(svg.match(/<path[^>]*>/)[0], "d");

// Flatten the path into one closed polygon (viewBox units).
const poly = [];
const tokens = d.match(/[MLCZ]|-?\d*\.?\d+/g);
let cur = [0, 0];
for (let i = 0; i < tokens.length; ) {
  const cmd = tokens[i++];
  const num = () => Number(tokens[i++]);
  if (cmd === "M" || cmd === "L") {
    cur = [num(), num()];
    poly.push(cur);
  } else if (cmd === "C") {
    const [p1, p2, p3] = [[num(), num()], [num(), num()], [num(), num()]];
    const p0 = cur;
    for (let k = 1; k <= 24; k++) {
      const t = k / 24, u = 1 - t;
      const b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      poly.push([0, 1].map((j) => b[0] * p0[j] + b[1] * p1[j] + b[2] * p2[j] + b[3] * p3[j]));
    }
    cur = p3;
  } else if (cmd !== "Z") throw new Error(`${SOURCE}: path command ${cmd} not supported (use absolute M, L, C, Z)`);
}

// --- Edge to edge: the shape must reach the top and bottom of the canvas ---
const ys = poly.map((p) => p[1]);
const xs = poly.map((p) => p[0]);
if (Math.min(...ys) > 0.5 || Math.max(...ys) < vbH - 0.5)
  throw new Error(`${SOURCE}: the shape must span the full canvas height (edge to edge)`);
if (Math.max(...xs) - Math.min(...xs) < vbW * 0.75) throw new Error(`${SOURCE}: the shape is too narrow`);

function gradientAt(x, y) {
  const [x1, y1, x2, y2] = grad;
  const vx = x2 - x1, vy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy)));
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1].at) i++;
  const a = stops[i], b = stops[i + 1];
  const k = (t - a.at) / (b.at - a.at);
  return a.rgb.map((c, j) => c + (b.rgb[j] - c) * k);
}

/** x positions where the polygon crosses the horizontal line y, sorted (even-odd fill). */
function crossings(y) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    if (ay <= y !== by <= y) out.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
  }
  return out.sort((a, b) => a - b);
}

function draw(s) {
  const n = 8; // samples per side, per pixel
  const scale = vbW / s;
  const rgba = Buffer.alloc(s * s * 4);
  for (let py = 0; py < s; py++) {
    const rows = Array.from({ length: n }, (_, sy) => crossings((py + (sy + 0.5) / n) * scale));
    for (let px = 0; px < s; px++) {
      let covered = 0;
      for (const xsRow of rows) {
        for (let sx = 0; sx < n; sx++) {
          const x = (px + (sx + 0.5) / n) * scale;
          let inside = false;
          for (const cx of xsRow) if (cx < x) inside = !inside;
          if (inside) covered++;
        }
      }
      const [r, g, b] = gradientAt((px + 0.5) * scale, (py + 0.5) * scale);
      const i = (py * s + px) * 4;
      rgba[i] = Math.round(r);
      rgba[i + 1] = Math.round(g);
      rgba[i + 2] = Math.round(b);
      rgba[i + 3] = Math.round((covered / (n * n)) * 255);
    }
  }
  return rgba;
}

// --- PNG encoding ---
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(s, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(s, 0);
  header.writeUInt32BE(s, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  // Each row starts with filter byte 0 (none).
  const raw = Buffer.alloc(s * (s * 4 + 1));
  for (let y = 0; y < s; y++) rgba.copy(raw, y * (s * 4 + 1) + 1, y * s * 4, (y + 1) * s * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("public/icons", { recursive: true });
for (const s of SIZES) {
  writeFileSync(`public/icons/icon-${s}.png`, png(s, draw(s)));
  console.log(`public/icons/icon-${s}.png`);
}
