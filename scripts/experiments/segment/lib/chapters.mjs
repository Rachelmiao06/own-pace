// Chapters the creator typed into the description: the ground truth for the experiment. Same rules as
// src/features/captions/description-chapters.ts (starts at 0:00, 3 or more, rising, each 10 s or longer).
const TIME = String.raw`(?:\d+:[0-5]\d|\d{1,2}):[0-5]\d`;
const EDGE = String.raw`(?:[\s\-–—|:•·*>~.,;\p{Extended_Pictographic}]|\u{FE0F}|\u{200D}|\u{20E3})`;
const TIME_FIRST = new RegExp(String.raw`^${EDGE}*[(\[]?(${TIME})[)\]]?(?=[\s\-–—|:•·]|$)(.*)$`, "u");
const TIME_LAST = new RegExp(String.raw`^(.*?)(?:^|[\s\-–—|:•·(\[])[(\[]?(${TIME})[)\]]?[\s.]*$`, "u");
const EDGES = new RegExp(String.raw`^${EDGE}+|${EDGE}+$`, "gu");
const toSeconds = (time) => time.split(":").reduce((total, part) => total * 60 + Number(part), 0);

function collect(lines, pattern, timeGroup) {
  const out = [];
  for (const line of lines) {
    const m = pattern.exec(line);
    if (!m) continue;
    const title = m[timeGroup === 1 ? 2 : 1].replace(EDGES, "").replace(/\s+/g, " ").trim();
    if (title) out.push({ title, start: toSeconds(m[timeGroup]) });
  }
  return out;
}

function valid(chapters, duration) {
  if (chapters.length < 3 || chapters[0].start !== 0) return [];
  for (let i = 0; i < chapters.length; i += 1) {
    const end = i + 1 < chapters.length ? chapters[i + 1].start : duration;
    if (chapters[i].start >= duration || end - chapters[i].start < 10) return [];
    if (i > 0 && chapters[i].start <= chapters[i - 1].start) return [];
  }
  return chapters;
}

export function descriptionChapters(description, duration) {
  const lines = (description ?? "").split(/\r?\n/);
  const first = valid(collect(lines, TIME_FIRST, 1), duration);
  return first.length ? first : valid(collect(lines, TIME_LAST, 2), duration);
}

/** The description with every timestamp line removed, so no method can read the answer from it. */
export function descriptionWithoutChapters(description) {
  return (description ?? "")
    .split(/\r?\n/)
    .filter((line) => !new RegExp(TIME).test(line))
    .join("\n");
}
