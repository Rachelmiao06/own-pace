// One-line stick figures, one per pose: a head circle plus one continuous stroke (it may run back over
// itself, never lifts). Our own placeholder art on a 48x48 grid, ground at y=44; a hand-drawn set can
// replace this file later. Caption text never goes into the markup: a move name only picks a pose id.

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
  | "rest";

interface Pose {
  head: { x: number; y: number; r: number };
  /** SVG path data for the one stroke. */
  d: string;
}

export const POSES: Record<PoseId, Pose> = {
  // Neutral: arms a little out, feet apart. Used when no keyword matches.
  stand: { head: { x: 24, y: 10, r: 4 }, d: "M20 44L24 30L28 44L24 30L24 15L18 28L24 15L30 28" },
  // Feet together, palms at the chest.
  mountain: { head: { x: 24, y: 10, r: 4 }, d: "M23 44L24 30L25 44L24 30L24 15L20 21L24 23L28 21L24 15" },
  overhead: { head: { x: 24, y: 11, r: 4 }, d: "M21 44L24 31L27 44L24 31L24 16L19 3L24 16L29 3" },
  "forward-fold": { head: { x: 15, y: 35, r: 4 }, d: "M28 44L28 17L18 30L19 44" },
  lunge: { head: { x: 24, y: 12, r: 4 }, d: "M6 44L14 39L24 30L34 32L35 44L34 32L24 30L24 17L32 27" },
  "down-dog": { head: { x: 17, y: 36, r: 3.5 }, d: "M8 44L24 15L40 44" },
  plank: { head: { x: 7, y: 26, r: 4 }, d: "M12 44L12 30L42 41" },
  cobra: { head: { x: 12, y: 23, r: 4 }, d: "M42 44L24 43L13 30L15 44" },
  child: { head: { x: 14, y: 36, r: 3.5 }, d: "M22 44L36 44L34 35L19 39L4 43" },
  "cat-cow": { head: { x: 8, y: 25, r: 4 }, d: "M12 44L12 30Q23 19 34 30L34 44L44 44" },
  warrior: { head: { x: 24, y: 12, r: 4 }, d: "M8 44L24 30L36 34L37 44L36 34L24 30L24 17L7 18L24 17L41 18" },
  "seated-fold": { head: { x: 31, y: 27, r: 3.5 }, d: "M42 43L12 43L25 31L40 40" },
  rest: { head: { x: 7, y: 39, r: 4 }, d: "M44 41L28 40L12 40L22 45" },
};

/**
 * Keywords per pose, checked in this order (first match wins). Order matters where names combine:
 * "seated forward fold" is seated, "child's pose rest" is child, "reverse warrior" is warrior.
 */
const KEYWORDS: [PoseId, RegExp][] = [
  ["child", /\bchild|\bbalasana/],
  ["seated-fold", /\bseated|\bsitting|\bstaff\b|paschimottan|\bdandasana/],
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

/**
 * A square viewBox centred on the figure (head and every point of the stroke, plus room for the
 * line width), so a lying figure sits in the middle of the ring instead of at the bottom.
 */
export function poseViewBox(pose: PoseId): string {
  const { head, d } = POSES[pose];
  const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const xs = [head.x - head.r, head.x + head.r];
  const ys = [head.y - head.r, head.y + head.r];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    xs.push(nums[i]);
    ys.push(nums[i + 1]);
  }
  const pad = 3;
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  const size = Math.max(maxX - minX, maxY - minY, 32);
  const x = (minX + maxX - size) / 2;
  const y = (minY + maxY - size) / 2;
  return `${x} ${y} ${size} ${size}`;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const STROKE_ATTRS = `fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`;

/** SVG markup for a pose figure. Built only from the constants above; the name is used for matching only. */
export function figureFor(moveName: string): string {
  return poseMarkup(matchPose(moveName));
}

export function poseMarkup(pose: PoseId): string {
  const { head, d } = POSES[pose];
  return (
    `<svg xmlns="${SVG_NS}" viewBox="${poseViewBox(pose)}" aria-hidden="true" ${STROKE_ATTRS}>` +
    `<circle cx="${head.x}" cy="${head.y}" r="${head.r}"/><path d="${d}"/></svg>`
  );
}

/** SVG markup for the scribble. */
export function scribbleMarkup(): string {
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 48 48" aria-hidden="true" ${STROKE_ATTRS}><path d="${SCRIBBLE_D}"/></svg>`;
}

// --- DOM versions, built with createElementNS (no innerHTML anywhere in the card). ---

function svgRoot(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "3");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  return svg;
}

/** An empty figure; setPose() draws into it, so a render can change the pose in place. */
export function createFigure(className: string): SVGSVGElement {
  const svg = svgRoot();
  svg.setAttribute("class", className);
  svg.append(document.createElementNS(SVG_NS, "circle"), document.createElementNS(SVG_NS, "path"));
  return svg;
}

/** Draws a pose (or the scribble) into a figure from createFigure(). Touches the DOM only on a change. */
export function setPose(svg: SVGSVGElement, pose: PoseId | "scribble"): void {
  if (svg.dataset.pose === pose) return;
  svg.dataset.pose = pose;
  const circle = svg.querySelector("circle");
  const path = svg.querySelector("path");
  if (!circle || !path) return;
  if (pose === "scribble") {
    svg.setAttribute("viewBox", "0 0 48 48");
    circle.setAttribute("r", "0");
    path.setAttribute("d", SCRIBBLE_D);
    return;
  }
  const { head, d } = POSES[pose];
  svg.setAttribute("viewBox", poseViewBox(pose));
  circle.setAttribute("cx", String(head.x));
  circle.setAttribute("cy", String(head.y));
  circle.setAttribute("r", String(head.r));
  path.setAttribute("d", d);
}
