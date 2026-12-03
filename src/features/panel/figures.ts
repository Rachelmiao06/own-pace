// Doodle figures, one per pose, in the style of the approved mockup: a round skin-tone head with a hair
// bun (and a simple face when she faces us), a dusty-pink top, dusty-pink leggings, skin-tone arms, all
// with thin ink outlines. Our own drawings on a 48x48 grid, ground at y=44. Arms and legs are centre
// lines drawn as outlined tubes; only M and L commands with absolute numbers are used, so the bounding
// box can be read from the numbers.
// Caption text never goes into the markup: a move name only picks a pose id.

export type PoseId =
  | "stand"
  | "mountain"
  | "overhead"
  | "forward-fold"
  | "lunge"
  | "down-dog"
  | "plank"
  | "cobra"
  | "child"
  | "cat-cow"
  | "warrior"
  | "seated-fold"
  | "seated"
  | "rest";

type Point = [number, number];

interface Pose {
  head: { x: number; y: number; r: number };
  /** Direction of the hair bun from the head's centre, in degrees (0 = right, -90 = up). */
  bun: number;
  /** The top runs from the neck to the hip. */
  neck: Point;
  hip: Point;
  /** SVG path data for the legs (drawn under the top). */
  legs: string;
  /** SVG path data for the arms (drawn over the top). */
  arms: string;
  /** She faces us, so the head gets closed eyes and a small smile. */
  face?: boolean;
}

export const POSES: Record<PoseId, Pose> = {
  // Neutral: arms a little out, feet apart. Used when no keyword matches.
  stand: {
    head: { x: 24, y: 9, r: 4.2 },
    bun: -90,
    neck: [24, 14.5],
    hip: [24, 28],
    legs: "M22.4 28L20 44M25.6 28L28 44",
    arms: "M21 16L16.5 27M27 16L31.5 27",
    face: true,
  },
  // Feet together, palms at the chest.
  mountain: {
    head: { x: 24, y: 9, r: 4.2 },
    bun: -90,
    neck: [24, 14.5],
    hip: [24, 28],
    legs: "M22.6 28L22.4 44M25.4 28L25.6 44",
    arms: "M21.5 16L19.5 22L23.5 23M26.5 16L28.5 22L24.5 23",
    face: true,
  },
  overhead: {
    head: { x: 24, y: 11, r: 4.2 },
    bun: -90,
    neck: [24, 16.5],
    hip: [24, 30],
    legs: "M22.4 30L21 44M25.6 30L27 44",
    arms: "M22.5 18L19.5 9L23.6 2.5M25.5 18L28.5 9L24.4 2.5",
    face: true,
  },
  "forward-fold": {
    head: { x: 19, y: 36, r: 4 },
    bun: 160,
    neck: [21, 31],
    hip: [28, 18],
    legs: "M28 18L27 44M28 18L29.5 44",
    arms: "M21.5 30L19 43",
  },
  lunge: {
    head: { x: 24, y: 11, r: 4.2 },
    bun: 180,
    neck: [24, 16.5],
    hip: [24, 30],
    legs: "M24 30L34 32L35 44M24 30L14 38L6 44",
    arms: "M24 18L31 27",
  },
  "down-dog": {
    head: { x: 17.5, y: 34.5, r: 3.8 },
    bun: 20,
    neck: [16, 29],
    hip: [25, 15],
    legs: "M25 15L39 44M25 15L41 43",
    arms: "M15.5 29.5L9 44",
  },
  plank: {
    head: { x: 8, y: 26, r: 4 },
    bun: -20,
    neck: [13, 30],
    hip: [30, 36],
    legs: "M30 36L43 41M30 36L43 43",
    arms: "M13.5 30.5L13 44",
  },
  cobra: {
    head: { x: 12, y: 24, r: 4 },
    bun: -30,
    neck: [15.5, 29.5],
    hip: [27, 41],
    legs: "M27 41L44 43M27 41L44 44.5",
    arms: "M16.5 31L15.5 44",
  },
  child: {
    head: { x: 13.5, y: 39.5, r: 3.8 },
    bun: -100,
    neck: [19, 39],
    hip: [33, 35],
    legs: "M33 35L35 44L22 44",
    arms: "M19 40L4 43",
  },
  "cat-cow": {
    head: { x: 8, y: 25, r: 4 },
    bun: -45,
    neck: [13, 29],
    hip: [32, 29],
    legs: "M32 29L33 44L44 44",
    arms: "M13.5 29.5L12.5 44",
  },
  warrior: {
    head: { x: 24, y: 11, r: 4.2 },
    bun: -90,
    neck: [24, 16.5],
    hip: [24, 30],
    legs: "M24 30L36 34L37 44M24 30L8 44",
    arms: "M22 17.5L7 18M26 17.5L41 18",
    face: true,
  },
  "seated-fold": {
    head: { x: 33, y: 30, r: 3.8 },
    bun: -120,
    neck: [28, 32],
    hip: [15, 40],
    legs: "M15 41L43 42M15 42.5L42 43.5",
    arms: "M28 33L40 40",
  },
  // Cross-legged, hands on the knees: meditation and breathing.
  seated: {
    head: { x: 24, y: 12, r: 4.2 },
    bun: -90,
    neck: [24, 17.5],
    hip: [24, 32],
    legs: "M23 32L13 38L32 41M25 32L35 38L16 41",
    arms: "M21.5 19L16 30L14.5 37M26.5 19L32 30L33.5 37",
    face: true,
  },
  rest: {
    head: { x: 7, y: 39, r: 4 },
    bun: 180,
    neck: [12.5, 40],
    hip: [28, 40],
    legs: "M28 39.5L44 39M28 40.5L44 42",
    arms: "M14 41L22 44.5",
  },
};

