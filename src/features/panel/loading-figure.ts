// The card's loading animation: one stick figure (the same ink style as figures.ts) stretching slowly side to side
// with its arms reaching up, inside a soft circle, standing on a ground line. Built with createElementNS (no
// innerHTML in the card); the motion is CSS only (panel-v2.css, `.lf-sway`) and stops with prefers-reduced-motion.

const SVG_NS = "http://www.w3.org/2000/svg";

/** A 96x96 grid. The upper body sways around the hip; legs, ground and circle stay still. */
export const LOADING_FIGURE = {
  viewBox: "0 0 96 96",
  circle: { cx: 48, cy: 48, r: 44 },
  ground: "M28 79L68 79",
  legs: "M48 55L42 78M48 55L54 78M42 78.6L39 79M54 78.6L57 79",
  /** Rotated as one group around `hip`: head, bun, body and both arms reaching up. */
  upper: {
    head: { cx: 48, cy: 27, r: 5 },
    bun: { cx: 48, cy: 19.6, r: 1.8 },
    body: "M48 33L48 55",
    arms: "M48 36L43 25L41.5 14M48 36L53 25L54.5 14",
  },
  hip: { x: 48, y: 55 },
} as const;

/** Same ink as figures.ts: text colour, round ends, a line width that stays the same at every size. */
const LINE_STYLE =
  "fill: none; stroke: var(--op-text); stroke-width: var(--fig-line, 1.6px); stroke-linecap: round; stroke-linejoin: round";

function node(tag: string, attrs: Record<string, string | number>, className?: string): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (className) el.setAttribute("class", className);
  return el;
}

function line(tag: "path" | "circle", attrs: Record<string, string | number>): SVGElement {
  return node(tag, { ...attrs, "vector-effect": "non-scaling-stroke", style: LINE_STYLE });
}

/** The figure as an SVG element, hidden from screen readers (the words next to it say what is happening). */
export function createLoadingFigure(): SVGSVGElement {
  const f = LOADING_FIGURE;
  const svg = node("svg", { viewBox: f.viewBox, "aria-hidden": "true", focusable: "false" }, "lf") as SVGSVGElement;
  svg.append(node("circle", { ...f.circle }, "lf-disc"));
  svg.append(line("path", { d: f.ground }));
  svg.append(line("path", { d: f.legs }));
  const sway = node("g", {}, "lf-sway");
  sway.setAttribute("style", `transform-origin: ${f.hip.x}px ${f.hip.y}px`);
  sway.append(
    line("path", { d: f.upper.body }),
    line("path", { d: f.upper.arms }),
    line("circle", { ...f.upper.head }),
    line("circle", { ...f.upper.bun }),
  );
  svg.append(sway);
  return svg;
}
