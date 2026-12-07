// Draws the switch logo (on: mat-teal track, knob on the right with the "arms overhead" figure) into
// public/icons/icon-{16,32,48,128}.png. Built-in modules only: shapes are drawn into a pixel buffer
// with 4x4 supersampling and encoded as PNG with zlib. Run: node scripts/make-icons.mjs
// Colours match src/shared/tokens.css (a script cannot read CSS variables; keep them in step).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const INK = [0x3b, 0x35, 0x33];
const CALM = [0x9c, 0xcb, 0xc6];
const CREAM = [0xf6, 0xf3, 0xec];
const SIZES = [16, 32, 48, 128];

// "Arms overhead" from src/features/panel/figures.ts, on its 48x48 grid.
const FIGURE = {
  head: { x: 24, y: 11, r: 4 },
  points: [
    [21, 44], [24, 31], [27, 44], [24, 31], [24, 16], [19, 3], [24, 16], [29, 3],
  ],
};

function roundRectDist(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return outside + Math.min(Math.max(qx, qy), 0) - r;
}

function segmentDist(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Colour of one sample point (x, y in pixels), or null for transparent. Later layers paint over earlier ones. */
function sample(x, y, s) {
  const line = Math.max(1, s * 0.035); // ink outline, at least one pixel
  const shadow = Math.max(1, s * 0.035); // solid offset shadow
  const cx = s / 2 - shadow / 2;
  const cy = s / 2 - shadow / 2;
  const hw = s * 0.45 - shadow / 2;
  const hh = s * 0.26;
  let color = null;

  if (roundRectDist(x - shadow, y - shadow, cx, cy, hw, hh, hh) < 0) color = INK;
  const track = roundRectDist(x, y, cx, cy, hw, hh, hh);
  if (track < 0) color = track > -line ? INK : CALM;

  // Knob at the right end of the track (the "on" position).
  const gap = Math.max(1, s * 0.035);
  const kr = hh - gap;
  const kx = cx + hw - hh;
  const knob = Math.hypot(x - kx, y - cy) - kr;
  if (knob < 0) color = knob > -line ? INK : CREAM;

  // The figure only where it can still be read.
  if (s >= 32 && knob < -line) {
    const scale = (kr * 1.45) / 48;
    const toPx = ([fx, fy]) => [kx + (fx - 24) * scale, cy + (fy - 24) * scale];
    const sw = Math.max(1, 3.4 * scale);
    const pts = FIGURE.points.map(toPx);
    for (let i = 0; i + 1 < pts.length; i++) if (segmentDist(x, y, pts[i], pts[i + 1]) < sw / 2) color = INK;
    const [hx, hy] = toPx([FIGURE.head.x, FIGURE.head.y]);
    if (Math.abs(Math.hypot(x - hx, y - hy) - FIGURE.head.r * scale) < sw / 2) color = INK;
  }
  return color;
}

function draw(s) {
  const n = 4; // samples per side, per pixel
  const rgba = Buffer.alloc(s * s * 4);
  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const c = sample(px + (sx + 0.5) / n, py + (sy + 0.5) / n, s);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          a += 1;
        }
      }
      const i = (py * s + px) * 4;
      // Colour averaged over covered samples only (no dark fringe), alpha = coverage.
      rgba[i] = a ? Math.round(r / a) : 0;
      rgba[i + 1] = a ? Math.round(g / a) : 0;
      rgba[i + 2] = a ? Math.round(b / a) : 0;
      rgba[i + 3] = Math.round((a / (n * n)) * 255);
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
