// Bold stick figures, one per pose, in the visual language of Rachel's reference sheet: thick, even,
// rounded ink strokes (about a tenth of the figure's height), a hollow round head drawn with the same
// stroke, and each pose reduced to one or two curves that read as its silhouette. No hands, faces or
// fills. Our own drawings on a fixed 48x48 grid, ground at y=44; the stroke scales with the figure.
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

interface Pose {
  /** The hollow head. */
  head: { x: number; y: number; r: number };
  /** SVG path data for the body: one to three short sub-paths, drawn with the same thick stroke. */
  d: string;
}

/** The grid every figure is drawn on, and the stroke width on it (about a tenth of a standing figure). */
export const FIGURE_GRID = 48;
export const FIGURE_STROKE = 4.5;

export const POSES: Record<PoseId, Pose> = {
  // Neutral: legs apart, arms out and down. Used when no keyword matches.
  stand: { head: { x: 24, y: 9, r: 4.4 }, d: "M18 44L24 29L30 44M16 29L24 18.5L32 29M24 18.5V29" },
  // Tadasana: two straight lines for the legs, the arms a small loop at the chest.
  mountain: {
    head: { x: 24, y: 8.5, r: 4.4 },
    d: "M21.4 44V18.5C21.4 16 16.5 16 15.2 19.6C14 23.2 17.8 26 21.4 25M26.6 44V18.5C26.6 16 31.5 16 32.8 19.6C34 23.2 30.2 26 26.6 25",
  },
  // Arms overhead / volcano: one long arc bending back, the head near the top.
  overhead: { head: { x: 21.5, y: 11.5, r: 4.4 }, d: "M28 44C30.5 30 29 17 19.5 7L14.5 4" },
  // Forward fold: a tall loop like an "R", the head beside the fold.
  "forward-fold": { head: { x: 33, y: 33.5, r: 4.4 }, d: "M15.5 44V16C15.5 7.5 25.5 7.5 25.5 16V44" },
  // Lunge: a low sweep for the back leg, the front knee bent, the torso upright.
  lunge: { head: { x: 36.5, y: 13, r: 4.4 }, d: "M4 44C15 44 22 40 27.5 32L33.5 20.5M27.5 32H38.5V44" },
  // Downward dog: an inverted V, the head under the hips.
  "down-dog": { head: { x: 32.5, y: 32.5, r: 4.4 }, d: "M7 44L23.5 12.5L41 44" },
  // Plank / chaturanga: a long low line, the head at one end.
  plank: { head: { x: 41.5, y: 33.5, r: 4.2 }, d: "M3.5 42C14 41.5 26 39 36 36.5M31 37.5L32.5 44" },
  // Cobra / upward dog: a long low line rising into a short upright curve, the head on top.
  cobra: { head: { x: 34.5, y: 18.5, r: 4.4 }, d: "M3.5 43.5C18 44.5 29 42.5 33.5 34C35 30.5 35 28 34.5 25.5M36.5 33.5L37 44" },
  // Child's pose: shins on the floor, the back curled forward and down, the head low in front.
  child: { head: { x: 10, y: 38.5, r: 4.2 }, d: "M13 44H39C39 38 35 33 28.5 33C22.5 33 18 36.5 15.5 40" },
  // Cat-cow / tabletop: arms, a flat back and folded legs.
  "cat-cow": { head: { x: 7, y: 24.5, r: 4.2 }, d: "M11 44V30H34V44H43" },
  // Warrior: wide legs with the front knee bent, the arms straight out.
  warrior: { head: { x: 24, y: 9.5, r: 4.4 }, d: "M7.5 44L24 29L36 32V44M4 18.5H44M24 18.5V29" },
  // Seated forward fold: straight legs on the floor, the back arched over them.
  "seated-fold": { head: { x: 32.5, y: 33.5, r: 4.2 }, d: "M44.5 43H11.5C10.5 35 16.5 29.5 26.5 31" },
  // Seated cross-legged (meditation, breathing): crossed legs, the arms resting on the knees.
  seated: {
    head: { x: 24, y: 12, r: 4.4 },
    d: "M7.5 42.5C16 37.5 32 37.5 40.5 42.5M12.5 39C13.5 28.5 18 21.5 24 21C30 21.5 34.5 28.5 35.5 39M24 21V38",
  },
  // Lying rest: one long line, the head at the end.
  rest: { head: { x: 7, y: 39.5, r: 4.2 }, d: "M13.5 40.5H45" },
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

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_BOX = `0 0 ${FIGURE_GRID} ${FIGURE_GRID}`;
/**
 * One ink style for every part: the text colour, a thick stroke on the grid (it scales with the figure,
 * so it stays about a tenth of its height at every size), round ends and joins, and no fill. A
 * presentation attribute cannot read a CSS variable, a style can.
 */
const LINE_STYLE = `fill: none; stroke: var(--op-text); stroke-width: ${FIGURE_STROKE}; stroke-linecap: round; stroke-linejoin: round`;

/** SVG markup for a pose figure. Built only from the constants above; the name is used for matching only. */
export function figureFor(moveName: string): string {
  return poseMarkup(matchPose(moveName));
}

export function poseMarkup(id: PoseId): string {
  const { head, d } = POSES[id];
  return (
    `<svg xmlns="${SVG_NS}" viewBox="${VIEW_BOX}" aria-hidden="true">` +
    `<path class="fig-body" d="${d}" style="${LINE_STYLE}"/>` +
    `<circle class="fig-head" cx="${head.x}" cy="${head.y}" r="${head.r}" style="${LINE_STYLE}"/>` +
    `</svg>`
  );
}

// --- DOM version, built with createElementNS (no innerHTML anywhere in the card). ---

/** An empty figure; setPose() draws into it, so a render can change the pose in place. */
export function createFigure(className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", VIEW_BOX);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const body = document.createElementNS(SVG_NS, "path");
  body.setAttribute("class", "fig-body");
  const head = document.createElementNS(SVG_NS, "circle");
  head.setAttribute("class", "fig-head");
  for (const node of [body, head]) node.setAttribute("style", LINE_STYLE);
  svg.append(body, head);
  return svg;
}

/** Draws a pose into a figure from createFigure(). Touches the DOM only on a change. */
export function setPose(svg: SVGSVGElement, id: PoseId): void {
  if (svg.dataset.pose === id) return;
  svg.dataset.pose = id;
  const { head, d } = POSES[id];
  svg.querySelector(".fig-body")?.setAttribute("d", d);
  const circle = svg.querySelector(".fig-head");
  circle?.setAttribute("cx", String(head.x));
  circle?.setAttribute("cy", String(head.y));
  circle?.setAttribute("r", String(head.r));
}
