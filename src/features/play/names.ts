// A move's short name for the small landscape timer chip: the link carries names of up to 40 characters ("Part the
// Wild Horse's Mane on Both Sides 野马分鬃"), the chip wants the recognisable core in 2 to 4 words ("Wild Horse's
// Mane"). Pure and generic (no list of known moves): it drops brackets, the Chinese half of a bilingual name, "on
// both sides", then leading verbs and trailing phrases while the name is still long. The full name stays in the
// "My version" move list.

const CJK = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;
const LATIN = /[A-Za-z]/;

/** Most words the chip's name aims for. */
const MOST_WORDS = 4;
const words = (text: string): string[] => text.split(" ").filter(Boolean);

/**
 * Cuts a still-long name down to its core, one step at a time, never below two words:
 * 1. a list of clauses keeps its last one ("Turn, Deflect Downward, Parry and Punch" → "Parry and Punch");
 * 2. a leading "<verb> the" goes ("Part the Wild Horse's Mane" → "Wild Horse's Mane"), at any length;
 * 3. a leading "<verb> and" goes ("Turn and Kick with Left Heel" → "Kick with Left Heel");
 * 4. a trailing "with / at / on …" goes ("Strike Opponent's Ears with Both Fists" → "Strike Opponent's Ears");
 * 5. a trailing "and …" goes ("Brush Knee and Twist Step" → "Brush Knee").
 */
function core(name: string): string {
  let short = name;
  const tryCut = (cut: string, always = false): void => {
    const next = cut.trim();
    if ((always || words(short).length > MOST_WORDS) && words(next).length >= 2) short = next;
  };
  if (short.includes(",")) tryCut(short.split(",").pop() ?? "");
  tryCut(short.replace(/^[A-Za-z]+ the /i, ""), true);
  tryCut(short.replace(/^[A-Za-z]+ and /i, ""));
  tryCut(short.replace(/ (with|at|on) .*$/i, ""));
  tryCut(short.replace(/ and .*$/i, ""));
  return short;
}

export function shortName(name: string): string {
  let short = name
    .replace(/…$/, "")
    // "(Repulse Monkey)", "【mirror】", "[slow]", also cut off at the end: "(Repulse…"
    .replace(/\s*[(（[【][^)）\]】]*[)）\]】]?/g, " ")
    // "on both sides", "both sides", "left and right", "right, left"
    .replace(/\s*\b(on\s+)?both\s+sides?\b/gi, " ")
    .replace(/\s*\b(left\s+and\s+right|right\s+and\s+left|right,\s*left|left,\s*right)\b/gi, " ");
  // A bilingual name keeps its Latin half: "Wave Hands Like Clouds 雲手" → "Wave Hands Like Clouds".
  if (LATIN.test(short) && CJK.test(short)) short = short.split(/\s+/).filter((word) => !CJK.test(word)).join(" ");
  short = short.replace(/\s+/g, " ").replace(/[\s,;:·-]+$/, "").trim();
  if (LATIN.test(short)) short = core(short);
  return short || name.trim();
}

/** Words that only describe the recording, dropped from the end of a short title. */
const TITLE_TAIL = new Set(["back", "front", "side", "view", "right", "left", "mirror", "mirrored", "full", "version", "video", "hd", "4k", "official", "the", "a", "and", "for", "with", "of", "to"]);
const MOST_TITLE_WORDS = 5;

/**
 * A video title's recognisable short form for the page's top line: "24-forms Tai Chi Chuan  Back view right, left
 * 【mirror】竹内太極拳" → "24-forms Tai Chi Chuan". Cuts at the first bracket or separator, drops CJK words and
 * trailing descriptors (view, mirror, right, left…), keeps at most 5 words. The full title stays in the sheet.
 */
export function shortTitle(title: string): string {
  let short = title
    .replace(/\s*[(（[【].*$/, "")
    .split(/\s+[|｜–—-]\s+|\s*[|｜:,;!?。]\s*/)[0];
  if (LATIN.test(short)) short = short.split(/\s+/).filter((word) => !CJK.test(word)).join(" ");
  let kept = words(short.replace(/\s+/g, " ").trim()).slice(0, MOST_TITLE_WORDS + 3);
  while (kept.length > 1 && (kept.length > MOST_TITLE_WORDS || TITLE_TAIL.has(kept[kept.length - 1].toLowerCase()))) {
    kept = kept.slice(0, -1);
  }
  const result = kept.join(" ").replace(/[\s.…]+$/, "");
  return result || title.trim();
}