/**
 * Keywords per pose, checked in this order (first match wins). Order matters where names combine:
 * "seated forward fold" is seated-fold, "child's pose rest" is child, "reverse warrior" is warrior.
 * The cross-legged figure ("seated") is checked last, so "volcano pose with breath" stays overhead.
 */
const KEYWORDS: [PoseId, RegExp][] = [
  ["child", /\bchild|\bbalasana/],
  ["seated-fold", /\bseated[\s-]+(forward[\s-]+)?(fold|bend)|\bstaff\b|paschimottan|\bdandasana/],
  ["rest", /savasana|\bcorpse|\blying\b|\blie down|\brest\b|\brelax/],
  ["down-dog", /\bdown(ward)?[\s-]?(facing[\s-]?)?dog|\bdowndog|\badho mukha svan/],
  ["cobra", /\bcobra|\bsphinx|\bup(ward)?[\s-]?(facing[\s-]?)?dog|\bupdog|bhujangasana/],
  ["plank", /\bplank|chaturanga|\bpush[\s-]?ups?\b/],
  ["cat-cow", /\bcat\b|\bcow\b|\bcat[\s-]cow|\btable[\s-]?top|\ball fours/],
  ["warrior", /\bwarrior|virabhadrasana/],
  ["lunge", /\blunge|\bcrescent|\brunner/],
  ["forward-fold", /\bfold|uttanasana|\brag[\s-]?doll|\btoe touch/],
  ["overhead", /\boverhead|\breach(es)? up|\barms up|\bupward salute|urdhva hastasana|\bsun salutation|\bvolcano/],
  ["mountain", /\bmountain|\btadasana|\bstand(ing)? tall|\bstanding (posture|pose|awareness)|\bposture awareness/],
  ["seated", /meditat|\bseated|\bsitting|\bbreath|\bcross[\s-]?legged|\beasy pose|sukhasana|\blotus/],
];

