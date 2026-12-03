// The one instruction every model method gets, and the JSON shape it must answer in.
export const system = `You split a follow-along yoga, stretch or workout video into its parts, so a person can do one part, have the video pause, and go on when ready.

Return every part of the video in order, from 0:00 to the end, with no gaps. For each part give:
- start and end: times in the video as M:SS (for example "4:05"). A part starts when the teacher begins moving into it or first announces it.
- name: 2 to 5 plain words a newcomer understands: the pose or exercise ("Downward dog", "Low lunge, right side", "Jumping jacks"). If the video shows or says a name, use it.
- kind: "move" for any exercise, pose, warm-up, breathing exercise, and the final relaxation; "talk" for parts with no exercise (welcome, explaining, sponsor, goodbye); "rest" only for a short break or get-ready countdown between exercises (name it "Rest").

Rules:
- One pose or exercise and the small adjustments inside it are ONE part.
- The same thing on the other side is its own part, named with the side.
- Do not invent parts you have no evidence for. When unsure whether to split, do not split.
- Parts shorter than 15 seconds are almost never right, except a "rest" in an interval workout.`;

export const schema = {
  type: "object",
  properties: {
    moves: {
      type: "array",
      items: {
        type: "object",
        properties: {
          start: { type: "string" },
          end: { type: "string" },
          name: { type: "string" },
          kind: { type: "string", enum: ["move", "talk", "rest"] },
        },
        required: ["start", "end", "name", "kind"],
      },
    },
  },
  required: ["moves"],
};

/** "4:05", "1:02:03", "245" or 245 -> seconds. */
export function toSeconds(value) {
  if (typeof value === "number") return value;
  const parts = String(value).trim().replace(/[^\d:.]/g, "").split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return NaN;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

/** For the "lines" hybrid: the model points at caption lines; the times are looked up from the captions. */
export const linesSystem = system
  .replace('- start and end: times in the video as M:SS (for example "4:05"). A part starts when the teacher begins moving into it or first announces it.', "- line: the number of the caption line where the teacher begins moving into that part or first announces it. Use only line numbers that appear in the captions. Line numbers must go up. Do not give times.")
  .replace("from 0:00 to the end", "from the first caption line to the end");

export const linesSchema = {
  type: "object",
  properties: {
    moves: {
      type: "array",
      items: {
        type: "object",
        properties: { line: { type: "integer" }, name: { type: "string" }, kind: { type: "string", enum: ["move", "talk", "rest"] } },
        required: ["line", "name", "kind"],
      },
    },
  },
  required: ["moves"],
};
