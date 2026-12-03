// Stick figures (简笔画), one per pose: a round head with a small bun, and single ink lines for the body,
// arms and legs with round ends, like quick notebook sketches. Ink only: no fills, no skin, no clothes.
// Our own drawings on a 48x48 grid, ground at y=44. Only M and L commands with absolute numbers are
// used, so the bounding box can be read from the numbers.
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
  /** The body is one line from the neck to the hip. */
  neck: Point;
  hip: Point;
  /** SVG path data for the two legs, one sub-path each. */
  legs: string;
  /** SVG path data for the feet: a short stroke at the end of each leg. "" when hidden. */
  feet: string;
  /** SVG path data for the arms, one sub-path each. */
  arms: string;
}

export const POSES: Record<PoseId, Pose> = {
  // Neutral: arms a little out, feet apart. Used when no keyword matches.
  stand: {
    head: { x: 24, y: 8.5, r: 3.2 },
    bun: -90,
    neck: [24, 13],
    hip: [24, 27],
    legs: "M22.8 27L21.5 43M25.2 27L26.5 43",
    feet: "M21.5 43.6L19.6 43.8M26.5 43.6L28.4 43.8",
    arms: "M21.4 14.2L18.4 21L17.4 27M26.6 14.2L29.6 21L30.6 27",
  },
  // Feet together, palms at the chest.
  mountain: {
    head: { x: 24, y: 8.5, r: 3.2 },
    bun: -90,
    neck: [24, 13],
    hip: [24, 27],
    legs: "M23 27L22.8 43M25 27L25.2 43",
    feet: "M22.8 43.6L21 43.8M25.2 43.6L27 43.8",
    arms: "M21.4 14.2L19.6 19.6L23.4 20.6M26.6 14.2L28.4 19.6L24.6 20.6",
  },
  // Arms straight up beside the head, palms together above it (volcano, upward salute).
  overhead: {
    head: { x: 24, y: 12, r: 3.2 },
    bun: -90,
    neck: [24, 16.5],
    hip: [24, 30],
    legs: "M22.9 30L22.5 43M25.1 30L25.5 43",
    feet: "M22.5 43.6L20.7 43.8M25.5 43.6L27.3 43.8",
    arms: "M21.4 17.6L19 9.5L23.4 2.6M26.6 17.6L29 9.5L24.6 2.6",
  },
  "forward-fold": {
    head: { x: 19.5, y: 35.5, r: 3.0 },
    bun: 160,
    neck: [22, 31],
    hip: [28.8, 18],
    legs: "M28 19L27 43M29.8 19L30.4 43",
    feet: "M27 43.6L24.8 43.8M30.4 43.6L28.2 43.8",
    arms: "M22.5 30.5L21.5 37L20.5 43M23.6 30L23 37L22.4 43",
  },
  // Facing right, arms raised (crescent / low lunge).
  lunge: {
    head: { x: 24, y: 10.5, r: 3.2 },
    bun: 200,
    neck: [24, 15],
    hip: [24, 28.5],
    legs: "M24.8 28.5L33 30.5L33.5 42.6M23.2 28.5L15 36L7.5 41.8",
    feet: "M33.5 43.3L35.8 43.5M7.5 42.2L5.6 43.6",
    arms: "M22.2 16L19.6 8.6L23.5 2.6M25.8 16L28.4 8.6L24.5 2.6",
  },
  "down-dog": {
    head: { x: 16.6, y: 33, r: 3.0 },
    bun: 30,
    neck: [17.5, 28],
    hip: [26, 15],
    legs: "M25.4 15.6L36 41.4M26.8 15L38.6 41.4",
    feet: "M36.2 42L34.4 43.6M38.8 42L37 43.6",
    arms: "M16.6 28.6L10.6 43.2M18.2 28.4L13 43.2",
  },
  plank: {
    head: { x: 8.5, y: 26, r: 3.1 },
    bun: -20,
    neck: [12.5, 29.5],
    hip: [30, 35.5],
    legs: "M30 35L43 40.2M30 36.4L43 41.8",
    feet: "M43.2 40.4L44 43.4M43.2 42L43.6 43.8",
    arms: "M12.6 30L12.5 43.5M14.2 30.6L14.5 43.5",
  },
  cobra: {
    head: { x: 12, y: 23.5, r: 3.1 },
    bun: -30,
    neck: [15, 28.5],
    hip: [26, 40.5],
    legs: "M26 40L42.6 42.4M26 41.4L42.6 43.8",
    feet: "M42.6 42.4L44.8 42.7M42.6 43.8L44.8 44",
    arms: "M15.6 30L15 43.5M17 31L17.5 43.5",
  },
  child: {
    head: { x: 14.6, y: 40, r: 3.0 },
    bun: -100,
    neck: [19.5, 39],
    hip: [33, 35],
    legs: "M33 35.5L24.5 43L35 43.6M34 35L25.5 42.4L36 42.8",
    feet: "M35.6 43.6L37.6 43.8",
    arms: "M19.5 39.5L4.6 42.8M20.5 40.5L5 43.6",
  },
  "cat-cow": {
    head: { x: 8, y: 25, r: 3.1 },
    bun: -45,
    neck: [12.5, 29],
    hip: [32, 29],
    legs: "M31.6 29.5L32 43L42 43.6M33 29.5L33.8 42.4L44 42.6",
    feet: "",
    arms: "M12.6 29.6L12 43.5M14 29.8L14 43.5",
  },
  warrior: {
    head: { x: 24, y: 10.5, r: 3.2 },
    bun: -90,
    neck: [24, 15],
    hip: [24, 28.5],
    legs: "M25 28.5L34.5 32.5L35 42.6M23 28.5L10 42.6",
    feet: "M35 43.3L37.4 43.5M10 43L7.6 43.6",
    arms: "M21.2 15.6L6 16.6M26.8 15.6L42 16.6",
  },
  "seated-fold": {
    head: { x: 31.5, y: 30, r: 3.0 },
    bun: -120,
    neck: [27.5, 31.5],
    hip: [15, 39.5],
    legs: "M15 41L41.4 41.6M15 42.4L41.4 43.2",
    feet: "M41.6 41.4L42.6 39.2M41.6 43L43 41",
    arms: "M27 32.5L38.4 39.6M28.5 32.5L40 40.6",
  },
  // Cross-legged, hands on the knees: meditation and breathing.
  seated: {
    head: { x: 24, y: 12, r: 3.2 },
    bun: -90,
    neck: [24, 16.5],
    hip: [24, 31],
    legs: "M22.8 31L14 36.5L28.4 39.6M25.2 31L34 36.5L19.6 39.6",
    feet: "M28.6 39.6L30.4 39M19.4 39.6L17.6 39",
    arms: "M21.4 17.8L17.4 25L15.8 33.4M26.6 17.8L30.6 25L32.2 33.4",
  },
  rest: {
    head: { x: 7, y: 39, r: 3.1 },
    bun: 180,
    neck: [11, 39.8],
    hip: [28, 40],
    legs: "M28 39.2L43 38.6M28 40.8L43 41.6",
    feet: "M43.2 38.6L44 36.6M43.2 41.6L44 39.6",
    arms: "M12.5 41.2L22 43.8",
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

/**
 * The pose a move name really names, or null when no keyword matches. Rows use this: a row whose pose is not
 * recognised shows no figure, because the same standing figure on most rows told nothing apart (QA E34). Pure.
 */
export function recognisedPose(moveName: string): PoseId | null {
  // Straight and curly apostrophes both count ("child's", "child’s").
  const name = moveName.toLowerCase().replace(/[’']/g, "'");
  for (const [pose, pattern] of KEYWORDS) if (pattern.test(name)) return pose;
  return null;
}

/** As `recognisedPose`, with the neutral standing figure when nothing matches (the one big figure at a hold). */
export function matchPose(moveName: string): PoseId {
  return recognisedPose(moveName) ?? "stand";
}

const BUN_R = 1.3;
/** Where the arms leave the spine, as a share of neck -> hip. */
const SHOULDER_AT = 0.12;

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** The hair bun's centre: just outside the head, in the pose's bun direction. */
export function bunCentre(pose: Pose): Point {
  const a = (pose.bun * Math.PI) / 180;
  const d = pose.head.r + BUN_R;
  return [round(pose.head.x + Math.cos(a) * d), round(pose.head.y + Math.sin(a) * d)];
}

/** Moves the first point of every sub-path ("M x y ...") to `to`, so each limb starts on the spine. */
function attach(d: string, [x, y]: Point): string {
  return d
    .split("M")
    .filter((sub) => sub.trim() !== "")
    .map((sub) => `M${x} ${y}${sub.replace(/^\s*-?[\d.]+\s+-?[\d.]+/, "")}`)
    .join("");
}

/**
 * Every line of the figure as one path: the spine from the bottom of the head through the neck to the
 * hip, the legs from the hip, the feet, and the arms from the shoulders (a little below the neck).
 */
export function linesPath(pose: Pose): string {
  const { head } = pose;
  const [nx, ny] = pose.neck;
  const [hx, hy] = pose.hip;
  const toNeck = Math.hypot(nx - head.x, ny - head.y) || 1;
  const chin: Point = [round(head.x + ((nx - head.x) / toNeck) * head.r), round(head.y + ((ny - head.y) / toNeck) * head.r)];
  const shoulder: Point = [round(nx + (hx - nx) * SHOULDER_AT), round(ny + (hy - ny) * SHOULDER_AT)];
  const spine = `M${chin[0]} ${chin[1]}L${nx} ${ny}L${hx} ${hy}`;
  return [spine, attach(pose.legs, pose.hip), pose.feet, attach(pose.arms, shoulder)].filter((d) => d !== "").join("");
}

/**
 * A square viewBox centred on the figure (head, bun and every line point, plus room for the line), so a
 * lying figure sits in the middle of the disc instead of at the bottom.
 */
export function poseViewBox(id: PoseId): string {
  const pose = POSES[id];
  const { head } = pose;
  const [bx, by] = bunCentre(pose);
  const nums = linesPath(pose).match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const xs = [head.x - head.r, head.x + head.r, bx - BUN_R, bx + BUN_R];
  const ys = [head.y - head.r, head.y + head.r, by - BUN_R, by + BUN_R];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    xs.push(nums[i]);
    ys.push(nums[i + 1]);
  }
  const pad = 2;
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
 * One ink style for every part: the text colour, round ends, and a line width that stays the same on
 * screen at every figure size (the CSS can set --fig-line per place; a presentation attribute cannot
 * read a CSS variable, a style can).
 */
const LINE_STYLE =
  "fill: none; stroke: var(--op-text); stroke-width: var(--fig-line, 1.6px); stroke-linecap: round; stroke-linejoin: round";
const PARTS: { name: string; tag: "path" | "circle" }[] = [
  { name: "fig-lines", tag: "path" },
  { name: "fig-bun", tag: "circle" },
  { name: "fig-head", tag: "circle" },
];

/** The geometry of every part for one pose: d for paths, cx/cy/r for circles. */
function partAttrs(pose: Pose): Record<string, Record<string, string>> {
  const [bx, by] = bunCentre(pose);
  return {
    "fig-lines": { d: linesPath(pose) },
    "fig-bun": { cx: String(bx), cy: String(by), r: String(BUN_R) },
    "fig-head": { cx: String(pose.head.x), cy: String(pose.head.y), r: String(pose.head.r) },
  };
}

/** SVG markup for a pose figure. Built only from the constants above; the name is used for matching only. */
export function figureFor(moveName: string): string {
  return poseMarkup(matchPose(moveName));
}

export function poseMarkup(id: PoseId): string {
  const attrs = partAttrs(POSES[id]);
  const parts = PARTS.map(({ name, tag }) => {
    const geometry = Object.entries(attrs[name])
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
    return `<${tag} class="${name}" ${geometry} vector-effect="non-scaling-stroke" style="${LINE_STYLE}"/>`;
  }).join("");
  return `<svg xmlns="${SVG_NS}" viewBox="${poseViewBox(id)}" aria-hidden="true">${parts}</svg>`;
}

// --- DOM version, built with createElementNS (no innerHTML anywhere in the card). ---

/** An empty figure; setPose() draws into it, so a render can change the pose in place. */
export function createFigure(className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const { name, tag } of PARTS) {
    const node = document.createElementNS(SVG_NS, tag);
    node.setAttribute("class", name);
    node.setAttribute("vector-effect", "non-scaling-stroke");
    node.setAttribute("style", LINE_STYLE);
    svg.append(node);
  }
  return svg;
}

/** Draws a pose into a figure from createFigure(); null leaves it blank. Touches the DOM only on a change. */
export function setPose(svg: SVGSVGElement, id: PoseId | null): void {
  // No pose: nothing is drawn, but the figure keeps its place so the names beside it stay in line.
  svg.classList.toggle("is-blank", id === null);
  if (id === null || svg.dataset.pose === id) return;
  svg.dataset.pose = id;
  svg.setAttribute("viewBox", poseViewBox(id));
  const attrs = partAttrs(POSES[id]);
  for (const [name, values] of Object.entries(attrs)) {
    const node = svg.querySelector(`.${name}`);
    if (!node) continue;
    for (const [k, v] of Object.entries(values)) node.setAttribute(k, v);
  }
}