/** Picks a pose from a move name by keyword. Pure, so it is unit tested. */
export function matchPose(moveName: string): PoseId {
  // Straight and curly apostrophes both count ("child's", "child’s").
  const name = moveName.toLowerCase().replace(/[’']/g, "'");
  for (const [pose, pattern] of KEYWORDS) if (pattern.test(name)) return pose;
  return "stand";
}

/** The tangled one-line scribble on the knob while Unrush is off. */
export const SCRIBBLE_D =
  "M9 26C13 12 30 10 33 20C36 31 17 35 15 25C13 16 31 15 35 24C38 31 27 38 20 33C13 28 22 18 29 22C35 26 30 32 24 30";

const BUN_R = 1.9;
/** Half widths of the body at the neck and the hip (grid units). */
const BODY = { neck: 3.5, hip: 3.1 };
/** Tube widths for arms and legs, and the ink outline width (grid units). */
const TUBE = { arm: 2.2, leg: 3.4, outline: 0.9 };

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** The hair bun's centre: just outside the head, in the pose's bun direction. */
export function bunCentre(pose: Pose): Point {
  const a = (pose.bun * Math.PI) / 180;
  const d = pose.head.r + BUN_R * 0.55;
  return [round(pose.head.x + Math.cos(a) * d), round(pose.head.y + Math.sin(a) * d)];
}

/** A four-cornered band across the body, from t0 to t1 along neck -> hip (0 = neck, 1 = hip). */
function band(pose: Pose, t0: number, t1: number): string {
  const [nx, ny] = pose.neck;
  const [hx, hy] = pose.hip;
  const len = Math.hypot(hx - nx, hy - ny) || 1;
  const px = -(hy - ny) / len;
  const py = (hx - nx) / len;
  const at = (t: number): [number, number, number] => [
    nx + (hx - nx) * t,
    ny + (hy - ny) * t,
    BODY.neck + (BODY.hip - BODY.neck) * t,
  ];
  const [ax, ay, aw] = at(t0);
  const [bx, by, bw] = at(t1);
  const pts: Point[] = [
    [ax + px * aw, ay + py * aw],
    [bx + px * bw, by + py * bw],
    [bx - px * bw, by - py * bw],
    [ax - px * aw, ay - py * aw],
  ];
  return `M${pts.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z`;
}

/** The whole body (skin), the top (neck to just under the chest) and the leggings' waistband. */
export function bodyPath(pose: Pose): string {
  return band(pose, 0, 1);
}
export function topPath(pose: Pose): string {
  return band(pose, 0, 0.55);
}
export function waistPath(pose: Pose): string {
  return band(pose, 0.78, 1);
}

/** Closed eyes and a small smile, for a figure that faces us. Empty otherwise. */
export function facePath(pose: Pose): string {
  if (!pose.face) return "";
  const { x, y } = pose.head;
  const r = (n: number): string => String(round(n));
  return (
    `M${r(x - 2.3)} ${r(y + 0.2)}Q${r(x - 1.5)} ${r(y + 0.9)} ${r(x - 0.7)} ${r(y + 0.2)}` +
    `M${r(x + 0.7)} ${r(y + 0.2)}Q${r(x + 1.5)} ${r(y + 0.9)} ${r(x + 2.3)} ${r(y + 0.2)}` +
    `M${r(x - 0.9)} ${r(y + 2)}Q${r(x)} ${r(y + 2.7)} ${r(x + 0.9)} ${r(y + 2)}`
  );
}

/**
 * A square viewBox centred on the figure (head, bun, body and every limb point, plus room for the
 * tube width), so a lying figure sits in the middle of the ring instead of at the bottom.
 */
export function poseViewBox(id: PoseId): string {
  const pose = POSES[id];
  const { head } = pose;
  const [bx, by] = bunCentre(pose);
  const nums = `${pose.legs} ${pose.arms} ${bodyPath(pose)}`.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const xs = [head.x - head.r, head.x + head.r, bx - BUN_R, bx + BUN_R];
  const ys = [head.y - head.r, head.y + head.r, by - BUN_R, by + BUN_R];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    xs.push(nums[i]);
    ys.push(nums[i + 1]);
  }
  const pad = TUBE.leg / 2 + TUBE.outline + 1;
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  const size = round(Math.max(maxX - minX, maxY - minY, 32));
  const x = round((minX + maxX - size) / 2);
  const y = round((minY + maxY - size) / 2);
  return `${x} ${y} ${size} ${size}`;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * The parts of a figure, back to front. Colours come from the tokens through a style (a presentation
 * attribute cannot read a CSS variable). A tube is a wide ink stroke under a slightly narrower fill.
 */
interface Part {
  name: string;
  tag: "path" | "circle";
  style: string;
}
const INK = "var(--op-ink)";
const PARTS: Part[] = [
  { name: "fig-legs-ink", tag: "path", style: tube(INK, TUBE.leg + TUBE.outline * 2) },
  { name: "fig-legs", tag: "path", style: tube("var(--op-legging)", TUBE.leg) },
  { name: "fig-body", tag: "path", style: shape("var(--op-skin)") },
  { name: "fig-waist", tag: "path", style: shape("var(--op-legging)") },
  { name: "fig-top", tag: "path", style: shape("var(--op-top)") },
  { name: "fig-arms-ink", tag: "path", style: tube(INK, TUBE.arm + TUBE.outline * 2) },
  { name: "fig-arms", tag: "path", style: tube("var(--op-skin)", TUBE.arm) },
  { name: "fig-bun", tag: "circle", style: shape(INK) },
  { name: "fig-head", tag: "circle", style: shape("var(--op-skin)") },
  { name: "fig-face", tag: "path", style: `fill: none; stroke: ${INK}; stroke-width: 0.7; stroke-linecap: round` },
];

function tube(colour: string, width: number): string {
  return `fill: none; stroke: ${colour}; stroke-width: ${round(width)}; stroke-linecap: round; stroke-linejoin: round`;
}
function shape(fill: string): string {
  return `fill: ${fill}; stroke: ${INK}; stroke-width: ${TUBE.outline}; stroke-linejoin: round`;
}

/** The geometry of every part for one pose: d for paths, cx/cy/r for circles. */
function partAttrs(pose: Pose): Record<string, Record<string, string>> {
  const [bx, by] = bunCentre(pose);
  return {
    "fig-legs-ink": { d: pose.legs },
    "fig-legs": { d: pose.legs },
    "fig-body": { d: bodyPath(pose) },
    "fig-waist": { d: waistPath(pose) },
    "fig-top": { d: topPath(pose) },
    "fig-arms-ink": { d: pose.arms },
    "fig-arms": { d: pose.arms },
    "fig-bun": { cx: String(bx), cy: String(by), r: String(BUN_R) },
    "fig-head": { cx: String(pose.head.x), cy: String(pose.head.y), r: String(pose.head.r) },
    "fig-face": { d: facePath(pose) },
  };
}

/** SVG markup for a pose figure. Built only from the constants above; the name is used for matching only. */
export function figureFor(moveName: string): string {
  return poseMarkup(matchPose(moveName));
}

export function poseMarkup(id: PoseId): string {
  const attrs = partAttrs(POSES[id]);
  const parts = PARTS.map(({ name, tag, style }) => {
    const geometry = Object.entries(attrs[name])
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
    return `<${tag} class="${name}" ${geometry} style="${style}"/>`;
  }).join("");
  return `<svg xmlns="${SVG_NS}" viewBox="${poseViewBox(id)}" aria-hidden="true">${parts}</svg>`;
}

/** SVG markup for the scribble. */
export function scribbleMarkup(): string {
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 48 48" aria-hidden="true"><path d="${SCRIBBLE_D}" style="${tube(INK, 2)}"/></svg>`;
}

// --- DOM version, built with createElementNS (no innerHTML anywhere in the card). ---

/** An empty figure; setPose() draws into it, so a render can change the pose in place. */
export function createFigure(className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const { name, tag, style } of PARTS) {
    const node = document.createElementNS(SVG_NS, tag);
    node.setAttribute("class", name);
    node.setAttribute("style", style);
    svg.append(node);
  }
  return svg;
}

/** Draws a pose into a figure from createFigure(). Touches the DOM only on a change. */
export function setPose(svg: SVGSVGElement, id: PoseId): void {
  if (svg.dataset.pose === id) return;
  svg.dataset.pose = id;
  svg.setAttribute("viewBox", poseViewBox(id));
  const attrs = partAttrs(POSES[id]);
  for (const [name, values] of Object.entries(attrs)) {
    const node = svg.querySelector(`.${name}`);
    if (!node) continue;
    for (const [k, v] of Object.entries(values)) node.setAttribute(k, v);
  }
}
